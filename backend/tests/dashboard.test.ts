import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import {
  computeDashboardSummary,
  type DashboardDataset,
} from '../src/modules/dashboard/dashboard.calculator.js';
import { createDashboardRouter } from '../src/modules/dashboard/dashboard.routes.js';
import {
  createDashboardService,
  type DashboardRepository,
} from '../src/modules/dashboard/dashboard.service.js';

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function buildSampleDataset(): DashboardDataset {
  return {
    asOf: d('2026-12-17'),
    reminderLeadDays: 7,
    kidAgeThresholdDays: 180,
    currency: 'ETB',
    goats: [
      {
        id: 'g-buck-1',
        tagNumber: 'AGF-0001',
        name: 'Abdi',
        sex: 'MALE',
        dateOfBirth: d('2023-03-10'),
        acquisitionDate: d('2024-01-15'),
        status: 'ACTIVE',
        penName: 'Breeding Pen A',
        hasHealthActivity: true,
      },
      {
        id: 'g-doe-1',
        tagNumber: 'AGF-0002',
        name: 'Biftu',
        sex: 'FEMALE',
        dateOfBirth: d('2023-05-01'),
        acquisitionDate: d('2024-02-10'),
        status: 'PREGNANT',
        penName: 'Maternity Pen B',
        hasHealthActivity: true,
      },
      {
        id: 'g-doe-2',
        tagNumber: 'AGF-0003',
        name: 'Korme',
        sex: 'FEMALE',
        dateOfBirth: d('2024-01-12'),
        acquisitionDate: d('2024-06-05'),
        status: 'LACTATING',
        penName: 'Lactation Pen D',
        hasHealthActivity: false, // missing health record alert
      },
      {
        id: 'g-doe-3',
        tagNumber: 'AGF-0004',
        name: 'Lelistu',
        sex: 'FEMALE',
        dateOfBirth: d('2024-03-18'),
        acquisitionDate: d('2025-11-20'),
        status: 'QUARANTINE',
        penName: 'Quarantine Bay',
        hasHealthActivity: true,
      },
      {
        id: 'g-kid-f',
        tagNumber: 'AGF-0005',
        name: 'Ayantu',
        sex: 'FEMALE',
        dateOfBirth: d('2026-09-10'), // < 180 days -> Female kid
        acquisitionDate: d('2026-09-10'),
        status: 'ACTIVE',
        penName: 'Growing Pen C',
        hasHealthActivity: true,
      },
      {
        id: 'g-kid-m',
        tagNumber: 'AGF-0006',
        name: 'Bona',
        sex: 'MALE',
        dateOfBirth: d('2026-10-18'), // < 180 days -> Male kid
        acquisitionDate: d('2026-10-18'),
        status: 'ACTIVE',
        penName: 'Lactation Pen D',
        hasHealthActivity: false, // missing health record alert
      },
      {
        id: 'g-sold',
        tagNumber: 'AGF-0007',
        name: 'Daba',
        sex: 'CASTRATED',
        dateOfBirth: d('2024-02-01'),
        acquisitionDate: d('2024-07-01'),
        status: 'SOLD', // Must NOT count in active herd totals
        penName: null,
        hasHealthActivity: true,
      },
      {
        id: 'g-dead',
        tagNumber: 'AGF-0008',
        name: 'Chaltu',
        sex: 'FEMALE',
        dateOfBirth: d('2024-04-04'),
        acquisitionDate: d('2024-08-12'),
        status: 'DECEASED', // Must NOT count in active herd totals
        penName: null,
        hasHealthActivity: true,
      },
    ],
    pregnancies: [
      {
        id: 'preg-1',
        goatId: 'g-doe-1',
        tagNumber: 'AGF-0002',
        goatName: 'Biftu',
        status: 'CONFIRMED',
        checkDate: d('2026-10-05'),
        expectedKiddingDate: d('2026-12-28'), // 11 days away -> upcoming delivery alert
        estimatedFetusCount: 2,
        confirmationMethod: 'ULTRASOUND',
        notes: null,
      },
      {
        id: 'preg-loss',
        goatId: 'g-doe-3',
        tagNumber: 'AGF-0004',
        goatName: 'Lelistu',
        status: 'MISCARRIED',
        checkDate: d('2026-10-15'),
        expectedKiddingDate: null,
        estimatedFetusCount: 1,
        confirmationMethod: 'PALPATION',
        notes: 'Early gestation loss',
      },
    ],
    births: [
      {
        id: 'birth-1',
        motherId: 'g-doe-2',
        motherTagNumber: 'AGF-0003',
        motherName: 'Korme',
        kiddingDate: d('2026-10-18'),
        deliveryType: 'ASSISTED',
        totalKidsBorn: 2,
        liveKidsCount: 1,
        stillbornCount: 1,
        complications: 'Dystocia assisted delivery',
      },
    ],
    healthRecords: [
      {
        id: 'hr-1',
        goatId: 'g-doe-3',
        tagNumber: 'AGF-0004',
        goatName: 'Lelistu',
        recordedAt: d('2026-12-10'),
        symptomSummary: 'Nasal discharge and fever',
        diagnosis: 'Respiratory infection',
        severity: 'HIGH',
        quarantineRequired: true,
        status: 'UNDER_TREATMENT',
      },
    ],
    treatments: [
      {
        id: 'tr-1',
        goatId: 'g-doe-3',
        startDate: d('2026-12-10'),
        endDate: d('2026-12-20'),
      },
    ],
    vaccinations: [
      // Older CCPP dose whose due date was surpassed by newer booster (must NOT count overdue)
      {
        id: 'v-old',
        goatId: 'g-buck-1',
        tagNumber: 'AGF-0001',
        goatName: 'Abdi',
        vaccineName: 'CCPP Vax',
        diseaseTarget: 'CCPP',
        administeredDate: d('2025-12-01'),
        nextDueDate: d('2026-12-01'),
      },
      {
        id: 'v-new',
        goatId: 'g-buck-1',
        tagNumber: 'AGF-0001',
        goatName: 'Abdi',
        vaccineName: 'CCPP Vax',
        diseaseTarget: 'CCPP',
        administeredDate: d('2026-12-02'),
        nextDueDate: d('2027-12-02'),
      },
      // Overdue PPR vaccination on Biftu
      {
        id: 'v-overdue',
        goatId: 'g-doe-1',
        tagNumber: 'AGF-0002',
        goatName: 'Biftu',
        vaccineName: 'PPR Live',
        diseaseTarget: 'PPR',
        administeredDate: d('2025-12-01'),
        nextDueDate: d('2026-12-10'), // 7 days overdue as of 2026-12-17
      },
      // Due within 7 days on Ayantu
      {
        id: 'v-due-soon',
        goatId: 'g-kid-f',
        tagNumber: 'AGF-0005',
        goatName: 'Ayantu',
        vaccineName: 'Pasteurella',
        diseaseTarget: 'Pasteurellosis',
        administeredDate: d('2026-06-20'),
        nextDueDate: d('2026-12-20'), // 3 days away -> due, not overdue
      },
    ],
    dewormings: [
      {
        id: 'dw-1',
        goatId: 'g-kid-f',
        parasiteTarget: 'Nematodes',
        administeredDate: d('2026-09-20'),
        nextDueDate: d('2026-12-21'), // 4 days away -> due
      },
    ],
    financeAggregates: [
      { type: 'INCOME', category: 'GOAT_SALE', totalAmount: 14500 },
      { type: 'EXPENSE', category: 'FEED', totalAmount: 3200 },
      { type: 'EXPENSE', category: 'VETERINARY', totalAmount: 450 },
      { type: 'EXPENSE', category: 'VACCINE', totalAmount: 260 },
      { type: 'EXPENSE', category: 'DEWORMER', totalAmount: 90 },
      { type: 'EXPENSE', category: 'LABOR', totalAmount: 2000 },
    ],
  };
}

