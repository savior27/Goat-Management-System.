import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { hasPermission } from '../src/config/rbac.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  generateSmartNotifications,
  type NotificationPreferenceConfig,
  type SmartNotificationsDataset,
} from '../src/modules/notifications/notifications.engine.js';
import { createNotificationsRouter } from '../src/modules/notifications/notifications.routes.js';
import {
  applyPreferencesAndFilters,
  type NotificationItemDto,
  type NotificationsServiceDeps,
} from '../src/modules/notifications/notifications.service.js';
import { forbidden, notFound } from '../src/utils/appError.js';

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function buildSampleDataset(): SmartNotificationsDataset {
  return {
    asOf: d('2026-12-18'),
    goats: [
      {
        id: 'g-preg',
        tagNumber: 'GOAT-0002',
        name: 'Biftu',
        sex: 'FEMALE',
        breed: 'Hararghe',
        status: 'PREGNANT',
        penName: 'Maternity Pen B',
        primaryPhotoUrl: null,
        dateOfBirth: d('2023-05-01'),
        acquisitionDate: d('2024-02-10'),
        initialWeightKg: 29,
        hasBirthRecord: false,
        birthCount: 1,
        latestKiddingDate: null,
        healthActivityCount: 2,
      },
      {
        id: 'g-sick',
        tagNumber: 'GOAT-0004',
        name: 'Lelistu',
        sex: 'FEMALE',
        breed: 'Arsi-Bale',
        status: 'QUARANTINE',
        penName: 'Quarantine Bay',
        primaryPhotoUrl: null,
        dateOfBirth: d('2024-03-18'),
        acquisitionDate: d('2025-11-20'),
        initialWeightKg: 26.4,
        hasBirthRecord: false,
        birthCount: 0,
        latestKiddingDate: null,
        healthActivityCount: 2,
      },
      {
        id: 'g-buck',
        tagNumber: 'GOAT-0001',
        name: 'Abdi',
        sex: 'MALE',
        breed: 'Boer',
        status: 'ACTIVE',
        penName: 'Breeding Pen A',
        primaryPhotoUrl: null,
        dateOfBirth: d('2023-03-10'),
        acquisitionDate: d('2024-01-15'),
        initialWeightKg: 42.5,
        hasBirthRecord: false,
        birthCount: 0,
        latestKiddingDate: null,
        healthActivityCount: 1,
      },
      {
        id: 'g-kid',
        tagNumber: 'GOAT-0011',
        name: 'Bona',
        sex: 'MALE',
        breed: 'Boer Cross',
        status: 'ACTIVE',
        penName: 'Lactation Pen D',
        primaryPhotoUrl: null,
        dateOfBirth: d('2026-12-10'),
        acquisitionDate: d('2026-12-10'),
        initialWeightKg: 1.9,
        hasBirthRecord: true,
        birthCount: 0,
        latestKiddingDate: null,
        healthActivityCount: 0, // Also triggers baseline health exam check
      },
    ],
    pregnancies: [
      // 1. Expected delivery (in 5 days)
      {
        id: 'preg-due',
        goatId: 'g-preg',
        tagNumber: 'GOAT-0002',
        goatName: 'Biftu',
        status: 'CONFIRMED',
        checkDate: d('2026-10-05'),
        expectedKiddingDate: d('2026-12-23'),
        estimatedFetusCount: 2,
        confirmationMethod: 'ULTRASOUND',
        complicationsObserved: false,
        complicationNotes: null,
        notes: null,
      },
      // 8. Pregnancy complication (miscarriage within 180d)
      {
        id: 'preg-loss',
        goatId: 'g-sick',
        tagNumber: 'GOAT-0004',
        goatName: 'Lelistu',
        status: 'MISCARRIED',
        checkDate: d('2026-11-12'),
        expectedKiddingDate: null,
        estimatedFetusCount: 1,
        confirmationMethod: 'PALPATION',
        complicationsObserved: true,
        complicationNotes: 'Mid-gestation abortion recorded',
        notes: null,
      },
    ],
    births: [
      // 9. Newborn monitoring (low birth weight + no colostrum confirmed)
      {
        id: 'birth-1',
        motherId: 'g-preg',
        motherTagNumber: 'GOAT-0002',
        motherName: 'Biftu',
        kiddingDate: d('2026-12-10'),
        deliveryType: 'NORMAL',
        stillbornCount: 0,
        motherInsufficientMilk: true,
        complications: null,
        kids: [
          {
            id: 'kid-watch-1',
            kidTagNumber: 'GOAT-0011',
            kidGoatId: 'g-kid',
            kidGoatStatus: 'ACTIVE',
            temporaryName: 'Bona',
            birthWeightKg: 1.9,
            birthStatus: 'ALIVE',
            healthCondition: 'WEAK',
            requiresMonitoring: true,
            monitoringNotes: 'Bottle feeding supplement',
            colostrumGiven: false,
          },
        ],
      },
    ],
    vaccinations: [
      // 2. Upcoming vaccination (in 4 days)
      {
        id: 'vax-1',
        goatId: 'g-buck',
        tagNumber: 'GOAT-0001',
        goatName: 'Abdi',
        vaccineName: 'NVI PPR',
        diseaseTarget: 'PPR',
        administeredDate: d('2026-06-25'),
        nextDueDate: d('2026-12-22'),
      },
    ],
    dewormings: [
      // 3. Upcoming deworming (in 3 days)
      {
        id: 'dew-1',
        goatId: 'g-preg',
        tagNumber: 'GOAT-0002',
        goatName: 'Biftu',
        productName: 'Albendazole 300mg',
        parasiteTarget: 'Haemonchus',
        administeredDate: d('2026-09-21'),
        nextDueDate: d('2026-12-21'),
      },
    ],
    healthRecords: [
      // 4. Scheduled health examination (in 2 days)
      {
        id: 'hr-sched',
        goatId: 'g-buck',
        tagNumber: 'GOAT-0001',
        goatName: 'Abdi',
        recordedAt: d('2026-12-10'),
        symptomSummary: 'Post-transport wellness review',
        diagnosis: null,
        severity: 'LOW',
        quarantineRequired: false,
        status: 'RECOVERED',
        followUpDate: d('2026-12-20'),
        followUpCompleted: false,
        isVetExam: true,
      },
      // 5. Missed treatment follow-up + 7. Sick goat (undiagnosed -> must NOT invent a diagnosis!)
      {
        id: 'hr-sick-missed',
        goatId: 'g-sick',
        tagNumber: 'GOAT-0004',
        goatName: 'Lelistu',
        recordedAt: d('2026-12-12'),
        symptomSummary: 'Nasal discharge and reduced appetite',
        diagnosis: null,
        severity: 'HIGH',
        quarantineRequired: true,
        status: 'UNDER_TREATMENT',
        followUpDate: d('2026-12-15'), // 3 days overdue
        followUpCompleted: false,
        isVetExam: false,
      },
    ],
    treatments: [],
    weightRecords: [
      // 6. Unusual weight loss (-3.0 kg)
      {
        id: 'w-1',
        goatId: 'g-buck',
        measuredAt: d('2026-12-01'),
        weightKg: 52.0,
        bodyConditionScore: 3.5,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'MONTHLY',
        recordedByName: 'Worker',
        notes: null,
      },
      {
        id: 'w-2',
        goatId: 'g-buck',
        measuredAt: d('2026-12-16'),
        weightKg: 49.0,
        bodyConditionScore: 2.5,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'WEEKLY',
        recordedByName: 'Worker',
        notes: null,
      },
    ],
  };
}

