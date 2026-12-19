import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import {
  calculateExpectedDueDateFromMating,
  computePregnancyMonitoringOverview,
  toIsoDate,
} from '../src/modules/pregnancy/pregnancy.calculator.js';
import { createPregnancyRouter } from '../src/modules/pregnancy/pregnancy.routes.js';
import type { PregnancyServiceDeps } from '../src/modules/pregnancy/pregnancy.service.js';
import { badRequest, forbidden, notFound } from '../src/utils/appError.js';

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

test('150-day default gestation calculation, non-assumption of mating, all 4 alert categories, calendar events, and reproductive history', () => {
  const matingDate = utcDate('2026-01-01');
  const due150 = calculateExpectedDueDateFromMating(matingDate, 150);
  assert.equal(toIsoDate(due150), '2026-05-31');

  const overview = computePregnancyMonitoringOverview({
    asOf: utcDate('2026-05-20'),
    gestationDays: 150,
    reminderLeadDays: 14,
    goats: [
      {
        id: 'doe-upcoming',
        tagNumber: 'GOAT-0001',
        name: 'Biftu',
        breed: 'Hararghe',
        status: 'PREGNANT',
        primaryPhotoUrl: '/uploads/GOAT-0001.jpg',
      },
      {
        id: 'doe-overdue',
        tagNumber: 'GOAT-0002',
        name: 'Chaltu',
        breed: 'Boer Cross',
        status: 'PREGNANT',
        primaryPhotoUrl: '/uploads/GOAT-0002.jpg',
      },
      {
        id: 'doe-pending-mating',
        tagNumber: 'GOAT-0003',
        name: 'Lomi',
        breed: 'Somali',
        status: 'ACTIVE',
        primaryPhotoUrl: '/uploads/GOAT-0003.jpg',
      },
      {
        id: 'doe-loss',
        tagNumber: 'GOAT-0004',
        name: 'Sifan',
        breed: 'Hararghe',
        status: 'ACTIVE',
        primaryPhotoUrl: null,
      },
    ],
    breedings: [
      {
        id: 'br-1',
        doeId: 'doe-upcoming',
        doeTagNumber: 'GOAT-0001',
        doeName: 'Biftu',
        doeBreed: 'Hararghe',
        doePhotoUrl: '/uploads/GOAT-0001.jpg',
        sireId: 'buck-1',
        sireTagNumber: 'GOAT-0010',
        sireName: 'Abeba',
        sireExternalInfo: null,
        breedingMethod: 'NATURAL',
        breedingDate: utcDate('2026-01-01'),
        expectedCheckDate: utcDate('2026-02-05'),
        expectedDueDate: due150,
        outcome: 'CONCEIVED',
        notes: 'Observed strong standing heat',
      },
      {
        id: 'br-pending',
        doeId: 'doe-pending-mating',
        doeTagNumber: 'GOAT-0003',
        doeName: 'Lomi',
        doeBreed: 'Somali',
        doePhotoUrl: '/uploads/GOAT-0003.jpg',
        sireId: 'buck-1',
        sireTagNumber: 'GOAT-0010',
        sireName: 'Abeba',
        sireExternalInfo: null,
        breedingMethod: 'NATURAL',
        breedingDate: utcDate('2026-04-10'),
        expectedCheckDate: utcDate('2026-05-15'),
        expectedDueDate: utcDate('2026-09-07'),
        outcome: 'PENDING',
        notes: 'Mated once in morning pen',
      },
    ],
    pregnancies: [
      {
        id: 'preg-1',
        goatId: 'doe-upcoming',
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatBreed: 'Hararghe',
        goatStatus: 'PREGNANT',
        goatPhotoUrl: '/uploads/GOAT-0001.jpg',
        breedingRecordId: 'br-1',
        matingDate: utcDate('2026-01-01'),
        sireTagNumber: 'GOAT-0010',
        sireName: 'Abeba',
        checkDate: utcDate('2026-02-10'),
        confirmationMethod: 'ULTRASOUND',
        status: 'CONFIRMED',
        estimatedFetusCount: 2,
        expectedKiddingDate: due150,
        isVetExam: true,
        examinerName: 'Dr. Dawit',
        complicationsObserved: false,
        complicationNotes: null,
        dueDateAdjustedReason: null,
        vetAdjustedAt: null,
        checkedByName: 'Dr. Dawit',
        notes: 'Healthy twins seen on ultrasound',
        createdAt: utcDate('2026-02-10'),
      },
      {
        id: 'preg-2',
        goatId: 'doe-overdue',
        goatTagNumber: 'GOAT-0002',
        goatName: 'Chaltu',
        goatBreed: 'Boer Cross',
        goatStatus: 'PREGNANT',
        goatPhotoUrl: '/uploads/GOAT-0002.jpg',
        breedingRecordId: null,
        matingDate: utcDate('2025-12-10'),
        sireTagNumber: null,
        sireName: null,
        checkDate: utcDate('2026-01-20'),
        confirmationMethod: 'PALPATION',
        status: 'CONFIRMED',
        estimatedFetusCount: 1,
        expectedKiddingDate: utcDate('2026-05-14'), // 6 days past due on 2026-05-20
        isVetExam: true,
        examinerName: 'Dr. Dawit',
        complicationsObserved: true,
        complicationNotes: 'Mild udder edema monitored by vet',
        dueDateAdjustedReason: 'Large single fetus palpated earlier',
        vetAdjustedAt: utcDate('2026-01-20'),
        checkedByName: 'Dr. Dawit',
        notes: null,
        createdAt: utcDate('2026-01-20'),
      },
      {
        id: 'preg-loss-1',
        goatId: 'doe-loss',
        goatTagNumber: 'GOAT-0004',
        goatName: 'Sifan',
        goatBreed: 'Hararghe',
        goatStatus: 'ACTIVE',
        goatPhotoUrl: null,
        breedingRecordId: null,
        matingDate: null,
        sireTagNumber: null,
        sireName: null,
        checkDate: utcDate('2026-05-01'),
        confirmationMethod: 'OBSERVATION',
        status: 'MISCARRIED',
        estimatedFetusCount: null,
        expectedKiddingDate: null,
        isVetExam: true,
        examinerName: 'Dr. Dawit',
        complicationsObserved: true,
        complicationNotes: 'Late gestational abortion — isolated & sampled',
        dueDateAdjustedReason: null,
        vetAdjustedAt: null,
        checkedByName: 'Dr. Dawit',
        notes: null,
        createdAt: utcDate('2026-05-01'),
      },
    ],
    births: [],
  });

  // Rule check: Pending mating (GOAT-0003) does NOT appear in pregnantGoats
  assert.equal(overview.pregnantGoats.length, 2);
  assert.ok(!overview.pregnantGoats.some((g) => g.tagNumber === 'GOAT-0003'));

  // Pregnant goat card contains photo, ID, mating date, and estimated delivery date
  const biftuCard = overview.pregnantGoats.find((g) => g.tagNumber === 'GOAT-0001')!;
  assert.equal(biftuCard.primaryPhotoUrl, '/uploads/GOAT-0001.jpg');
  assert.equal(biftuCard.matingDate, '2026-01-01');
  assert.equal(biftuCard.estimatedDeliveryDate, '2026-05-31');
  assert.equal(biftuCard.daysRemaining, 11);

  // All 4 alert types populated accurately
  assert.equal(overview.alerts.pregnancyExamsDue.length, 1);
  assert.equal(overview.alerts.pregnancyExamsDue[0].tagNumber, 'GOAT-0003');
  assert.equal(overview.alerts.pregnancyExamsDue[0].isOverdue, true);

  assert.equal(overview.alerts.upcomingDeliveries.length, 1);
  assert.equal(overview.alerts.upcomingDeliveries[0].tagNumber, 'GOAT-0001');

  assert.equal(overview.alerts.overdueDeliveries.length, 1);
  assert.equal(overview.alerts.overdueDeliveries[0].tagNumber, 'GOAT-0002');
  assert.equal(overview.alerts.overdueDeliveries[0].daysOverdue, 6);

  assert.equal(overview.alerts.pregnancyComplications.length, 2);

  // Calendar events cover matings, exams, vet checks, expected due, overdue, loss
  const eventTypes = new Set(overview.calendarEvents.map((e) => e.type));
  assert.ok(eventTypes.has('MATING'));
  assert.ok(eventTypes.has('PREGNANCY_CHECK'));
  assert.ok(eventTypes.has('VET_EXAM'));
  assert.ok(eventTypes.has('EXPECTED_DELIVERY'));
  assert.ok(eventTypes.has('OVERDUE_DELIVERY'));
  assert.ok(eventTypes.has('PREGNANCY_LOSS'));

  // Reproductive history ordered descending by eventDate
  assert.ok(overview.reproductiveHistory.length >= 5);
  assert.ok(
    overview.reproductiveHistory[0].eventDate >=
      overview.reproductiveHistory[overview.reproductiveHistory.length - 1].eventDate
  );
});

