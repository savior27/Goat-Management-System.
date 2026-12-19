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
  computeFeedingOverview,
  computeWeightOverview,
  normalizeFeedToKgApproximation,
  type FeedingSourceRow,
  type WeightGoatSource,
  type WeightRecordSource,
} from '../src/modules/nutrition/nutrition.calculator.js';
import { createNutritionRouter } from '../src/modules/nutrition/nutrition.routes.js';
import type { NutritionServiceDeps } from '../src/modules/nutrition/nutrition.service.js';
import { notFound } from '../src/utils/appError.js';

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

test('computeFeedingOverview aggregates all supported feed & water types, units, costs, and targets', () => {
  assert.equal(normalizeFeedToKgApproximation(2500, 'G'), 2.5);
  assert.equal(normalizeFeedToKgApproximation(15, 'LITERS'), 15);

  const records: FeedingSourceRow[] = [
    {
      id: 'f-1',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      penGroup: 'Main Pen A',
      feedingDate: utcDate('2026-12-10'),
      feedType: 'GREEN_GRASS',
      forageSource: 'Napier grass',
      concentrateType: null,
      quantity: 25,
      unit: 'KG',
      totalCostEtb: 120,
      recordedByName: 'Worker',
      notes: 'Morning cut',
    },
    {
      id: 'f-2',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      penGroup: 'Lactation Pen D',
      feedingDate: utcDate('2026-12-11'),
      feedType: 'TREE_LEAVES',
      forageSource: 'Sesbania & Acacia browse',
      concentrateType: null,
      quantity: 6,
      unit: 'BUNDLES',
      totalCostEtb: 90,
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'f-3',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      penGroup: 'Quarantine Bay',
      feedingDate: utcDate('2026-12-12'),
      feedType: 'HAY',
      forageSource: 'Rhodes hay',
      concentrateType: null,
      quantity: 2,
      unit: 'BALES',
      totalCostEtb: 240,
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'f-4',
      goatId: 'g-abdi',
      goatTagNumber: 'GOAT-0001',
      goatName: 'Abdi',
      penGroup: null,
      feedingDate: utcDate('2026-12-13'),
      feedType: 'CONCENTRATES',
      forageSource: null,
      concentrateType: 'Wheat bran + noug cake',
      quantity: 1.5,
      unit: 'KG',
      totalCostEtb: 60,
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'f-5',
      goatId: 'g-abdi',
      goatTagNumber: 'GOAT-0001',
      goatName: 'Abdi',
      penGroup: null,
      feedingDate: utcDate('2026-12-14'),
      feedType: 'MINERAL_SUPPLEMENTS',
      forageSource: 'Salt & mineral block',
      concentrateType: null,
      quantity: 150,
      unit: 'G',
      totalCostEtb: 15,
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'f-6',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      penGroup: 'Main Pen A',
      feedingDate: utcDate('2026-12-15'),
      feedType: 'CLEAN_WATER',
      forageSource: 'Clean borehole water',
      concentrateType: null,
      quantity: 50,
      unit: 'LITERS',
      totalCostEtb: null,
      recordedByName: 'Worker',
      notes: 'Clean troughs',
    },
    {
      id: 'f-old',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      penGroup: 'Growing Pen C',
      feedingDate: utcDate('2026-10-01'),
      feedType: 'HAY',
      forageSource: null,
      concentrateType: null,
      quantity: 1,
      unit: 'BALES',
      totalCostEtb: 100,
      recordedByName: 'Worker',
      notes: null,
    },
  ];

  const overview = computeFeedingOverview({
    asOf: utcDate('2026-12-16'),
    records,
  });

  assert.equal(overview.stats.totalRecords, 7);
  assert.equal(overview.stats.entriesLast30Days, 6);
  assert.equal(overview.stats.totalCostEtb, 625);
  assert.equal(overview.stats.waterLogsCount, 1);
  assert.equal(overview.stats.distinctGroupsCount, 4);
  assert.equal(overview.stats.individualGoatsFedCount, 1);
  assert.equal(overview.byFeedType.length, 6);
  assert.equal(overview.records[0].feedType, 'CLEAN_WATER');
  assert.equal(overview.records[0].targetType, 'GROUP');
});

