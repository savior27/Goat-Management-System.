import {
  NotificationAlertType,
  NotificationStatus,
  Prisma,
  ReminderPriority,
  type UserRole,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { hasPermission } from '../../config/rbac.js';
import { AppError, forbidden, notFound } from '../../utils/appError.js';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  generateSmartNotifications,
  isAlertCategoryEnabled,
  PRIORITY_WEIGHT,
  type NotificationPreferenceConfig,
  type SmartNotificationsDataset,
} from './notifications.engine.js';
import type {
  ListNotificationsQueryInput,
  NotificationAlertTypeValue,
  NotificationPriorityValue,
  ResolveNotificationInput,
  UpdateNotificationPreferencesInput,
} from './notifications.schema.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

function toIsoDate(d: Date | null): string | null {
  if (!d) return null;
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
    .toISOString()
    .slice(0, 10);
}

export interface NotificationItemDto {
  id: string;
  alertKey: string;
  alertType: NotificationAlertTypeValue;
  priority: NotificationPriorityValue;
  status: 'ACTIVE' | 'RESOLVED';
  title: string;
  titleAm: string | null;
  message: string;
  messageAm: string | null;
  goatId: string | null;
  goatTagNumber: string | null;
  goatName: string | null;
  sourceTable: string | null;
  sourceRecordId: string | null;
  dueDate: string | null;
  lastTriggeredAt: string;
  createdAt: string;
  isRead: boolean;
  readAt: string | null;
  resolvedAt: string | null;
  resolvedByName: string | null;
  resolutionNotes: string | null;
}

export interface NotificationCenterDto {
  asOfDate: string;
  permissions: {
    canResolve: boolean;
  };
  preferences: NotificationPreferenceConfig;
  summary: {
    totalActive: number;
    unreadActive: number;
    urgentActive: number;
    highActive: number;
    resolvedHistoryCount: number;
    byType: Record<NotificationAlertTypeValue, number>;
  };
  notifications: NotificationItemDto[];
}

export interface NotificationsServiceDeps {
  getNotificationCenter: (
    userId: string,
    role: UserRole,
    query?: Partial<ListNotificationsQueryInput>
  ) => Promise<NotificationCenterDto>;
  getPreferences: (userId: string) => Promise<NotificationPreferenceConfig>;
  updatePreferences: (
    userId: string,
    input: UpdateNotificationPreferencesInput
  ) => Promise<NotificationPreferenceConfig>;
  markAsRead: (notificationId: string, userId: string) => Promise<void>;
  markAsUnread: (notificationId: string, userId: string) => Promise<void>;
  markAllAsRead: (userId: string) => Promise<{ markedCount: number }>;
  resolveNotification: (
    notificationId: string,
    userId: string,
    role: UserRole,
    input: ResolveNotificationInput
  ) => Promise<NotificationItemDto>;
  reopenNotification: (
    notificationId: string,
    userId: string,
    role: UserRole
  ) => Promise<NotificationItemDto>;
}

function mapPreferenceRow(
  row: {
    showOnDashboard: boolean;
    minPriority: ReminderPriority;
    deliveryLeadDays: number;
    vaccinationLeadDays: number;
    dewormingLeadDays: number;
    healthExamLeadDays: number;
    enableExpectedDelivery: boolean;
    enableUpcomingVaccination: boolean;
    enableUpcomingDeworming: boolean;
    enableScheduledHealthExam: boolean;
    enableMissedTreatmentFollowup: boolean;
    enableUnusualWeightLoss: boolean;
    enableSickGoat: boolean;
    enablePregnancyComplication: boolean;
    enableNewbornMonitoring: boolean;
  } | null
): NotificationPreferenceConfig {
  if (!row) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  return {
    showOnDashboard: row.showOnDashboard,
    minPriority: row.minPriority as NotificationPriorityValue,
    deliveryLeadDays: row.deliveryLeadDays,
    vaccinationLeadDays: row.vaccinationLeadDays,
    dewormingLeadDays: row.dewormingLeadDays,
    healthExamLeadDays: row.healthExamLeadDays,
    enableExpectedDelivery: row.enableExpectedDelivery,
    enableUpcomingVaccination: row.enableUpcomingVaccination,
    enableUpcomingDeworming: row.enableUpcomingDeworming,
    enableScheduledHealthExam: row.enableScheduledHealthExam,
    enableMissedTreatmentFollowup: row.enableMissedTreatmentFollowup,
    enableUnusualWeightLoss: row.enableUnusualWeightLoss,
    enableSickGoat: row.enableSickGoat,
    enablePregnancyComplication: row.enablePregnancyComplication,
    enableNewbornMonitoring: row.enableNewbornMonitoring,
  };
}