test('dashboard calculator computes accurate herd, health, reproduction, finance, and alert metrics', () => {
  const dataset = buildSampleDataset();
  const summary = computeDashboardSummary(dataset, 'ADMIN');

  // Herd counts exclude SOLD & DECEASED (8 total rows - 2 off-farm = 6 active)
  assert.equal(summary.herd.totalGoats, 6);
  assert.equal(summary.herd.adultFemales, 3); // Biftu, Korme, Lelistu
  assert.equal(summary.herd.adultMales, 1); // Abdi
  assert.equal(summary.herd.femaleKids, 1); // Ayantu
  assert.equal(summary.herd.maleKids, 1); // Bona
  assert.equal(summary.herd.pregnantGoats, 1); // Biftu
  assert.equal(summary.herd.nursingMothers, 1); // Korme
  assert.equal(summary.herd.soldCount, 1);
  assert.equal(summary.herd.deceasedCount, 1);

  // Health counts
  assert.equal(summary.health.sickGoats, 1); // Lelistu
  assert.equal(summary.health.quarantinedGoats, 1);
  assert.equal(summary.health.goatsUnderTreatment, 1);
  assert.equal(summary.health.vaccinationsDue, 2); // Biftu overdue + Ayantu due soon; Abdi cleared by booster
  assert.equal(summary.health.vaccinationsOverdue, 1);
  assert.equal(summary.health.dewormingsDue, 1);
  assert.equal(summary.health.dewormingsOverdue, 0);

  // Reproduction counts
  assert.equal(summary.reproduction.expectedDeliveries, 1);
  assert.equal(summary.reproduction.successfulBirths, 1);
  assert.equal(summary.reproduction.totalLiveKidsBorn, 1);
  assert.equal(summary.reproduction.stillbirths, 1);
  assert.equal(summary.reproduction.pregnancyLosses, 1);

  // Finance counts (ADMIN)
  assert.ok(summary.finance);
  assert.equal(summary.finance.totalIncome, 14500);
  assert.equal(summary.finance.totalExpenses, 6000);
  assert.equal(summary.finance.veterinaryExpenses, 800); // 450 + 260 + 90
  assert.equal(summary.finance.feedingExpenses, 3200);
  assert.equal(summary.finance.netProfitOrLoss, 8500);
  assert.equal(summary.finance.netStatus, 'PROFIT');

  // Alerts
  assert.equal(summary.alerts.totals.upcomingDeliveries, 1);
  assert.equal(summary.alerts.upcomingDeliveries[0].daysUntil, 11);
  assert.equal(summary.alerts.totals.overdueVaccinations, 1);
  assert.equal(summary.alerts.overdueVaccinations[0].daysOverdue, 7);
  assert.equal(summary.alerts.totals.sickAnimals, 1);
  assert.equal(summary.alerts.totals.pregnancyComplications, 2); // 1 miscarriage + 1 assisted birth with stillborn
  assert.equal(summary.alerts.totals.missingHealthRecords, 2); // Korme & Bona
});