test('computeWeightOverview computes auto changes, unexpected loss alerts, and all 4 growth reports', () => {
  const goats: WeightGoatSource[] = [
    // 1. Thriving Kid (<12 months) with initial weight before first WeightRecord
    {
      id: 'g-kid',
      tagNumber: 'GOAT-0009',
      name: 'Bona',
      sex: 'MALE',
      breed: 'Boer Cross',
      status: 'ACTIVE',
      penName: 'Growing Pen C',
      primaryPhotoUrl: null,
      dateOfBirth: utcDate('2026-10-01'),
      acquisitionDate: utcDate('2026-10-01'),
      initialWeightKg: 3.0,
      hasBirthRecord: true,
      birthCount: 0,
      latestKiddingDate: null,
    },
    // 2. Lactating Mother: normal kidding drop within 7 days exempted, later recovering
    {
      id: 'g-mom',
      tagNumber: 'GOAT-0003',
      name: 'Korme',
      sex: 'FEMALE',
      breed: 'Woyto-Guji',
      status: 'LACTATING',
      penName: 'Lactation Pen D',
      primaryPhotoUrl: null,
      dateOfBirth: utcDate('2024-01-01'),
      acquisitionDate: utcDate('2024-06-01'),
      initialWeightKg: 25.0,
      hasBirthRecord: false,
      birthCount: 1,
      latestKiddingDate: utcDate('2026-11-01'),
    },
    // 3. Adult Buck with unexpected weight loss (-3.2 kg, -6.4%)
    {
      id: 'g-sick',
      tagNumber: 'GOAT-0001',
      name: 'Abdi',
      sex: 'MALE',
      breed: 'Boer',
      status: 'ACTIVE',
      penName: 'Breeding Pen A',
      primaryPhotoUrl: null,
      dateOfBirth: utcDate('2023-01-01'),
      acquisitionDate: utcDate('2024-01-01'),
      initialWeightKg: 42.0,
      hasBirthRecord: false,
      birthCount: 0,
      latestKiddingDate: null,
    },
    // 4. Sold goat should be excluded from on-farm alerts & herd cohorts
    {
      id: 'g-sold',
      tagNumber: 'GOAT-0005',
      name: 'Daba',
      sex: 'CASTRATED',
      breed: 'Highland',
      status: 'SOLD',
      penName: 'Fattening Pen E',
      primaryPhotoUrl: null,
      dateOfBirth: utcDate('2024-01-01'),
      acquisitionDate: utcDate('2024-05-01'),
      initialWeightKg: 22.0,
      hasBirthRecord: false,
      birthCount: 0,
      latestKiddingDate: null,
    },
  ];

  const weights: WeightRecordSource[] = [
    // Kid: initial 3.0 on Oct 1 -> 6.0 on Nov 1 (+3.0 kg in 31d = 96.8 g/d) -> 8.8 on Dec 1 (+2.8 kg in 30d = 93.3 g/d)
    {
      id: 'w-kid-1',
      goatId: 'g-kid',
      measuredAt: utcDate('2026-11-01'),
      weightKg: 6.0,
      bodyConditionScore: 3.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'MONTHLY',
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'w-kid-2',
      goatId: 'g-kid',
      measuredAt: utcDate('2026-12-01'),
      weightKg: 8.8,
      bodyConditionScore: 3.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'MONTHLY',
      recordedByName: 'Worker',
      notes: null,
    },
    // Mom: pre-kidding 34.0 on Oct 25 -> post-kidding 30.2 on Nov 3 (-11.2% within 7d of Nov 1 kidding -> normal) -> 31.6 on Dec 1 (+1.4 kg recovery)
    {
      id: 'w-mom-1',
      goatId: 'g-mom',
      measuredAt: utcDate('2026-10-25'),
      weightKg: 34.0,
      bodyConditionScore: 3.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'WEEKLY',
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'w-mom-2',
      goatId: 'g-mom',
      measuredAt: utcDate('2026-11-03'),
      weightKg: 30.2,
      bodyConditionScore: 3.0,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'ROUTINE',
      recordedByName: 'Worker',
      notes: 'Post-kidding check',
    },
    {
      id: 'w-mom-3',
      goatId: 'g-mom',
      measuredAt: utcDate('2026-12-01'),
      weightKg: 31.6,
      bodyConditionScore: 3.0,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'MONTHLY',
      recordedByName: 'Worker',
      notes: null,
    },
    // Buck: 50.0 -> 46.8 (-3.2 kg, -6.4% -> CRITICAL alert because loss >= 3 kg)
    {
      id: 'w-sick-1',
      goatId: 'g-sick',
      measuredAt: utcDate('2026-11-15'),
      weightKg: 50.0,
      bodyConditionScore: 3.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'MONTHLY',
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'w-sick-2',
      goatId: 'g-sick',
      measuredAt: utcDate('2026-12-01'),
      weightKg: 46.8,
      bodyConditionScore: 2.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'WEEKLY',
      recordedByName: 'Worker',
      notes: 'Appetite reduced',
    },
    // Sold goat drop should NOT raise active herd alert
    {
      id: 'w-sold-1',
      goatId: 'g-sold',
      measuredAt: utcDate('2026-11-01'),
      weightKg: 40.0,
      bodyConditionScore: 3.5,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'ROUTINE',
      recordedByName: 'Worker',
      notes: null,
    },
    {
      id: 'w-sold-2',
      goatId: 'g-sold',
      measuredAt: utcDate('2026-11-10'),
      weightKg: 36.0,
      bodyConditionScore: 3.0,
      measurementMethod: 'DIGITAL_SCALE',
      measurementSchedule: 'ROUTINE',
      recordedByName: 'Worker',
      notes: null,
    },
  ];

  const overview = computeWeightOverview({
    asOf: utcDate('2026-12-15'),
    goats,
    weights,
  });

  // Unexpected weight loss alerts: ONLY Abdi (not Korme's normal kidding drop, not Daba who is SOLD)
  assert.equal(overview.unexpectedWeightLossAlerts.length, 1);
  assert.equal(overview.unexpectedWeightLossAlerts[0].tagNumber, 'GOAT-0001');
  assert.equal(overview.unexpectedWeightLossAlerts[0].lossKg, 3.2);
  assert.equal(overview.unexpectedWeightLossAlerts[0].severity, 'CRITICAL');

  // Individual growth report + chart series prepending initial weight
  const kidReport = overview.reports.individualGrowth.find(
    (r) => r.goatId === 'g-kid'
  )!;
  assert.equal(kidReport.initialWeightKg, 3.0);
  assert.equal(kidReport.latestWeightKg, 8.8);
  assert.equal(kidReport.totalGainKg, 5.8);
  assert.equal(kidReport.trend, 'GAINING');
  assert.equal(kidReport.series.length, 3); // Oct 1 initial + Nov 1 + Dec 1
  assert.equal(kidReport.series[0].date, '2026-10-01');
  assert.equal(kidReport.series[0].weightKg, 3.0);

  // Kid development report
  assert.equal(overview.reports.kidDevelopment.length, 1);
  assert.equal(overview.reports.kidDevelopment[0].developmentStatus, 'THRIVING');

  // Mother recovery report
  assert.equal(overview.reports.motherRecovery.length, 1);
  assert.equal(overview.reports.motherRecovery[0].postBirthWeightKg, 30.2);
  assert.equal(overview.reports.motherRecovery[0].recoveryChangeKg, 1.4);
  assert.equal(
    overview.reports.motherRecovery[0].recoveryStatus,
    'RECOVERING_GAINING'
  );

  // Herd growth cohorts (excludes SOLD goat)
  assert.equal(overview.reports.herdGrowth.cohorts.length, 3);
  const kidCohort = overview.reports.herdGrowth.cohorts.find((c) =>
    c.cohort.includes('Kids')
  )!;
  assert.equal(kidCohort.goatCount, 1);
  assert.equal(kidCohort.averageLatestWeightKg, 8.8);
});