test('generateSmartNotifications creates all 9 alert types without automatically diagnosing diseases', () => {
  const dataset = buildSampleDataset();
  const alerts = generateSmartNotifications(
    dataset,
    DEFAULT_NOTIFICATION_PREFERENCES
  );

  const typesPresent = new Set(alerts.map((a) => a.alertType));
  assert.equal(typesPresent.has('EXPECTED_DELIVERY'), true);
  assert.equal(typesPresent.has('UPCOMING_VACCINATION'), true);
  assert.equal(typesPresent.has('UPCOMING_DEWORMING'), true);
  assert.equal(typesPresent.has('SCHEDULED_HEALTH_EXAM'), true);
  assert.equal(typesPresent.has('MISSED_TREATMENT_FOLLOWUP'), true);
  assert.equal(typesPresent.has('UNUSUAL_WEIGHT_LOSS'), true);
  assert.equal(typesPresent.has('SICK_GOAT'), true);
  assert.equal(typesPresent.has('PREGNANCY_COMPLICATION'), true);
  assert.equal(typesPresent.has('NEWBORN_MONITORING'), true);

  // Non-diagnostic safety verification: undiagnosed sick goat must say awaiting vet diagnosis, never guess CCPP/PPR/etc.
  const sickAlert = alerts.find((a) => a.alertType === 'SICK_GOAT')!;
  assert.ok(sickAlert.message.includes('Awaiting veterinary diagnosis'));
  assert.equal(sickAlert.priority, 'URGENT');

  const weightLossAlert = alerts.find(
    (a) => a.alertType === 'UNUSUAL_WEIGHT_LOSS'
  )!;
  assert.ok(weightLossAlert.message.includes('no automated diagnosis assumed'));
});

