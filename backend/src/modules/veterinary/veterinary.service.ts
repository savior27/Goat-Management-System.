import {
  AdministrationRoute,
  GoatStatus,
  HealthCaseStatus,
  HealthSeverity,
  Prisma,
  TransactionCategory,
  TransactionType,
  UserRole,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { hasPermission } from '../../config/rbac.js';
import {
  AppError,
  badRequest,
  forbidden,
  notFound,
} from '../../utils/appError.js';
import {
  addUtcDays,
  computeVeterinaryOverview,
  type HealthExamDto,
  type TreatmentDto,
  type VaccinationDto,
  type DewormingDto,
  type VetProtocolDto,
  type VeterinaryOverviewDto,
} from './veterinary.calculator.js';
import type {
  CreateDewormingInput,
  CreateHealthExamInput,
  CreateTreatmentInput,
  CreateVaccinationInput,
  CreateVetProtocolInput,
  UpdateHealthExamInput,
  UpdateTreatmentInput,
  UpdateVetProtocolInput,
} from './veterinary.schema.js';

const OFF_FARM_STATUSES = new Set<GoatStatus>([
  GoatStatus.SOLD,
  GoatStatus.DECEASED,
  GoatStatus.CULLED,
  GoatStatus.MISSING,
]);

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface VeterinaryServiceDeps {
  getOverview: (asOf?: Date) => Promise<VeterinaryOverviewDto>;
  createProtocol: (
    input: CreateVetProtocolInput,
    userId: string,
    role: UserRole
  ) => Promise<VetProtocolDto>;
  updateProtocol: (
    id: string,
    input: UpdateVetProtocolInput,
    userId: string,
    role: UserRole
  ) => Promise<VetProtocolDto>;
  createHealthExam: (
    input: CreateHealthExamInput,
    userId: string,
    role: UserRole
  ) => Promise<HealthExamDto>;
  updateHealthExam: (
    id: string,
    input: UpdateHealthExamInput,
    userId: string,
    role: UserRole
  ) => Promise<HealthExamDto>;
  createTreatment: (
    input: CreateTreatmentInput,
    userId: string,
    role: UserRole
  ) => Promise<TreatmentDto>;
  updateTreatment: (
    id: string,
    input: UpdateTreatmentInput,
    userId: string,
    role: UserRole
  ) => Promise<TreatmentDto>;
  createVaccination: (
    input: CreateVaccinationInput,
    userId: string,
    role: UserRole
  ) => Promise<VaccinationDto>;
  createDeworming: (
    input: CreateDewormingInput,
    userId: string,
    role: UserRole
  ) => Promise<DewormingDto>;
}

export const prismaVeterinaryService: VeterinaryServiceDeps = {
  async getOverview(asOf = new Date()) {
    ensureDbReady();

    const [
      settings,
      protocols,
      exams,
      treatments,
      vaccinations,
      dewormings,
      deaths,
    ] = await Promise.all([
      prisma.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { reminderLeadDays: true },
      }),
      prisma.veterinaryProtocol.findMany({
        orderBy: [{ category: 'asc' }, { name: 'asc' }],
      }),
      prisma.healthRecord.findMany({
        orderBy: [{ recordedAt: 'desc' }],
        include: {
          goat: {
            select: {
              tagNumber: true,
              name: true,
              breed: true,
              status: true,
              photos: {
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { photoUrl: true },
              },
            },
          },
          recordedBy: { select: { fullName: true } },
          _count: { select: { treatments: true } },
        },
      }),
      prisma.treatmentRecord.findMany({
        orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          goat: { select: { tagNumber: true, name: true, status: true } },
          protocol: { select: { name: true } },
          administeredBy: { select: { fullName: true } },
        },
      }),
      prisma.vaccinationRecord.findMany({
        orderBy: [{ administeredDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          goat: { select: { tagNumber: true, name: true, status: true } },
          protocol: { select: { name: true } },
          administeredBy: { select: { fullName: true } },
        },
      }),
      prisma.dewormingRecord.findMany({
        orderBy: [{ administeredDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          goat: { select: { tagNumber: true, name: true, status: true } },
          protocol: { select: { name: true } },
          administeredBy: { select: { fullName: true } },
        },
      }),
      prisma.deathRecord.findMany({
        orderBy: [{ deathDate: 'desc' }],
        include: {
          goat: { select: { tagNumber: true, name: true } },
        },
      }),
    ]);

    return computeVeterinaryOverview({
      asOf,
      reminderLeadDays: settings?.reminderLeadDays ?? 7,
      protocols: protocols.map((p) => ({
        id: p.id,
        name: p.name,
        category: p.category,
        diseaseTarget: p.diseaseTarget,
        medicationName: p.medicationName,
        activeIngredient: p.activeIngredient,
        approvedDosageSpec: p.approvedDosageSpec,
        defaultRoute: p.defaultRoute,
        standardDurationDays: p.standardDurationDays,
        defaultWithdrawalDays: p.defaultWithdrawalDays,
        scheduleIntervalDays: p.scheduleIntervalDays,
        approvedByVetName: p.approvedByVetName,
        isApproved: p.isApproved,
        isActive: p.isActive,
        notes: p.notes,
      })),
      examinations: exams.map((e) => ({
        id: e.id,
        goatId: e.goatId,
        goatTagNumber: e.goat.tagNumber,
        goatName: e.goat.name,
        goatBreed: e.goat.breed,
        goatStatus: e.goat.status,
        goatPhotoUrl: e.goat.photos[0]?.photoUrl ?? null,
        parentHealthRecordId: e.parentHealthRecordId,
        examinationType: e.examinationType,
        recordedAt: e.recordedAt,
        symptomSummary: e.symptomSummary,
        diagnosis: e.diagnosis,
        severity: e.severity,
        temperatureC:
          e.temperatureC !== null ? Number(e.temperatureC) : null,
        quarantineRequired: e.quarantineRequired,
        status: e.status,
        treatmentOutcome: e.treatmentOutcome,
        followUpDate: e.followUpDate,
        followUpCompleted: e.followUpCompleted,
        followUpNotes: e.followUpNotes,
        isVetExam: e.isVetExam,
        examinerName: e.examinerName,
        resolvedAt: e.resolvedAt,
        recordedByName: e.recordedBy?.fullName ?? null,
        treatmentsCount: e._count.treatments,
        notes: e.notes,
      })),
      treatments: treatments.map((t) => ({
        id: t.id,
        goatId: t.goatId,
        goatTagNumber: t.goat.tagNumber,
        goatName: t.goat.name,
        goatStatus: t.goat.status,
        healthRecordId: t.healthRecordId,
        protocolId: t.protocolId,
        protocolName: t.protocol?.name ?? null,
        medicationName: t.medicationName,
        activeIngredient: t.activeIngredient,
        dosage: t.dosage,
        route: t.route,
        frequency: t.frequency,
        durationDays: t.durationDays,
        startDate: t.startDate,
        endDate: t.endDate,
        withdrawalDays: t.withdrawalDays,
        withdrawalUntil: t.withdrawalUntil,
        outcome: t.outcome,
        prescribedByVetName: t.prescribedByVetName,
        followUpDate: t.followUpDate,
        costEtb: t.costEtb !== null ? Number(t.costEtb) : null,
        administeredByName: t.administeredBy?.fullName ?? null,
        notes: t.notes,
      })),
      vaccinations: vaccinations.map((v) => ({
        id: v.id,
        goatId: v.goatId,
        goatTagNumber: v.goat.tagNumber,
        goatName: v.goat.name,
        goatStatus: v.goat.status,
        protocolId: v.protocolId,
        protocolName: v.protocol?.name ?? null,
        vaccineName: v.vaccineName,
        diseaseTarget: v.diseaseTarget,
        batchNumber: v.batchNumber,
        manufacturer: v.manufacturer,
        dosage: v.dosage,
        administeredDate: v.administeredDate,
        nextDueDate: v.nextDueDate,
        campaignName: v.campaignName,
        costEtb: v.costEtb !== null ? Number(v.costEtb) : null,
        administeredByName:
          v.administeredByName ?? v.administeredBy?.fullName ?? null,
        notes: v.notes,
      })),
      dewormings: dewormings.map((d) => ({
        id: d.id,
        goatId: d.goatId,
        goatTagNumber: d.goat.tagNumber,
        goatName: d.goat.name,
        goatStatus: d.goat.status,
        protocolId: d.protocolId,
        protocolName: d.protocol?.name ?? null,
        productName: d.productName,
        activeIngredient: d.activeIngredient,
        parasiteTarget: d.parasiteTarget,
        dosage: d.dosage,
        famachaScore: d.famachaScore,
        bodyConditionScore:
          d.bodyConditionScore !== null
            ? Number(d.bodyConditionScore)
            : null,
        administeredDate: d.administeredDate,
        nextDueDate: d.nextDueDate,
        costEtb: d.costEtb !== null ? Number(d.costEtb) : null,
        administeredByName:
          d.administeredByName ?? d.administeredBy?.fullName ?? null,
        notes: d.notes,
      })),
      deaths: deaths.map((death) => ({
        id: death.id,
        goatId: death.goatId,
        goatTagNumber: death.goat.tagNumber,
        goatName: death.goat.name,
        deathDate: death.deathDate,
        causeCategory: death.causeCategory,
        causeDetail: death.causeDetail,
        necropsyPerformed: death.necropsyPerformed,
        necropsyFindings: death.necropsyFindings,
      })),
    });
  },

  async createProtocol(input, userId, role) {
    if (!hasPermission(role, 'health:schedule')) {
      throw forbidden(
        'Only a Veterinarian or Administrator may configure approved veterinary protocols and vaccination/deworming schedules'
      );
    }
    ensureDbReady();

    const created = await prisma.$transaction(async (tx) => {
      const p = await tx.veterinaryProtocol.create({
        data: {
          name: input.name,
          category: input.category,
          diseaseTarget: input.diseaseTarget,
          medicationName: input.medicationName,
          activeIngredient: input.activeIngredient,
          approvedDosageSpec: input.approvedDosageSpec,
          defaultRoute: input.defaultRoute as AdministrationRoute,
          standardDurationDays: input.standardDurationDays,
          defaultWithdrawalDays: input.defaultWithdrawalDays,
          scheduleIntervalDays: input.scheduleIntervalDays,
          approvedByVetId: userId,
          approvedByVetName: input.approvedByVetName,
          isApproved: input.isApproved,
          isActive: input.isActive,
          notes: input.notes,
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'VETERINARY_PROTOCOL_CREATED',
          entityType: 'VeterinaryProtocol',
          entityId: p.id,
          metadata: {
            category: p.category,
            diseaseTarget: p.diseaseTarget,
            approvedByVetName: p.approvedByVetName,
          } as Prisma.InputJsonValue,
        },
      });

      return p;
    });

    return {
      id: created.id,
      name: created.name,
      category: created.category,
      diseaseTarget: created.diseaseTarget,
      medicationName: created.medicationName,
      activeIngredient: created.activeIngredient,
      approvedDosageSpec: created.approvedDosageSpec,
      defaultRoute: created.defaultRoute,
      standardDurationDays: created.standardDurationDays,
      defaultWithdrawalDays: created.defaultWithdrawalDays,
      scheduleIntervalDays: created.scheduleIntervalDays,
      approvedByVetName: created.approvedByVetName,
      isApproved: created.isApproved,
      isActive: created.isActive,
      notes: created.notes,
    };
  },

  async updateProtocol(id, input, userId, role) {
    if (!hasPermission(role, 'health:schedule')) {
      throw forbidden(
        'Only a Veterinarian or Administrator may update veterinary protocols or schedules'
      );
    }
    ensureDbReady();

    const updated = await prisma.veterinaryProtocol.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.approvedDosageSpec !== undefined
          ? { approvedDosageSpec: input.approvedDosageSpec }
          : {}),
        ...(input.defaultRoute !== undefined
          ? { defaultRoute: input.defaultRoute as AdministrationRoute }
          : {}),
        ...(input.standardDurationDays !== undefined
          ? { standardDurationDays: input.standardDurationDays }
          : {}),
        ...(input.defaultWithdrawalDays !== undefined
          ? { defaultWithdrawalDays: input.defaultWithdrawalDays }
          : {}),
        ...(input.scheduleIntervalDays !== undefined
          ? { scheduleIntervalDays: input.scheduleIntervalDays }
          : {}),
        ...(input.isApproved !== undefined
          ? { isApproved: input.isApproved }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
    });

    await prisma.auditLog.create({
      data: {
        userId,
        action: 'VETERINARY_PROTOCOL_UPDATED',
        entityType: 'VeterinaryProtocol',
        entityId: id,
        metadata: {
          isApproved: updated.isApproved,
          isActive: updated.isActive,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      category: updated.category,
      diseaseTarget: updated.diseaseTarget,
      medicationName: updated.medicationName,
      activeIngredient: updated.activeIngredient,
      approvedDosageSpec: updated.approvedDosageSpec,
      defaultRoute: updated.defaultRoute,
      standardDurationDays: updated.standardDurationDays,
      defaultWithdrawalDays: updated.defaultWithdrawalDays,
      scheduleIntervalDays: updated.scheduleIntervalDays,
      approvedByVetName: updated.approvedByVetName,
      isApproved: updated.isApproved,
      isActive: updated.isActive,
      notes: updated.notes,
    };
  },

  async createHealthExam(input, userId, role) {
    ensureDbReady();

    if (input.diagnosis && !hasPermission(role, 'health:prescribe')) {
      throw forbidden(
        'Only a Veterinarian or Administrator may record formal clinical disease diagnoses'
      );
    }

    return prisma.$transaction(async (tx) => {
      const goat = await tx.goat.findUnique({
        where: { id: input.goatId },
        select: {
          id: true,
          tagNumber: true,
          name: true,
          breed: true,
          status: true,
          photos: {
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { photoUrl: true },
          },
        },
      });
      if (!goat) {
        throw notFound(`Individual goat (${input.goatId}) not found`);
      }

      if (input.parentHealthRecordId) {
        const parentCase = await tx.healthRecord.findUnique({
          where: { id: input.parentHealthRecordId },
          select: { id: true, goatId: true },
        });
        if (!parentCase) {
          throw notFound(
            `Parent health record (${input.parentHealthRecordId}) not found`
          );
        }
        if (parentCase.goatId !== goat.id) {
          throw badRequest(
            'Follow-up examination must belong to the same individual goat'
          );
        }
      }

      const resolvedAt =
        input.status === 'RECOVERED' ? new Date() : null;

      const created = await tx.healthRecord.create({
        data: {
          goatId: goat.id,
          parentHealthRecordId: input.parentHealthRecordId ?? null,
          examinationType: input.examinationType,
          recordedAt: input.recordedAt ?? new Date(),
          symptomSummary: input.symptomSummary,
          diagnosis: input.diagnosis ?? null,
          severity: input.severity as HealthSeverity,
          temperatureC:
            input.temperatureC !== null
              ? new Prisma.Decimal(input.temperatureC)
              : null,
          quarantineRequired: input.quarantineRequired,
          status: input.status as HealthCaseStatus,
          treatmentOutcome: input.treatmentOutcome ?? null,
          followUpDate: input.followUpDate ?? null,
          followUpCompleted: input.followUpCompleted,
          followUpNotes: input.followUpNotes ?? null,
          isVetExam: input.isVetExam || role === UserRole.VETERINARIAN,
          examinerName: input.examinerName ?? null,
          resolvedAt,
          recordedById: userId,
          notes: input.notes ?? null,
        },
        include: {
          recordedBy: { select: { fullName: true } },
        },
      });

      // If this is a follow-up exam, mark parent follow-up check completed
      if (input.parentHealthRecordId) {
        await tx.healthRecord.update({
          where: { id: input.parentHealthRecordId },
          data: {
            followUpCompleted: true,
            status: input.status as HealthCaseStatus,
            ...(input.treatmentOutcome
              ? { treatmentOutcome: input.treatmentOutcome }
              : {}),
            ...(resolvedAt ? { resolvedAt } : {}),
          },
        });
      }

      if (!OFF_FARM_STATUSES.has(goat.status)) {
        if (input.quarantineRequired) {
          await tx.goat.update({
            where: { id: goat.id },
            data: { status: GoatStatus.QUARANTINE },
          });
        } else if (
          input.status === 'OPEN' ||
          input.status === 'UNDER_TREATMENT'
        ) {
          await tx.goat.update({
            where: { id: goat.id },
            data: { status: GoatStatus.SICK },
          });
        } else if (
          input.status === 'RECOVERED' &&
          (goat.status === GoatStatus.SICK ||
            goat.status === GoatStatus.QUARANTINE)
        ) {
          await tx.goat.update({
            where: { id: goat.id },
            data: { status: GoatStatus.ACTIVE },
          });
        }
      }

      if (input.followUpDate && !input.followUpCompleted) {
        await tx.reminder.create({
          data: {
            title: `Veterinary follow-up for ${goat.tagNumber}`,
            titleAm: `ለፍየል ${goat.tagNumber} የድጋሚ ጤና ምርመራ`,
            category: 'HEALTH_FOLLOWUP',
            priority:
              input.severity === 'CRITICAL' || input.severity === 'HIGH'
                ? 'URGENT'
                : 'MEDIUM',
            dueDate: input.followUpDate,
            goatId: goat.id,
            createdById: userId,
            sourceTable: 'health_records',
            sourceRecordId: created.id,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'HEALTH_EXAM_RECORDED',
          entityType: 'HealthRecord',
          entityId: created.id,
          metadata: {
            goatTag: goat.tagNumber,
            examinationType: created.examinationType,
            diagnosis: created.diagnosis,
            status: created.status,
          } as Prisma.InputJsonValue,
        },
      });

      const overview = await computeVeterinaryOverview({
        protocols: [],
        examinations: [
          {
            id: created.id,
            goatId: created.goatId,
            goatTagNumber: goat.tagNumber,
            goatName: goat.name,
            goatBreed: goat.breed,
            goatStatus: goat.status,
            goatPhotoUrl: goat.photos[0]?.photoUrl ?? null,
            parentHealthRecordId: created.parentHealthRecordId,
            examinationType: created.examinationType,
            recordedAt: created.recordedAt,
            symptomSummary: created.symptomSummary,
            diagnosis: created.diagnosis,
            severity: created.severity,
            temperatureC:
              created.temperatureC !== null
                ? Number(created.temperatureC)
                : null,
            quarantineRequired: created.quarantineRequired,
            status: created.status,
            treatmentOutcome: created.treatmentOutcome,
            followUpDate: created.followUpDate,
            followUpCompleted: created.followUpCompleted,
            followUpNotes: created.followUpNotes,
            isVetExam: created.isVetExam,
            examinerName: created.examinerName,
            resolvedAt: created.resolvedAt,
            recordedByName: created.recordedBy?.fullName ?? null,
            treatmentsCount: 0,
            notes: created.notes,
          },
        ],
        treatments: [],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      });

      return overview.examinations[0];
    });
  },

  async updateHealthExam(id, input, userId, role) {
    ensureDbReady();

    if (input.diagnosis !== undefined && !hasPermission(role, 'health:prescribe')) {
      throw forbidden(
        'Only a Veterinarian or Administrator may modify a clinical diagnosis'
      );
    }

    return prisma.$transaction(async (tx) => {
      const existing = await tx.healthRecord.findUnique({
        where: { id },
        include: {
          goat: {
            select: {
              id: true,
              tagNumber: true,
              name: true,
              breed: true,
              status: true,
              photos: {
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { photoUrl: true },
              },
            },
          },
          _count: { select: { treatments: true } },
        },
      });
      if (!existing) {
        throw notFound(`Health examination record (${id}) not found`);
      }

      const nextStatus =
        (input.status as HealthCaseStatus | undefined) ?? existing.status;

      const updated = await tx.healthRecord.update({
        where: { id },
        data: {
          ...(input.diagnosis !== undefined
            ? { diagnosis: input.diagnosis }
            : {}),
          ...(input.severity !== undefined
            ? { severity: input.severity as HealthSeverity }
            : {}),
          ...(input.temperatureC !== undefined
            ? {
                temperatureC:
                  input.temperatureC !== null
                    ? new Prisma.Decimal(input.temperatureC)
                    : null,
              }
            : {}),
          ...(input.quarantineRequired !== undefined
            ? { quarantineRequired: input.quarantineRequired }
            : {}),
          status: nextStatus,
          ...(nextStatus === HealthCaseStatus.RECOVERED && !existing.resolvedAt
            ? { resolvedAt: new Date() }
            : {}),
          ...(input.treatmentOutcome !== undefined
            ? { treatmentOutcome: input.treatmentOutcome }
            : {}),
          ...(input.followUpDate !== undefined
            ? { followUpDate: input.followUpDate }
            : {}),
          ...(input.followUpCompleted !== undefined
            ? { followUpCompleted: input.followUpCompleted }
            : {}),
          ...(input.followUpNotes !== undefined
            ? { followUpNotes: input.followUpNotes }
            : {}),
          ...(input.isVetExam !== undefined
            ? { isVetExam: input.isVetExam }
            : {}),
          ...(input.examinerName !== undefined
            ? { examinerName: input.examinerName }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
        include: { recordedBy: { select: { fullName: true } } },
      });

      if (!OFF_FARM_STATUSES.has(existing.goat.status)) {
        if (nextStatus === HealthCaseStatus.RECOVERED) {
          await tx.goat.update({
            where: { id: existing.goat.id },
            data: { status: GoatStatus.ACTIVE },
          });
        } else if (updated.quarantineRequired) {
          await tx.goat.update({
            where: { id: existing.goat.id },
            data: { status: GoatStatus.QUARANTINE },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'HEALTH_EXAM_UPDATED',
          entityType: 'HealthRecord',
          entityId: id,
          metadata: {
            status: updated.status,
            followUpCompleted: updated.followUpCompleted,
          } as Prisma.InputJsonValue,
        },
      });

      const overview = await computeVeterinaryOverview({
        protocols: [],
        examinations: [
          {
            id: updated.id,
            goatId: updated.goatId,
            goatTagNumber: existing.goat.tagNumber,
            goatName: existing.goat.name,
            goatBreed: existing.goat.breed,
            goatStatus: existing.goat.status,
            goatPhotoUrl: existing.goat.photos[0]?.photoUrl ?? null,
            parentHealthRecordId: updated.parentHealthRecordId,
            examinationType: updated.examinationType,
            recordedAt: updated.recordedAt,
            symptomSummary: updated.symptomSummary,
            diagnosis: updated.diagnosis,
            severity: updated.severity,
            temperatureC:
              updated.temperatureC !== null
                ? Number(updated.temperatureC)
                : null,
            quarantineRequired: updated.quarantineRequired,
            status: updated.status,
            treatmentOutcome: updated.treatmentOutcome,
            followUpDate: updated.followUpDate,
            followUpCompleted: updated.followUpCompleted,
            followUpNotes: updated.followUpNotes,
            isVetExam: updated.isVetExam,
            examinerName: updated.examinerName,
            resolvedAt: updated.resolvedAt,
            recordedByName: updated.recordedBy?.fullName ?? null,
            treatmentsCount: existing._count.treatments,
            notes: updated.notes,
          },
        ],
        treatments: [],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      });

      return overview.examinations[0];
    });
  },

  async createTreatment(input, userId, role) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const [goat, protocol] = await Promise.all([
        tx.goat.findUnique({
          where: { id: input.goatId },
          select: { id: true, tagNumber: true, name: true, status: true },
        }),
        input.protocolId
          ? tx.veterinaryProtocol.findUnique({
              where: { id: input.protocolId },
            })
          : Promise.resolve(null),
      ]);

      if (!goat) {
        throw notFound(`Individual goat (${input.goatId}) not found`);
      }

      // SAFETY RULE: Never prescribe medication without an approved veterinary protocol
      // or explicit Veterinary professional clinical prescription.
      if (input.protocolId) {
        if (!protocol) {
          throw notFound(`Veterinary protocol (${input.protocolId}) not found`);
        }
        if (!protocol.isApproved || !protocol.isActive) {
          throw badRequest(
            `Protocol "${protocol.name}" is not approved or active for treatment administration`,
            { code: 'UNAPPROVED_PROTOCOL' }
          );
        }
        if (protocol.category !== 'TREATMENT') {
          throw badRequest(
            `Protocol "${protocol.name}" belongs to category ${protocol.category}, not TREATMENT`
          );
        }
      } else {
        if (!hasPermission(role, 'health:prescribe')) {
          throw forbidden(
            'Never prescribe off-protocol medication without an approved veterinary protocol or veterinarian prescription'
          );
        }
        if (
          !input.prescribedByVetName ||
          input.prescribedByVetName.trim().length < 2
        ) {
          throw badRequest(
            'Provide an approved veterinary protocol or the prescribing veterinarian name before recording medication'
          );
        }
      }

      if (input.healthRecordId) {
        const hr = await tx.healthRecord.findUnique({
          where: { id: input.healthRecordId },
          select: { id: true, goatId: true },
        });
        if (!hr) throw notFound('Linked health examination record not found');
        if (hr.goatId !== goat.id) {
          throw badRequest(
            'Linked health examination must belong to the same individual goat'
          );
        }
      }

      const endDate =
        input.endDate ??
        (input.durationDays && input.durationDays > 0
          ? addUtcDays(input.startDate, input.durationDays - 1)
          : null);

      const withdrawalDays =
        input.withdrawalDays ?? protocol?.defaultWithdrawalDays ?? null;

      const withdrawalUntil =
        withdrawalDays !== null && withdrawalDays > 0
          ? addUtcDays(endDate ?? input.startDate, withdrawalDays)
          : null;

      const created = await tx.treatmentRecord.create({
        data: {
          goatId: goat.id,
          healthRecordId: input.healthRecordId ?? null,
          protocolId: protocol?.id ?? null,
          medicationName: input.medicationName,
          activeIngredient:
            input.activeIngredient ?? protocol?.activeIngredient ?? null,
          dosage: input.dosage,
          route: input.route as AdministrationRoute,
          frequency: input.frequency ?? null,
          durationDays: input.durationDays ?? null,
          startDate: input.startDate,
          endDate,
          withdrawalDays,
          withdrawalUntil,
          outcome: input.outcome,
          prescribedByVetName:
            input.prescribedByVetName ?? protocol?.approvedByVetName ?? null,
          followUpDate: input.followUpDate ?? null,
          costEtb:
            input.costEtb !== null ? new Prisma.Decimal(input.costEtb) : null,
          administeredById: userId,
          notes: input.notes ?? null,
        },
        include: { administeredBy: { select: { fullName: true } } },
      });

      if (input.healthRecordId) {
        await tx.healthRecord.update({
          where: { id: input.healthRecordId },
          data: {
            status: HealthCaseStatus.UNDER_TREATMENT,
            ...(input.followUpDate ? { followUpDate: input.followUpDate } : {}),
          },
        });
      }

      if (withdrawalUntil) {
        await tx.reminder.create({
          data: {
            title: `Withdrawal hold ends for ${goat.tagNumber} (${input.medicationName})`,
            titleAm: `ለፍየል ${goat.tagNumber} የመድኃኒት መቆያ ጊዜ ማብቂያ (${input.medicationName})`,
            category: 'WITHDRAWAL_END',
            priority: 'HIGH',
            dueDate: withdrawalUntil,
            goatId: goat.id,
            createdById: userId,
            sourceTable: 'treatments',
            sourceRecordId: created.id,
          },
        });
      }

      if (input.costEtb !== null && input.costEtb > 0) {
        await tx.financialTransaction.create({
          data: {
            transactionDate: input.startDate,
            type: TransactionType.EXPENSE,
            category: TransactionCategory.VETERINARY,
            classification: 'CASH_EXPENSE',
            amountEtb: new Prisma.Decimal(input.costEtb),
            goatId: goat.id,
            treatmentId: created.id,
            recordedById: userId,
            description: `Treatment (${input.medicationName}) for ${goat.tagNumber}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'TREATMENT_RECORDED',
          entityType: 'TreatmentRecord',
          entityId: created.id,
          metadata: {
            goatTag: goat.tagNumber,
            medicationName: created.medicationName,
            protocolId: protocol?.id ?? null,
            prescribedByVetName: created.prescribedByVetName,
          } as Prisma.InputJsonValue,
        },
      });

      const overview = computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [
          {
            id: created.id,
            goatId: created.goatId,
            goatTagNumber: goat.tagNumber,
            goatName: goat.name,
            goatStatus: goat.status,
            healthRecordId: created.healthRecordId,
            protocolId: created.protocolId,
            protocolName: protocol?.name ?? null,
            medicationName: created.medicationName,
            activeIngredient: created.activeIngredient,
            dosage: created.dosage,
            route: created.route,
            frequency: created.frequency,
            durationDays: created.durationDays,
            startDate: created.startDate,
            endDate: created.endDate,
            withdrawalDays: created.withdrawalDays,
            withdrawalUntil: created.withdrawalUntil,
            outcome: created.outcome,
            prescribedByVetName: created.prescribedByVetName,
            followUpDate: created.followUpDate,
            costEtb: created.costEtb !== null ? Number(created.costEtb) : null,
            administeredByName: created.administeredBy?.fullName ?? null,
            notes: created.notes,
          },
        ],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      });

      return overview.treatments[0];
    });
  },

  async updateTreatment(id, input, userId) {
    ensureDbReady();

    const updated = await prisma.treatmentRecord.update({
      where: { id },
      data: {
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
        ...(input.outcome !== undefined ? { outcome: input.outcome } : {}),
        ...(input.followUpDate !== undefined
          ? { followUpDate: input.followUpDate }
          : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
      },
      include: {
        goat: { select: { tagNumber: true, name: true, status: true } },
        protocol: { select: { name: true } },
        administeredBy: { select: { fullName: true } },
      },
    });

    if (
      updated.healthRecordId &&
      input.outcome === 'RECOVERED'
    ) {
      await prisma.healthRecord.update({
        where: { id: updated.healthRecordId },
        data: {
          status: HealthCaseStatus.RECOVERED,
          treatmentOutcome: 'RECOVERED',
          resolvedAt: new Date(),
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        userId,
        action: 'TREATMENT_OUTCOME_UPDATED',
        entityType: 'TreatmentRecord',
        entityId: id,
        metadata: { outcome: updated.outcome } as Prisma.InputJsonValue,
      },
    });

    const overview = computeVeterinaryOverview({
      protocols: [],
      examinations: [],
      treatments: [
        {
          id: updated.id,
          goatId: updated.goatId,
          goatTagNumber: updated.goat.tagNumber,
          goatName: updated.goat.name,
          goatStatus: updated.goat.status,
          healthRecordId: updated.healthRecordId,
          protocolId: updated.protocolId,
          protocolName: updated.protocol?.name ?? null,
          medicationName: updated.medicationName,
          activeIngredient: updated.activeIngredient,
          dosage: updated.dosage,
          route: updated.route,
          frequency: updated.frequency,
          durationDays: updated.durationDays,
          startDate: updated.startDate,
          endDate: updated.endDate,
          withdrawalDays: updated.withdrawalDays,
          withdrawalUntil: updated.withdrawalUntil,
          outcome: updated.outcome,
          prescribedByVetName: updated.prescribedByVetName,
          followUpDate: updated.followUpDate,
          costEtb: updated.costEtb !== null ? Number(updated.costEtb) : null,
          administeredByName: updated.administeredBy?.fullName ?? null,
          notes: updated.notes,
        },
      ],
      vaccinations: [],
      dewormings: [],
      deaths: [],
    });

    return overview.treatments[0];
  },

  async createVaccination(input, userId, role) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const [goat, protocol] = await Promise.all([
        tx.goat.findUnique({
          where: { id: input.goatId },
          select: { id: true, tagNumber: true, name: true, status: true },
        }),
        input.protocolId
          ? tx.veterinaryProtocol.findUnique({
              where: { id: input.protocolId },
            })
          : Promise.resolve(null),
      ]);

      if (!goat) throw notFound(`Individual goat (${input.goatId}) not found`);

      if (input.protocolId) {
        if (!protocol || !protocol.isApproved || !protocol.isActive) {
          throw badRequest('Selected vaccination protocol is not approved or active');
        }
        if (protocol.category !== 'VACCINATION') {
          throw badRequest('Selected protocol is not a VACCINATION protocol');
        }
      } else if (!hasPermission(role, 'health:prescribe')) {
        throw forbidden(
          'Select a veterinarian-approved vaccination schedule or have a veterinarian record off-schedule vaccination'
        );
      }

      const nextDueDate =
        input.nextDueDate ??
        (protocol?.scheduleIntervalDays
          ? addUtcDays(input.administeredDate, protocol.scheduleIntervalDays)
          : null);

      const created = await tx.vaccinationRecord.create({
        data: {
          goatId: goat.id,
          protocolId: protocol?.id ?? null,
          vaccineName: input.vaccineName,
          diseaseTarget: input.diseaseTarget,
          batchNumber: input.batchNumber ?? null,
          manufacturer: input.manufacturer ?? null,
          dosage: input.dosage ?? protocol?.approvedDosageSpec ?? null,
          administeredDate: input.administeredDate,
          nextDueDate,
          campaignName: input.campaignName ?? null,
          costEtb:
            input.costEtb !== null ? new Prisma.Decimal(input.costEtb) : null,
          administeredById: userId,
          administeredByName: input.administeredByName ?? null,
          notes: input.notes ?? null,
        },
        include: { administeredBy: { select: { fullName: true } } },
      });

      if (nextDueDate) {
        await tx.reminder.create({
          data: {
            title: `Vaccination booster due for ${goat.tagNumber} (${input.diseaseTarget})`,
            titleAm: `ለፍየል ${goat.tagNumber} የክትባት መድገሚያ (${input.diseaseTarget})`,
            category: 'VACCINATION',
            priority: 'MEDIUM',
            dueDate: nextDueDate,
            goatId: goat.id,
            createdById: userId,
            sourceTable: 'vaccinations',
            sourceRecordId: created.id,
          },
        });
      }

      if (input.costEtb !== null && input.costEtb > 0) {
        await tx.financialTransaction.create({
          data: {
            transactionDate: input.administeredDate,
            type: TransactionType.EXPENSE,
            category: TransactionCategory.VACCINE,
            classification: 'CASH_EXPENSE',
            amountEtb: new Prisma.Decimal(input.costEtb),
            goatId: goat.id,
            vaccinationId: created.id,
            recordedById: userId,
            description: `Vaccination (${input.vaccineName}) for ${goat.tagNumber}`,
          },
        });
      }

      const overview = computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [],
        vaccinations: [
          {
            id: created.id,
            goatId: created.goatId,
            goatTagNumber: goat.tagNumber,
            goatName: goat.name,
            goatStatus: goat.status,
            protocolId: created.protocolId,
            protocolName: protocol?.name ?? null,
            vaccineName: created.vaccineName,
            diseaseTarget: created.diseaseTarget,
            batchNumber: created.batchNumber,
            manufacturer: created.manufacturer,
            dosage: created.dosage,
            administeredDate: created.administeredDate,
            nextDueDate: created.nextDueDate,
            campaignName: created.campaignName,
            costEtb: created.costEtb !== null ? Number(created.costEtb) : null,
            administeredByName:
              created.administeredByName ??
              created.administeredBy?.fullName ??
              null,
            notes: created.notes,
          },
        ],
        dewormings: [],
        deaths: [],
      });

      return overview.vaccinations[0];
    });
  },

  async createDeworming(input, userId, role) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const [goat, protocol] = await Promise.all([
        tx.goat.findUnique({
          where: { id: input.goatId },
          select: { id: true, tagNumber: true, name: true, status: true },
        }),
        input.protocolId
          ? tx.veterinaryProtocol.findUnique({
              where: { id: input.protocolId },
            })
          : Promise.resolve(null),
      ]);

      if (!goat) throw notFound(`Individual goat (${input.goatId}) not found`);

      if (input.protocolId) {
        if (!protocol || !protocol.isApproved || !protocol.isActive) {
          throw badRequest('Selected deworming protocol is not approved or active');
        }
        if (protocol.category !== 'DEWORMING') {
          throw badRequest('Selected protocol is not a DEWORMING protocol');
        }
      } else if (!hasPermission(role, 'health:prescribe')) {
        throw forbidden(
          'Select a veterinarian-approved deworming schedule or have a veterinarian record off-schedule deworming'
        );
      }

      const nextDueDate =
        input.nextDueDate ??
        (protocol?.scheduleIntervalDays
          ? addUtcDays(input.administeredDate, protocol.scheduleIntervalDays)
          : null);

      const created = await tx.dewormingRecord.create({
        data: {
          goatId: goat.id,
          protocolId: protocol?.id ?? null,
          productName: input.productName,
          activeIngredient:
            input.activeIngredient ?? protocol?.activeIngredient ?? null,
          parasiteTarget:
            input.parasiteTarget ?? protocol?.diseaseTarget ?? null,
          dosage: input.dosage,
          famachaScore: input.famachaScore ?? null,
          bodyConditionScore:
            input.bodyConditionScore !== null
              ? new Prisma.Decimal(input.bodyConditionScore)
              : null,
          administeredDate: input.administeredDate,
          nextDueDate,
          costEtb:
            input.costEtb !== null ? new Prisma.Decimal(input.costEtb) : null,
          administeredById: userId,
          administeredByName: input.administeredByName ?? null,
          notes: input.notes ?? null,
        },
        include: { administeredBy: { select: { fullName: true } } },
      });

      if (nextDueDate) {
        await tx.reminder.create({
          data: {
            title: `Next deworming due for ${goat.tagNumber} (${created.productName})`,
            titleAm: `ለፍየል ${goat.tagNumber} የትል መድኃኒት መድገሚያ (${created.productName})`,
            category: 'DEWORMING',
            priority: 'MEDIUM',
            dueDate: nextDueDate,
            goatId: goat.id,
            createdById: userId,
            sourceTable: 'dewormings',
            sourceRecordId: created.id,
          },
        });
      }

      if (input.costEtb !== null && input.costEtb > 0) {
        await tx.financialTransaction.create({
          data: {
            transactionDate: input.administeredDate,
            type: TransactionType.EXPENSE,
            category: TransactionCategory.DEWORMER,
            classification: 'CASH_EXPENSE',
            amountEtb: new Prisma.Decimal(input.costEtb),
            goatId: goat.id,
            dewormingId: created.id,
            recordedById: userId,
            description: `Deworming (${created.productName}) for ${goat.tagNumber}`,
          },
        });
      }

      const overview = computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [],
        vaccinations: [],
        dewormings: [
          {
            id: created.id,
            goatId: created.goatId,
            goatTagNumber: goat.tagNumber,
            goatName: goat.name,
            goatStatus: goat.status,
            protocolId: created.protocolId,
            protocolName: protocol?.name ?? null,
            productName: created.productName,
            activeIngredient: created.activeIngredient,
            parasiteTarget: created.parasiteTarget,
            dosage: created.dosage,
            famachaScore: created.famachaScore,
            bodyConditionScore:
              created.bodyConditionScore !== null
                ? Number(created.bodyConditionScore)
                : null,
            administeredDate: created.administeredDate,
            nextDueDate: created.nextDueDate,
            costEtb: created.costEtb !== null ? Number(created.costEtb) : null,
            administeredByName:
              created.administeredByName ??
              created.administeredBy?.fullName ??
              null,
            notes: created.notes,
          },
        ],
        deaths: [],
      });

      return overview.dewormings[0];
    });
  },
};