async function fetchSmartNotificationsDataset(
  asOf = new Date()
): Promise<SmartNotificationsDataset> {
  const [
    goats,
    pregnancies,
    births,
    vaccinations,
    dewormings,
    healthRecords,
    treatments,
    weightRecords,
  ] = await Promise.all([
    prisma.goat.findMany({
      orderBy: [{ tagNumber: 'asc' }],
      select: {
        id: true,
        tagNumber: true,
        name: true,
        sex: true,
        breed: true,
        status: true,
        penName: true,
        primaryPhotoUrl: true,
        dateOfBirth: true,
        acquisitionDate: true,
        initialWeightKg: true,
        originKidRecord: { select: { id: true } },
        maternalBirths: {
          orderBy: [{ kiddingDate: 'desc' }],
          select: { kiddingDate: true },
        },
        _count: {
          select: {
            healthRecords: true,
            vaccinations: true,
            dewormings: true,
          },
        },
      },
    }),
    prisma.pregnancyRecord.findMany({
      include: { goat: { select: { tagNumber: true, name: true } } },
    }),
    prisma.birthRecord.findMany({
      include: {
        mother: { select: { tagNumber: true, name: true } },
        kids: {
          include: { kidGoat: { select: { status: true } } },
        },
      },
    }),
    prisma.vaccinationRecord.findMany({
      include: { goat: { select: { tagNumber: true, name: true } } },
    }),
    prisma.dewormingRecord.findMany({
      include: { goat: { select: { tagNumber: true, name: true } } },
    }),
    prisma.healthRecord.findMany({
      include: { goat: { select: { tagNumber: true, name: true } } },
    }),
    prisma.treatmentRecord.findMany({
      include: { goat: { select: { tagNumber: true, name: true } } },
    }),
    prisma.weightRecord.findMany({
      orderBy: [{ measuredAt: 'asc' }, { createdAt: 'asc' }],
      include: { recordedBy: { select: { fullName: true } } },
    }),
  ]);

  return {
    asOf,
    goats: goats.map((g) => ({
      id: g.id,
      tagNumber: g.tagNumber,
      name: g.name,
      sex: g.sex,
      breed: g.breed,
      status: g.status,
      penName: g.penName,
      primaryPhotoUrl: g.primaryPhotoUrl,
      dateOfBirth: g.dateOfBirth,
      acquisitionDate: g.acquisitionDate,
      initialWeightKg:
        g.initialWeightKg !== null ? Number(g.initialWeightKg) : null,
      hasBirthRecord: Boolean(g.originKidRecord),
      birthCount: g.maternalBirths.length,
      latestKiddingDate: g.maternalBirths[0]?.kiddingDate ?? null,
      healthActivityCount:
        g._count.healthRecords +
        g._count.vaccinations +
        g._count.dewormings,
    })),
    pregnancies: pregnancies.map((p) => ({
      id: p.id,
      goatId: p.goatId,
      tagNumber: p.goat.tagNumber,
      goatName: p.goat.name,
      status: p.status,
      checkDate: p.checkDate,
      expectedKiddingDate: p.expectedKiddingDate,
      estimatedFetusCount: p.estimatedFetusCount,
      confirmationMethod: p.confirmationMethod,
      complicationsObserved: p.complicationsObserved,
      complicationNotes: p.complicationNotes,
      notes: p.notes,
    })),
    births: births.map((b) => ({
      id: b.id,
      motherId: b.motherId,
      motherTagNumber: b.mother.tagNumber,
      motherName: b.mother.name,
      kiddingDate: b.kiddingDate,
      deliveryType: b.deliveryType,
      stillbornCount: b.stillbornCount,
      motherInsufficientMilk: b.motherInsufficientMilk,
      complications: b.complications,
      kids: b.kids.map((k) => ({
        id: k.id,
        kidTagNumber: k.kidTagNumber,
        kidGoatId: k.kidGoatId,
        kidGoatStatus: k.kidGoat?.status ?? null,
        temporaryName: k.temporaryName,
        birthWeightKg: k.birthWeightKg !== null ? Number(k.birthWeightKg) : null,
        birthStatus: k.birthStatus,
        healthCondition: k.healthCondition,
        requiresMonitoring: k.requiresMonitoring,
        monitoringNotes: k.monitoringNotes,
        colostrumGiven: k.colostrumGiven,
      })),
    })),
    vaccinations: vaccinations.map((v) => ({
      id: v.id,
      goatId: v.goatId,
      tagNumber: v.goat.tagNumber,
      goatName: v.goat.name,
      vaccineName: v.vaccineName,
      diseaseTarget: v.diseaseTarget,
      administeredDate: v.administeredDate,
      nextDueDate: v.nextDueDate,
    })),
    dewormings: dewormings.map((dw) => ({
      id: dw.id,
      goatId: dw.goatId,
      tagNumber: dw.goat.tagNumber,
      goatName: dw.goat.name,
      productName: dw.productName,
      parasiteTarget: dw.parasiteTarget,
      administeredDate: dw.administeredDate,
      nextDueDate: dw.nextDueDate,
    })),
    healthRecords: healthRecords.map((h) => ({
      id: h.id,
      goatId: h.goatId,
      tagNumber: h.goat.tagNumber,
      goatName: h.goat.name,
      recordedAt: h.recordedAt,
      symptomSummary: h.symptomSummary,
      diagnosis: h.diagnosis,
      severity: h.severity,
      quarantineRequired: h.quarantineRequired,
      status: h.status,
      followUpDate: h.followUpDate,
      followUpCompleted: h.followUpCompleted,
      isVetExam: h.isVetExam,
    })),
    treatments: treatments.map((t) => ({
      id: t.id,
      goatId: t.goatId,
      tagNumber: t.goat.tagNumber,
      goatName: t.goat.name,
      medicationName: t.medicationName,
      startDate: t.startDate,
      followUpDate: t.followUpDate,
      outcome: t.outcome,
    })),
    weightRecords: weightRecords.map((w) => ({
      id: w.id,
      goatId: w.goatId,
      measuredAt: w.measuredAt,
      weightKg: Number(w.weightKg),
      bodyConditionScore:
        w.bodyConditionScore !== null ? Number(w.bodyConditionScore) : null,
      measurementMethod: w.measurementMethod,
      measurementSchedule: w.measurementSchedule,
      recordedByName: w.recordedBy?.fullName ?? null,
      notes: w.notes,
    })),
  };
}