test('pregnancy routes enforce RBAC, due-date vet adjustment reason, confirmation, and loss recording', async () => {
  const matingDate = utcDate('2026-02-01');
  const defaultDue = calculateExpectedDueDateFromMating(matingDate, 150);

  const exams = new Map<
    string,
    {
      id: string;
      goatId: string;
      breedingRecordId: string | null;
      checkDate: string;
      confirmationMethod: string;
      status: string;
      estimatedFetusCount: number | null;
      expectedKiddingDate: string | null;
      isVetExam: boolean;
      examinerName: string | null;
      complicationsObserved: boolean;
      complicationNotes: string | null;
      dueDateAdjustedReason: string | null;
      notes: string | null;
    }
  >();

  const service: PregnancyServiceDeps = {
    async getOverview() {
      return computePregnancyMonitoringOverview({
        asOf: utcDate('2026-03-10'),
        gestationDays: 150,
        reminderLeadDays: 14,
        goats: [
          {
            id: 'doe-1',
            tagNumber: 'GOAT-0001',
            name: 'Biftu',
            breed: 'Hararghe',
            status: 'ACTIVE',
            primaryPhotoUrl: '/uploads/GOAT-0001.jpg',
          },
        ],
        breedings: [
          {
            id: 'br-1',
            doeId: 'doe-1',
            doeTagNumber: 'GOAT-0001',
            doeName: 'Biftu',
            doeBreed: 'Hararghe',
            doePhotoUrl: '/uploads/GOAT-0001.jpg',
            sireId: null,
            sireTagNumber: 'GOAT-0002',
            sireName: 'Abeba',
            sireExternalInfo: null,
            breedingMethod: 'NATURAL',
            breedingDate: matingDate,
            expectedCheckDate: utcDate('2026-03-08'),
            expectedDueDate: defaultDue,
            outcome: 'PENDING',
            notes: null,
          },
        ],
        pregnancies: Array.from(exams.values()).map((ex) => ({
          id: ex.id,
          goatId: ex.goatId,
          goatTagNumber: 'GOAT-0001',
          goatName: 'Biftu',
          goatBreed: 'Hararghe',
          goatStatus: ex.status === 'CONFIRMED' ? 'PREGNANT' : 'ACTIVE',
          goatPhotoUrl: '/uploads/GOAT-0001.jpg',
          breedingRecordId: ex.breedingRecordId,
          matingDate,
          sireTagNumber: 'GOAT-0002',
          sireName: 'Abeba',
          checkDate: utcDate(ex.checkDate),
          confirmationMethod: ex.confirmationMethod,
          status: ex.status as 'CONFIRMED' | 'SUSPECTED' | 'NOT_PREGNANT' | 'MISCARRIED' | 'COMPLETED',
          estimatedFetusCount: ex.estimatedFetusCount,
          expectedKiddingDate: ex.expectedKiddingDate
            ? utcDate(ex.expectedKiddingDate)
            : null,
          isVetExam: ex.isVetExam,
          examinerName: ex.examinerName,
          complicationsObserved: ex.complicationsObserved,
          complicationNotes: ex.complicationNotes,
          dueDateAdjustedReason: ex.dueDateAdjustedReason,
          vetAdjustedAt: ex.dueDateAdjustedReason ? new Date() : null,
          checkedByName: 'Dr. Dawit',
          notes: ex.notes,
          createdAt: new Date(),
        })),
        births: [],
      });
    },

    async createExamination(input, _userId, role) {
      const dueDateIso = input.expectedKiddingDate
        ? toIsoDate(input.expectedKiddingDate)
        : toIsoDate(defaultDue);
      const isAdjusted =
        Boolean(input.expectedKiddingDate) && dueDateIso !== toIsoDate(defaultDue);
      if (isAdjusted) {
        if (role !== UserRole.ADMIN && role !== UserRole.MANAGER && role !== UserRole.VETERINARIAN) {
          throw forbidden('Only authorized roles can adjust delivery dates');
        }
        if (!input.dueDateAdjustedReason || input.dueDateAdjustedReason.length < 3) {
          throw badRequest('Adjustment reason required');
        }
      }

      const id = `preg-${randomUUID()}`;
      const saved = {
        id,
        goatId: input.goatId,
        breedingRecordId: input.breedingRecordId ?? null,
        checkDate: toIsoDate(input.checkDate),
        confirmationMethod: input.confirmationMethod,
        status: input.status,
        estimatedFetusCount: input.estimatedFetusCount ?? null,
        expectedKiddingDate: dueDateIso,
        isVetExam: input.isVetExam || role === UserRole.VETERINARIAN || isAdjusted,
        examinerName: input.examinerName ?? null,
        complicationsObserved: Boolean(input.complicationsObserved),
        complicationNotes: input.complicationNotes ?? null,
        dueDateAdjustedReason: input.dueDateAdjustedReason ?? null,
        notes: input.notes ?? null,
      };
      exams.set(id, saved);

      return {
        ...saved,
        tagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatBreed: 'Hararghe',
        primaryPhotoUrl: '/uploads/GOAT-0001.jpg',
        matingDate: toIsoDate(matingDate),
        sireTagNumber: 'GOAT-0002',
        defaultEstimatedDeliveryDate: toIsoDate(defaultDue),
        isVetAdjusted: isAdjusted,
        vetAdjustedAt: isAdjusted ? new Date().toISOString() : null,
        checkedByName: 'Dr. Dawit',
      };
    },

    async updateExamination(id, input, _userId, role) {
      const existing = exams.get(id);
      if (!existing) throw notFound('Pregnancy record not found');

      if (input.expectedKiddingDate) {
        const nextDueIso = toIsoDate(input.expectedKiddingDate);
        if (nextDueIso !== existing.expectedKiddingDate) {
          if (role !== UserRole.ADMIN && role !== UserRole.MANAGER && role !== UserRole.VETERINARIAN) {
            throw forbidden('Only authorized roles can adjust delivery dates');
          }
          if (!input.dueDateAdjustedReason || input.dueDateAdjustedReason.length < 3) {
            throw badRequest('Adjustment reason required');
          }
          existing.expectedKiddingDate = nextDueIso;
          existing.dueDateAdjustedReason = input.dueDateAdjustedReason;
        }
      }
      if (input.status) existing.status = input.status;
      if (input.complicationsObserved !== undefined) {
        existing.complicationsObserved = input.complicationsObserved;
      }
      if (input.complicationNotes !== undefined) {
        existing.complicationNotes = input.complicationNotes;
      }

      return {
        ...existing,
        tagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatBreed: 'Hararghe',
        primaryPhotoUrl: '/uploads/GOAT-0001.jpg',
        matingDate: toIsoDate(matingDate),
        sireTagNumber: 'GOAT-0002',
        defaultEstimatedDeliveryDate: toIsoDate(defaultDue),
        isVetAdjusted: Boolean(existing.dueDateAdjustedReason),
        vetAdjustedAt: existing.dueDateAdjustedReason
          ? new Date().toISOString()
          : null,
        checkedByName: 'Dr. Dawit',
      };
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
  router.use('/pregnancy', createPregnancyRouter(service, verifier));
  const app = createApp(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const signToken = (role: UserRole) =>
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

  const vetToken = signToken(UserRole.VETERINARIAN);
  const attendantToken = signToken(UserRole.ATTENDANT);

  try {
    // Attendant can read pregnancy overview, but cannot create/adjust exams
    const readRes = await fetch(`${baseUrl}/pregnancy`, {
      headers: { Authorization: `Bearer ${attendantToken}` },
    });
    assert.equal(readRes.status, 200);

    const attendantWrite = await fetch(`${baseUrl}/pregnancy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        goatId: 'doe-1',
        breedingRecordId: 'br-1',
        checkDate: '2026-03-10',
        confirmationMethod: 'ULTRASOUND',
        status: 'CONFIRMED',
      }),
    });
    assert.equal(attendantWrite.status, 403);

    // Vet confirms pregnancy and auto-derives 150-day due date (2026-07-01)
    const vetCreate = await fetch(`${baseUrl}/pregnancy`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'doe-1',
        breedingRecordId: 'br-1',
        checkDate: '2026-03-10',
        confirmationMethod: 'ULTRASOUND',
        status: 'CONFIRMED',
        estimatedFetusCount: 2,
        isVetExam: true,
        examinerName: 'Dr. Dawit',
      }),
    });
    assert.equal(vetCreate.status, 201);
    const createdExam = ((await vetCreate.json()) as {
      examination: { id: string; expectedKiddingDate: string };
    }).examination;
    assert.equal(createdExam.expectedKiddingDate, '2026-07-01');

    // Adjusting due date without a reason fails validation (400)
    const missingReasonPatch = await fetch(
      `${baseUrl}/pregnancy/${createdExam.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vetToken}`,
        },
        body: JSON.stringify({
          expectedKiddingDate: '2026-06-22',
        }),
      }
    );
    assert.equal(missingReasonPatch.status, 400);

    // Adjusting due date with veterinarian assessment reason succeeds (200)
    const validVetPatch = await fetch(
      `${baseUrl}/pregnancy/${createdExam.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${vetToken}`,
        },
        body: JSON.stringify({
          expectedKiddingDate: '2026-06-22',
          dueDateAdjustedReason: 'Fetal biparietal diameter indicates earlier gestation',
        }),
      }
    );
    assert.equal(validVetPatch.status, 200);
    const updatedExam = ((await validVetPatch.json()) as {
      examination: { expectedKiddingDate: string; isVetAdjusted: boolean };
    }).examination;
    assert.equal(updatedExam.expectedKiddingDate, '2026-06-22');
    assert.equal(updatedExam.isVetAdjusted, true);

    // Overview now includes the pregnant goat with updated due date
    const refreshedOverview = (await (
      await fetch(`${baseUrl}/pregnancy`, {
        headers: { Authorization: `Bearer ${vetToken}` },
      })
    ).json()) as {
      pregnantGoats: Array<{ estimatedDeliveryDate: string; tagNumber: string }>;
    };
    assert.equal(refreshedOverview.pregnantGoats.length, 1);
    assert.equal(refreshedOverview.pregnantGoats[0].tagNumber, 'GOAT-0001');
    assert.equal(
      refreshedOverview.pregnantGoats[0].estimatedDeliveryDate,
      '2026-06-22'
    );
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