test('dashboard routes enforce authentication and role-based financial authorization', async () => {
  const dataset = buildSampleDataset();
  const repo: DashboardRepository = {
    ensureReady() {},
    async fetchDataset() {
      return dataset;
    },
  };
  const service = createDashboardService(repo);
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
  router.use('/dashboard', createDashboardRouter(service, verifier));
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

  try {
    // Unauthenticated blocked
    assert.equal((await fetch(`${baseUrl}/dashboard/summary`)).status, 401);
    assert.equal((await fetch(`${baseUrl}/dashboard/finance`)).status, 401);

    // MANAGER receives full finance on summary and 200 on /dashboard/finance
    const mgrSummary = await fetch(`${baseUrl}/dashboard/summary`, {
      headers: { Authorization: `Bearer ${makeToken('MANAGER')}` },
    });
    assert.equal(mgrSummary.status, 200);
    const mgrBody = (await mgrSummary.json()) as {
      finance: { netProfitOrLoss: number } | null;
      permissions: { canViewFinance: boolean };
    };
    assert.equal(mgrBody.permissions.canViewFinance, true);
    assert.equal(mgrBody.finance?.netProfitOrLoss, 8500);

    assert.equal(
      (
        await fetch(`${baseUrl}/dashboard/finance`, {
          headers: { Authorization: `Bearer ${makeToken('MANAGER')}` },
        })
      ).status,
      200
    );

    // VETERINARIAN & ATTENDANT (Farm Worker) receive null finance on summary and 403 on /dashboard/finance
    for (const restrictedRole of ['VETERINARIAN', 'ATTENDANT'] as const) {
      const token = makeToken(restrictedRole);
      const sumRes = await fetch(`${baseUrl}/dashboard/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(sumRes.status, 200);
      const sumBody = (await sumRes.json()) as {
        finance: unknown;
        permissions: { canViewFinance: boolean };
      };
      assert.equal(sumBody.permissions.canViewFinance, false);
      assert.equal(sumBody.finance, null);

      const finRes = await fetch(`${baseUrl}/dashboard/finance`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(finRes.status, 403);
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