test('notifications routes manage preferences, per-user read/unread, history, and RBAC resolution', async () => {
  const dataset = buildSampleDataset();
  const generated = generateSmartNotifications(
    dataset,
    DEFAULT_NOTIFICATION_PREFERENCES
  );

  const store: NotificationItemDto[] = generated.map((g, idx) => ({
    id: `notif-${idx + 1}`,
    alertKey: g.alertKey,
    alertType: g.alertType,
    priority: g.priority,
    status: 'ACTIVE',
    title: g.title,
    titleAm: g.titleAm,
    message: g.message,
    messageAm: g.messageAm,
    goatId: g.goatId,
    goatTagNumber: null,
    goatName: null,
    sourceTable: g.sourceTable,
    sourceRecordId: g.sourceRecordId,
    dueDate: g.dueDate ? g.dueDate.toISOString().slice(0, 10) : null,
    lastTriggeredAt: '2026-12-18T10:00:00.000Z',
    createdAt: '2026-12-18T10:00:00.000Z',
    isRead: false,
    readAt: null,
    resolvedAt: null,
    resolvedByName: null,
    resolutionNotes: null,
  }));

  const readByUser = new Map<string, Set<string>>();
  const prefsByUser = new Map<string, NotificationPreferenceConfig>();

  const getUserPrefs = (userId: string): NotificationPreferenceConfig =>
    prefsByUser.get(userId) ?? { ...DEFAULT_NOTIFICATION_PREFERENCES };

  const service: NotificationsServiceDeps = {
    async getNotificationCenter(userId, role, query = {}) {
      const reads = readByUser.get(userId) ?? new Set<string>();
      const rows = store.map((r) => ({
        ...r,
        isRead: reads.has(r.id),
        readAt: reads.has(r.id) ? '2026-12-18T11:00:00.000Z' : null,
      }));
      return applyPreferencesAndFilters({
        rows,
        preferences: getUserPrefs(userId),
        query,
        canResolve: hasPermission(role, 'notifications:resolve'),
        asOfDate: '2026-12-18',
      });
    },
    async getPreferences(userId) {
      return getUserPrefs(userId);
    },
    async updatePreferences(userId, input) {
      const next = { ...getUserPrefs(userId), ...input };
      prefsByUser.set(userId, next);
      return next;
    },
    async markAsRead(notificationId, userId) {
      if (!store.some((s) => s.id === notificationId)) {
        throw notFound('Notification not found');
      }
      const set = readByUser.get(userId) ?? new Set<string>();
      set.add(notificationId);
      readByUser.set(userId, set);
    },
    async markAsUnread(notificationId, userId) {
      const set = readByUser.get(userId);
      if (set) set.delete(notificationId);
    },
    async markAllAsRead(userId) {
      const set = readByUser.get(userId) ?? new Set<string>();
      let count = 0;
      for (const item of store) {
        if (item.status === 'ACTIVE' && !set.has(item.id)) {
          set.add(item.id);
          count += 1;
        }
      }
      readByUser.set(userId, set);
      return { markedCount: count };
    },
    async resolveNotification(notificationId, userId, role, input) {
      if (!hasPermission(role, 'notifications:resolve')) {
        throw forbidden('Forbidden');
      }
      const item = store.find((s) => s.id === notificationId);
      if (!item) throw notFound('Notification not found');
      item.status = 'RESOLVED';
      item.resolvedAt = '2026-12-18T12:00:00.000Z';
      item.resolvedByName = role;
      item.resolutionNotes = input.resolutionNotes ?? null;
      const set = readByUser.get(userId) ?? new Set<string>();
      set.add(notificationId);
      readByUser.set(userId, set);
      return { ...item, isRead: true, readAt: '2026-12-18T12:00:00.000Z' };
    },
    async reopenNotification(notificationId, _userId, role) {
      if (!hasPermission(role, 'notifications:resolve')) {
        throw forbidden('Forbidden');
      }
      const item = store.find((s) => s.id === notificationId);
      if (!item) throw notFound('Notification not found');
      item.status = 'ACTIVE';
      item.resolvedAt = null;
      item.resolvedByName = null;
      item.resolutionNotes = null;
      return { ...item };
    },
  };

  const verifier: SessionVerifier = {
    async verifyActiveSession(tokenId) {
      const role = tokenId as UserRole;
      return {
        id: `sess-${role}`,
        user: {
          id: `user-${role}`,
          email: `${role.toLowerCase()}@agaro.et`,
          role,
          isActive: true,
        },
      };
    },
  };

  const router = express.Router();
  router.use('/notifications', createNotificationsRouter(service, verifier));
  const app = createApp(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const makeToken = (role: UserRole) =>
    jwt.sign(
      {
        sub: `user-${role}`,
        email: `${role.toLowerCase()}@agaro.et`,
        role,
        sid: `sess-${role}`,
        jti: role,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

  const attendantToken = makeToken(UserRole.ATTENDANT);
  const vetToken = makeToken(UserRole.VETERINARIAN);
  const mgrToken = makeToken(UserRole.MANAGER);

  try {
    // 1. Fetch active notifications -> sorted by priority, all unread initially
    const listRes = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as {
      permissions: { canResolve: boolean };
      summary: { totalActive: number; unreadActive: number };
      notifications: NotificationItemDto[];
    };
    assert.equal(listBody.permissions.canResolve, true);
    assert.ok(listBody.summary.totalActive >= 9);
    assert.equal(listBody.summary.unreadActive, listBody.summary.totalActive);

    const firstId = listBody.notifications[0].id;

    // 2. Mark single alert read -> unread count decrements for Vet, stays unchanged for Manager!
    assert.equal(
      (
        await fetch(`${baseUrl}/notifications/${firstId}/read`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${vetToken}` },
        })
      ).status,
      200
    );

    const vetUnreadCheck = (await (
      await fetch(`${baseUrl}/notifications?readState=READ`, {
        headers: { Authorization: `Bearer ${vetToken}` },
      })
    ).json()) as { notifications: NotificationItemDto[] };
    assert.equal(vetUnreadCheck.notifications.length, 1);

    const mgrCheck = (await (
      await fetch(`${baseUrl}/notifications`, {
        headers: { Authorization: `Bearer ${mgrToken}` },
      })
    ).json()) as { summary: { totalActive: number; unreadActive: number } };
    assert.equal(mgrCheck.summary.unreadActive, mgrCheck.summary.totalActive);

    // 3. Attendant CANNOT resolve alerts (403), Vet CAN resolve (200) -> moves to history
    assert.equal(
      (
        await fetch(`${baseUrl}/notifications/${firstId}/resolve`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${attendantToken}`,
          },
          body: JSON.stringify({ resolutionNotes: 'Attempted by worker' }),
        })
      ).status,
      403
    );

    const resolveRes = await fetch(`${baseUrl}/notifications/${firstId}/resolve`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({ resolutionNotes: 'Clinical check completed' }),
    });
    assert.equal(resolveRes.status, 200);

    const historyRes = (await (
      await fetch(`${baseUrl}/notifications?status=RESOLVED`, {
        headers: { Authorization: `Bearer ${mgrToken}` },
      })
    ).json()) as {
      summary: { resolvedHistoryCount: number };
      notifications: NotificationItemDto[];
    };
    assert.equal(historyRes.summary.resolvedHistoryCount, 1);
    assert.equal(
      historyRes.notifications[0].resolutionNotes,
      'Clinical check completed'
    );

    // 4. Update notification preferences (minPriority=URGENT, disable UPCOMING_DEWORMING) -> filters active feed
    const prefRes = await fetch(`${baseUrl}/notifications/preferences`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        minPriority: 'URGENT',
        enableUpcomingDeworming: false,
      }),
    });
    assert.equal(prefRes.status, 200);

    const filteredFeed = (await (
      await fetch(`${baseUrl}/notifications?status=ACTIVE`, {
        headers: { Authorization: `Bearer ${mgrToken}` },
      })
    ).json()) as { notifications: NotificationItemDto[] };
    assert.ok(filteredFeed.notifications.length > 0);
    assert.ok(
      filteredFeed.notifications.every((n) => n.priority === 'URGENT')
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