function emptyByTypeCounts(): Record<NotificationAlertTypeValue, number> {
  return {
    EXPECTED_DELIVERY: 0,
    UPCOMING_VACCINATION: 0,
    UPCOMING_DEWORMING: 0,
    SCHEDULED_HEALTH_EXAM: 0,
    MISSED_TREATMENT_FOLLOWUP: 0,
    UNUSUAL_WEIGHT_LOSS: 0,
    SICK_GOAT: 0,
    PREGNANCY_COMPLICATION: 0,
    NEWBORN_MONITORING: 0,
  };
}

export function applyPreferencesAndFilters(params: {
  rows: NotificationItemDto[];
  preferences: NotificationPreferenceConfig;
  query: Partial<ListNotificationsQueryInput>;
  canResolve: boolean;
  asOfDate: string;
}): NotificationCenterDto {
  const { rows, preferences, query, canResolve, asOfDate } = params;
  const respectPreferences = query.respectPreferences ?? true;

  const prefScoped = respectPreferences
    ? rows.filter((r) => {
        if (r.status === 'RESOLVED') return true; // Always retain history
        if (!isAlertCategoryEnabled(r.alertType, preferences)) return false;
        return PRIORITY_WEIGHT[r.priority] >= PRIORITY_WEIGHT[preferences.minPriority];
      })
    : rows;

  const byType = emptyByTypeCounts();
  let totalActive = 0;
  let unreadActive = 0;
  let urgentActive = 0;
  let highActive = 0;
  let resolvedHistoryCount = 0;

  for (const r of prefScoped) {
    if (r.status === 'ACTIVE') {
      totalActive += 1;
      byType[r.alertType] += 1;
      if (!r.isRead) unreadActive += 1;
      if (r.priority === 'URGENT') urgentActive += 1;
      if (r.priority === 'HIGH') highActive += 1;
    } else {
      resolvedHistoryCount += 1;
    }
  }

  const filtered = prefScoped.filter((r) => {
    if (query.status && query.status !== 'ALL' && r.status !== query.status) {
      return false;
    }
    if (query.readState === 'UNREAD' && r.isRead) return false;
    if (query.readState === 'READ' && !r.isRead) return false;
    if (
      query.alertType &&
      query.alertType !== 'ALL' &&
      r.alertType !== query.alertType
    ) {
      return false;
    }
    if (
      query.priority &&
      query.priority !== 'ALL' &&
      r.priority !== query.priority
    ) {
      return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'ACTIVE' ? -1 : 1;
    if (a.status === 'ACTIVE') {
      const pDiff = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pDiff !== 0) return pDiff;
    }
    return b.lastTriggeredAt.localeCompare(a.lastTriggeredAt);
  });

  return {
    asOfDate,
    permissions: { canResolve },
    preferences,
    summary: {
      totalActive,
      unreadActive,
      urgentActive,
      highActive,
      resolvedHistoryCount,
      byType,
    },
    notifications: filtered,
  };
}