test('nutrition routes enforce RBAC, input validation, and support full feeding & weight workflows', async () => {
  const goatStore = new Map<string, WeightGoatSource>([
    [
      'g-1',
      {
        id: 'g-1',
        tagNumber: 'GOAT-0001',
        name: 'Biftu',
        sex: 'FEMALE',
        breed: 'Hararghe',
        status: 'ACTIVE',
        penName: 'Main Pen A',
        primaryPhotoUrl: null,
        dateOfBirth: utcDate('2024-03-01'),
        acquisitionDate: utcDate('2024-09-01'),
        initialWeightKg: null,
        hasBirthRecord: false,
        birthCount: 0,
        latestKiddingDate: null,
      },
    ],
  ]);

  const feedingRows: FeedingSourceRow[] = [];
  const weightRows: WeightRecordSource[] = [];

  const service: NutritionServiceDeps = {
    async getFeedingOverview(asOf = utcDate('2026-12-18')) {
      return computeFeedingOverview({ asOf, records: feedingRows });
    },
    async recordFeeding(input) {
      let goatTagNumber: string | null = null;
      let goatName: string | null = null;
      if (input.goatId) {
        const g = goatStore.get(input.goatId);
        if (!g) throw notFound('Target goat not found');
        goatTagNumber = g.tagNumber;
        goatName = g.name;
      }
      const row: FeedingSourceRow = {
        id: randomUUID(),
        goatId: input.goatId ?? null,
        goatTagNumber,
        goatName,
        penGroup: input.penGroup ?? null,
        feedingDate: input.feedingDate,
        feedType: input.feedType,
        forageSource: input.forageSource ?? null,
        concentrateType: input.concentrateType ?? null,
        quantity: input.quantity,
        unit: input.unit,
        totalCostEtb: input.estimatedCostEtb ?? null,
        recordedByName: 'Farm User',
        notes: input.notes ?? null,
      };
      feedingRows.push(row);
      return computeFeedingOverview({ records: [row] }).records[0];
    },
    async getWeightOverview(asOf = utcDate('2026-12-18')) {
      return computeWeightOverview({
        asOf,
        goats: Array.from(goatStore.values()),
        weights: weightRows,
      });
    },
    async recordWeight(input) {
      const g = goatStore.get(input.goatId);
      if (!g) throw notFound('Goat not found');
      if (input.measurementSchedule === 'INITIAL' || input.setAsInitialWeight) {
        g.initialWeightKg = input.weightKg;
      }
      const row: WeightRecordSource = {
        id: randomUUID(),
        goatId: g.id,
        measuredAt: input.measuredAt,
        weightKg: input.weightKg,
        bodyConditionScore: input.bodyConditionScore ?? null,
        measurementMethod: input.measurementMethod,
        measurementSchedule: input.measurementSchedule,
        recordedByName: 'Farm User',
        notes: input.notes ?? null,
      };
      weightRows.push(row);
      const overview = computeWeightOverview({
        goats: [g],
        weights: weightRows.filter((w) => w.goatId === g.id),
      });
      return overview.records.find((r) => r.id === row.id)!;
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
  router.use('/nutrition', createNutritionRouter(service, verifier));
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

  try {
    // 1. Veterinarian cannot post feeding ration (lacks feeding:write -> 403), but Attendant can
    const vetFeedBlocked = await fetch(`${baseUrl}/nutrition/feeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        feedingDate: '2026-12-17',
        feedType: 'GREEN_GRASS',
        quantity: 20,
        unit: 'KG',
        penGroup: 'Main Pen A',
      }),
    });
    assert.equal(vetFeedBlocked.status, 403);

    // 2. Feeding validation rejects missing recipient target (neither goatId nor penGroup -> 400)
    const invalidFeed = await fetch(`${baseUrl}/nutrition/feeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        feedingDate: '2026-12-17',
        feedType: 'CLEAN_WATER',
        quantity: 40,
        unit: 'LITERS',
      }),
    });
    assert.equal(invalidFeed.status, 400);

    // 3. Attendant records green grass (group) and clean water (group)
    const grassRes = await fetch(`${baseUrl}/nutrition/feeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        feedingDate: '2026-12-17',
        feedType: 'GREEN_GRASS',
        penGroup: 'Main Pen A',
        quantity: 22,
        unit: 'KG',
        estimatedCostEtb: 110,
        forageSource: 'Fresh Napier grass',
      }),
    });
    assert.equal(grassRes.status, 201);

    const waterRes = await fetch(`${baseUrl}/nutrition/feeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        feedingDate: '2026-12-17',
        feedType: 'CLEAN_WATER',
        penGroup: 'Main Pen A',
        quantity: 50,
        unit: 'LITERS',
      }),
    });
    assert.equal(waterRes.status, 201);

    const feedOverviewRes = await fetch(`${baseUrl}/nutrition/feeding`, {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    assert.equal(feedOverviewRes.status, 200);
    const feedOverview = (await feedOverviewRes.json()) as {
      stats: { totalRecords: number; waterLogsCount: number; totalCostEtb: number };
    };
    assert.equal(feedOverview.stats.totalRecords, 2);
    assert.equal(feedOverview.stats.waterLogsCount, 1);
    assert.equal(feedOverview.stats.totalCostEtb, 110);

    // 4. Record INITIAL weight -> updates goat baseline -> then record WEEKLY gain -> then drop triggering alert
    const wInitRes = await fetch(`${baseUrl}/nutrition/weight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        measuredAt: '2026-12-01',
        weightKg: 30.0,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'INITIAL',
      }),
    });
    assert.equal(wInitRes.status, 201);
    assert.equal(goatStore.get('g-1')!.initialWeightKg, 30.0);

    const wGainRes = await fetch(`${baseUrl}/nutrition/weight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        measuredAt: '2026-12-08',
        weightKg: 31.4,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'WEEKLY',
        bodyConditionScore: 3.5,
      }),
    });
    assert.equal(wGainRes.status, 201);
    const wGainBody = (await wGainRes.json()) as {
      record: { changeKg: number; measurementSchedule: string; isUnexpectedLoss: boolean };
    };
    assert.equal(wGainBody.record.changeKg, 1.4);
    assert.equal(wGainBody.record.measurementSchedule, 'WEEKLY');
    assert.equal(wGainBody.record.isUnexpectedLoss, false);

    const wDropRes = await fetch(`${baseUrl}/nutrition/weight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        measuredAt: '2026-12-15',
        weightKg: 29.0,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'WEEKLY',
      }),
    });
    assert.equal(wDropRes.status, 201);
    const wDropBody = (await wDropRes.json()) as {
      record: { changeKg: number; isUnexpectedLoss: boolean };
    };
    assert.equal(wDropBody.record.changeKg, -2.4);
    assert.equal(wDropBody.record.isUnexpectedLoss, true);

    const weightOverviewRes = await fetch(`${baseUrl}/nutrition/weight`, {
      headers: { Authorization: `Bearer ${attendantToken}` },
    });
    assert.equal(weightOverviewRes.status, 200);
    const weightOverview = (await weightOverviewRes.json()) as {
      stats: { totalWeightRecordsCount: number; unexpectedLossAlertsCount: number };
      unexpectedWeightLossAlerts: Array<{ tagNumber: string; lossKg: number }>;
    };
    assert.equal(weightOverview.stats.totalWeightRecordsCount, 3);
    assert.equal(weightOverview.stats.unexpectedLossAlertsCount, 1);
    assert.equal(weightOverview.unexpectedWeightLossAlerts[0].tagNumber, 'GOAT-0001');
    assert.equal(weightOverview.unexpectedWeightLossAlerts[0].lossKg, 2.4);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