export const prismaNotificationsService: NotificationsServiceDeps = {
  async getNotificationCenter(userId, role, query = {}) {
    ensureDbReady();
    const asOf = new Date();

    const [prefRow, dataset, existingRows] = await Promise.all([
      prisma.notificationPreference.findUnique({ where: { userId } }),
      fetchSmartNotificationsDataset(asOf),
      prisma.farmNotification.findMany(),
    ]);

    const preferences = mapPreferenceRow(prefRow);
    const candidates = generateSmartNotifications(dataset, preferences);
    const candidateKeys = new Set(candidates.map((c) => c.alertKey));
    const existingByKey = new Map(existingRows.map((r) => [r.alertKey, r]));

    // Synchronize database FarmNotification state idempotently
    await prisma.$transaction(async (tx) => {
      for (const cand of candidates) {
        const existing = existingByKey.get(cand.alertKey);
        if (!existing) {
          await tx.farmNotification.create({
            data: {
              alertKey: cand.alertKey,
              alertType: cand.alertType as NotificationAlertType,
              priority: cand.priority as ReminderPriority,
              status: NotificationStatus.ACTIVE,
              title: cand.title,
              titleAm: cand.titleAm,
              message: cand.message,
              messageAm: cand.messageAm,
              goatId: cand.goatId,
              sourceTable: cand.sourceTable,
              sourceRecordId: cand.sourceRecordId,
              dueDate: cand.dueDate,
              lastTriggeredAt: asOf,
            },
          });
        } else if (existing.status === NotificationStatus.ACTIVE) {
          await tx.farmNotification.update({
            where: { id: existing.id },
            data: {
              priority: cand.priority as ReminderPriority,
              title: cand.title,
              titleAm: cand.titleAm,
              message: cand.message,
              messageAm: cand.messageAm,
              dueDate: cand.dueDate,
              lastTriggeredAt: asOf,
            },
          });
        }
      }

      // Auto-clear active alerts whose underlying condition was resolved operationally
      for (const existing of existingRows) {
        if (
          existing.status === NotificationStatus.ACTIVE &&
          !candidateKeys.has(existing.alertKey)
        ) {
          await tx.farmNotification.update({
            where: { id: existing.id },
            data: {
              status: NotificationStatus.RESOLVED,
              resolvedAt: asOf,
              resolutionNotes:
                'Automatically resolved after underlying farm/clinical record was updated.',
            },
          });
        }
      }
    });

    const syncedRows = await prisma.farmNotification.findMany({
      orderBy: [{ lastTriggeredAt: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true } },
        resolvedBy: { select: { fullName: true } },
        reads: {
          where: { userId },
          select: { readAt: true },
        },
      },
    });

    const dtos: NotificationItemDto[] = syncedRows.map((row) => ({
      id: row.id,
      alertKey: row.alertKey,
      alertType: row.alertType as NotificationAlertTypeValue,
      priority: row.priority as NotificationPriorityValue,
      status: row.status as 'ACTIVE' | 'RESOLVED',
      title: row.title,
      titleAm: row.titleAm,
      message: row.message,
      messageAm: row.messageAm,
      goatId: row.goatId,
      goatTagNumber: row.goat?.tagNumber ?? null,
      goatName: row.goat?.name ?? null,
      sourceTable: row.sourceTable,
      sourceRecordId: row.sourceRecordId,
      dueDate: toIsoDate(row.dueDate),
      lastTriggeredAt: row.lastTriggeredAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      isRead: row.reads.length > 0,
      readAt: row.reads[0]?.readAt.toISOString() ?? null,
      resolvedAt: row.resolvedAt?.toISOString() ?? null,
      resolvedByName: row.resolvedBy?.fullName ?? null,
      resolutionNotes: row.resolutionNotes,
    }));

    return applyPreferencesAndFilters({
      rows: dtos,
      preferences,
      query,
      canResolve: hasPermission(role, 'notifications:resolve'),
      asOfDate: toIsoDate(asOf)!,
    });
  },

  async getPreferences(userId) {
    ensureDbReady();
    const row = await prisma.notificationPreference.findUnique({
      where: { userId },
    });
    return mapPreferenceRow(row);
  },

  async updatePreferences(userId, input) {
    ensureDbReady();
    const updated = await prisma.notificationPreference.upsert({
      where: { userId },
      update: input,
      create: {
        userId,
        ...input,
      },
    });
    return mapPreferenceRow(updated);
  },

  async markAsRead(notificationId, userId) {
    ensureDbReady();
    const exists = await prisma.farmNotification.findUnique({
      where: { id: notificationId },
      select: { id: true },
    });
    if (!exists) {
      throw notFound(`Notification (${notificationId}) not found`);
    }
    await prisma.notificationRead.upsert({
      where: {
        notificationId_userId: { notificationId, userId },
      },
      update: { readAt: new Date() },
      create: { notificationId, userId },
    });
  },

  async markAsUnread(notificationId, userId) {
    ensureDbReady();
    await prisma.notificationRead.deleteMany({
      where: { notificationId, userId },
    });
  },

  async markAllAsRead(userId) {
    ensureDbReady();
    const unread = await prisma.farmNotification.findMany({
      where: {
        status: NotificationStatus.ACTIVE,
        reads: { none: { userId } },
      },
      select: { id: true },
    });

    if (unread.length === 0) return { markedCount: 0 };

    await prisma.notificationRead.createMany({
      data: unread.map((n) => ({ notificationId: n.id, userId })),
      skipDuplicates: true,
    });

    return { markedCount: unread.length };
  },

  async resolveNotification(notificationId, userId, role, input) {
    if (!hasPermission(role, 'notifications:resolve')) {
      throw forbidden('Your role is not authorized to resolve farm alerts');
    }
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.farmNotification.findUnique({
        where: { id: notificationId },
      });
      if (!existing) {
        throw notFound(`Notification (${notificationId}) not found`);
      }

      const updated = await tx.farmNotification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.RESOLVED,
          resolvedAt: new Date(),
          resolvedById: userId,
          resolutionNotes: input.resolutionNotes,
        },
        include: {
          goat: { select: { tagNumber: true, name: true } },
          resolvedBy: { select: { fullName: true } },
          reads: { where: { userId }, select: { readAt: true } },
        },
      });

      await tx.notificationRead.upsert({
        where: { notificationId_userId: { notificationId, userId } },
        update: { readAt: new Date() },
        create: { notificationId, userId },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'NOTIFICATION_RESOLVED',
          entityType: 'FarmNotification',
          entityId: updated.id,
          metadata: {
            alertKey: updated.alertKey,
            alertType: updated.alertType,
            resolutionNotes: input.resolutionNotes,
          } as Prisma.InputJsonValue,
        },
      });

      return {
        id: updated.id,
        alertKey: updated.alertKey,
        alertType: updated.alertType as NotificationAlertTypeValue,
        priority: updated.priority as NotificationPriorityValue,
        status: updated.status as 'ACTIVE' | 'RESOLVED',
        title: updated.title,
        titleAm: updated.titleAm,
        message: updated.message,
        messageAm: updated.messageAm,
        goatId: updated.goatId,
        goatTagNumber: updated.goat?.tagNumber ?? null,
        goatName: updated.goat?.name ?? null,
        sourceTable: updated.sourceTable,
        sourceRecordId: updated.sourceRecordId,
        dueDate: toIsoDate(updated.dueDate),
        lastTriggeredAt: updated.lastTriggeredAt.toISOString(),
        createdAt: updated.createdAt.toISOString(),
        isRead: true,
        readAt: updated.reads[0]?.readAt.toISOString() ?? new Date().toISOString(),
        resolvedAt: updated.resolvedAt?.toISOString() ?? null,
        resolvedByName: updated.resolvedBy?.fullName ?? null,
        resolutionNotes: updated.resolutionNotes,
      };
    });
  },

  async reopenNotification(notificationId, userId, role) {
    if (!hasPermission(role, 'notifications:resolve')) {
      throw forbidden('Your role is not authorized to reopen farm alerts');
    }
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.farmNotification.findUnique({
        where: { id: notificationId },
      });
      if (!existing) {
        throw notFound(`Notification (${notificationId}) not found`);
      }

      const updated = await tx.farmNotification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.ACTIVE,
          resolvedAt: null,
          resolvedById: null,
          resolutionNotes: null,
        },
        include: {
          goat: { select: { tagNumber: true, name: true } },
          resolvedBy: { select: { fullName: true } },
          reads: { where: { userId }, select: { readAt: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'NOTIFICATION_REOPENED',
          entityType: 'FarmNotification',
          entityId: updated.id,
          metadata: { alertKey: updated.alertKey } as Prisma.InputJsonValue,
        },
      });

      return {
        id: updated.id,
        alertKey: updated.alertKey,
        alertType: updated.alertType as NotificationAlertTypeValue,
        priority: updated.priority as NotificationPriorityValue,
        status: updated.status as 'ACTIVE' | 'RESOLVED',
        title: updated.title,
        titleAm: updated.titleAm,
        message: updated.message,
        messageAm: updated.messageAm,
        goatId: updated.goatId,
        goatTagNumber: updated.goat?.tagNumber ?? null,
        goatName: updated.goat?.name ?? null,
        sourceTable: updated.sourceTable,
        sourceRecordId: updated.sourceRecordId,
        dueDate: toIsoDate(updated.dueDate),
        lastTriggeredAt: updated.lastTriggeredAt.toISOString(),
        createdAt: updated.createdAt.toISOString(),
        isRead: updated.reads.length > 0,
        readAt: updated.reads[0]?.readAt.toISOString() ?? null,
        resolvedAt: null,
        resolvedByName: null,
        resolutionNotes: null,
      };
    });
  },
};
