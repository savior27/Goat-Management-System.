import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import {
  computeReportsOverview,
  type ReportsDataset,
} from '../src/modules/reports/reports.calculator.js';
import { createReportsRouter } from '../src/modules/reports/reports.routes.js';
import { createReportsService } from '../src/modules/reports/reports.service.js';

function d(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

function buildSampleReportsDataset(canViewFinance: boolean): ReportsDataset {
  return {
    asOf: d('2026-12-18'),
    currency: 'ETB',
    farmName: 'Agaro Highland Goat Farm',
    farmLocation: 'Agaro, Jimma Zone, Oromia, Ethiopia',
    goats: [
      {
        id: 'g-buck',
        tagNumber: 'GOAT-0001',
        name: 'Abdi',
        sex: 'MALE',
        breed: 'Boer',
        dateOfBirth: d('2023-03-10'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2024-01-15'),
        acquisitionSource: 'PURCHASED',
        initialWeightKg: 42.5,
        status: 'ACTIVE',
        penName: 'Breeding Pen A',
        soldAt: null,
        deceasedAt: null,
        createdAt: d('2024-01-15'),
        hasBirthRecord: false,
        latestKiddingDate: null,
        birthCount: 0,
      },
      {
        id: 'g-doe-1',
        tagNumber: 'GOAT-0002',
        name: 'Biftu',
        sex: 'FEMALE',
        breed: 'Hararghe',
        dateOfBirth: d('2023-05-01'),
        isBirthDateEstimated: true, // Estimated DOB!
        acquisitionDate: d('2024-02-10'),
        acquisitionSource: 'PURCHASED',
        initialWeightKg: 29.0,
        status: 'LACTATING',
        penName: 'Lactation Pen D',
        soldAt: null,
        deceasedAt: null,
        createdAt: d('2024-02-10'),
        hasBirthRecord: false,
        latestKiddingDate: d('2026-10-15'),
        birthCount: 1,
      },
      {
        id: 'g-doe-2',
        tagNumber: 'GOAT-0003',
        name: 'Korme',
        sex: 'FEMALE',
        breed: 'Woyto-Guji',
        dateOfBirth: null, // Unknown DOB!
        isBirthDateEstimated: false,
        acquisitionDate: d('2026-03-01'),
        acquisitionSource: 'PURCHASED',
        initialWeightKg: 25.0,
        status: 'PREGNANT',
        penName: 'Maternity Pen B',
        soldAt: null,
        deceasedAt: null,
        createdAt: d('2026-03-01'),
        hasBirthRecord: false,
        latestKiddingDate: null,
        birthCount: 0,
      },
      {
        id: 'g-kid-1',
        tagNumber: 'GOAT-0007',
        name: 'Bona',
        sex: 'UNKNOWN', // Unknown sex!
        breed: 'Unknown', // Unknown breed!
        dateOfBirth: d('2026-10-15'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2026-10-15'),
        acquisitionSource: 'BORN_ON_FARM',
        initialWeightKg: 3.1,
        status: 'ACTIVE',
        penName: 'Lactation Pen D',
        soldAt: null,
        deceasedAt: null,
        createdAt: d('2026-10-15'),
        hasBirthRecord: true,
        latestKiddingDate: null,
        birthCount: 0,
      },
      {
        id: 'g-dead',
        tagNumber: 'GOAT-0006',
        name: 'Chaltu',
        sex: 'FEMALE',
        breed: 'Hararghe',
        dateOfBirth: d('2024-04-04'),
        isBirthDateEstimated: false,
        acquisitionDate: d('2024-08-12'),
        acquisitionSource: 'GIFT',
        initialWeightKg: 19.5,
        status: 'DECEASED',
        penName: 'Quarantine Bay',
        soldAt: null,
        deceasedAt: d('2026-05-03'),
        createdAt: d('2024-08-12'),
        hasBirthRecord: false,
        latestKiddingDate: null,
        birthCount: 0,
      },
    ],
    births: [
      {
        id: 'b-1',
        motherId: 'g-doe-1',
        motherTagNumber: 'GOAT-0002',
        motherName: 'Biftu',
        fatherId: 'g-buck',
        fatherTagNumber: 'GOAT-0001',
        fatherName: 'Abdi',
        kiddingDate: d('2026-10-15'),
        birthTime: '06:30',
        birthType: 'TWINS',
        deliveryType: 'NORMAL',
        totalKidsBorn: 2,
        liveKidsCount: 1,
        stillbornCount: 1,
        complications: 'Second twin stillborn',
        attendedByName: 'Dr. Dawit',
        kids: [
          {
            id: 'kid-1',
            kidTagNumber: 'GOAT-0007',
            kidGoatId: 'g-kid-1',
            kidGoatStatus: 'ACTIVE',
            temporaryName: 'Bona',
            sex: 'UNKNOWN',
            birthWeightKg: 3.1,
            birthStatus: 'ALIVE',
            colostrumGiven: true,
          },
          {
            id: 'kid-2',
            kidTagNumber: 'KID-2026-02',
            kidGoatId: null,
            kidGoatStatus: null,
            temporaryName: null,
            sex: 'FEMALE',
            birthWeightKg: 2.1,
            birthStatus: 'STILLBORN',
            colostrumGiven: false,
          },
        ],
      },
    ],
    deaths: [
      {
        id: 'd-1',
        goatId: 'g-dead',
        tagNumber: 'GOAT-0006',
        goatName: 'Chaltu',
        goatSex: 'FEMALE',
        goatBreed: 'Hararghe',
        deathDate: d('2026-05-03'),
        causeCategory: 'PARASITE',
        causeDetail: 'Severe haemonchosis',
        necropsyPerformed: true,
        necropsyFindings: 'Abomasal worm burden',
        disposalMethod: 'Deep burial',
        estimatedLossEtb: 6500,
        recordedByName: 'Dr. Dawit',
      },
    ],
    pregnancies: [
      {
        id: 'p-1',
        goatId: 'g-doe-1',
        tagNumber: 'GOAT-0002',
        goatName: 'Biftu',
        checkDate: d('2026-07-01'),
        status: 'COMPLETED',
        confirmationMethod: 'ULTRASOUND',
        expectedKiddingDate: d('2026-10-15'),
        estimatedFetusCount: 2,
        complicationsObserved: false,
        complicationNotes: null,
        checkedByName: 'Dr. Dawit',
        notes: null,
      },
      {
        id: 'p-2',
        goatId: 'g-doe-2',
        tagNumber: 'GOAT-0003',
        goatName: 'Korme',
        checkDate: d('2026-11-10'),
        status: 'SUSPECTED',
        confirmationMethod: 'OBSERVATION',
        expectedKiddingDate: d('2027-02-20'),
        estimatedFetusCount: 1,
        complicationsObserved: false,
        complicationNotes: null,
        checkedByName: 'Worker',
        notes: 'Suspected heat stop',
      },
      {
        id: 'p-3',
        goatId: 'g-doe-2',
        tagNumber: 'GOAT-0003',
        goatName: 'Korme',
        checkDate: d('2026-05-15'),
        status: 'MISCARRIED',
        confirmationMethod: 'PALPATION',
        expectedKiddingDate: null,
        estimatedFetusCount: 1,
        complicationsObserved: true,
        complicationNotes: 'Mid-gestation abortion',
        checkedByName: 'Dr. Dawit',
        notes: null,
      },
    ],
    vaccinations: [
      {
        id: 'v-1',
        goatId: 'g-buck',
        tagNumber: 'GOAT-0001',
        goatName: 'Abdi',
        vaccineName: 'NVI PPR',
        diseaseTarget: 'PPR',
        protocolId: 'proto-vax-1',
        dosage: '1 mL SC',
        batchNumber: 'PPR-09',
        administeredDate: d('2026-06-15'),
        nextDueDate: d('2026-12-10'), // Overdue as of 2026-12-18!
        costEtb: 120,
        administeredByName: 'Dr. Dawit',
      },
      {
        id: 'v-2',
        goatId: 'g-doe-1',
        tagNumber: 'GOAT-0002',
        goatName: 'Biftu',
        vaccineName: 'Pasteurella',
        diseaseTarget: 'Pasteurellosis',
        protocolId: null,
        dosage: null,
        batchNumber: null,
        administeredDate: d('2026-08-01'),
        nextDueDate: null,
        costEtb: null,
        administeredByName: 'Dr. Dawit',
      },
    ],
    healthRecords: [
      {
        id: 'h-1',
        goatId: 'g-doe-2',
        tagNumber: 'GOAT-0003',
        goatName: 'Korme',
        recordedAt: d('2026-11-20'),
        examinationType: 'INITIAL',
        symptomSummary: 'Coughing & fever',
        diagnosis: 'CCPP',
        severity: 'HIGH',
        temperatureC: 41.0,
        quarantineRequired: true,
        status: 'UNDER_TREATMENT',
        treatmentOutcome: null,
        isVetExam: true,
        examinerName: 'Dr. Dawit',
      },
      {
        id: 'h-2',
        goatId: 'g-buck',
        tagNumber: 'GOAT-0001',
        goatName: 'Abdi',
        recordedAt: d('2026-12-01'),
        examinationType: 'INITIAL',
        symptomSummary: 'Mild hoof soreness',
        diagnosis: null,
        severity: 'LOW',
        temperatureC: null,
        quarantineRequired: false,
        status: 'OPEN',
        treatmentOutcome: null,
        isVetExam: false,
        examinerName: 'Worker',
      },
    ],
    weightRecords: [
      {
        id: 'w-1',
        goatId: 'g-buck',
        measuredAt: d('2026-06-01'),
        weightKg: 48.0,
        bodyConditionScore: 3.5,
        measurementMethod: 'DIGITAL_SCALE',
        measurementSchedule: 'MONTHLY',
        recordedByName: 'Worker',
        notes: null,
      },
      {
        id: 'w-2',
        goatId: 'g-buck',
        measuredAt: d('2026-12-01'),
        weightKg: 51.0,
        bodyConditionScore: 3.5,
        measurementMethod: 'ESTIMATED', // Visual estimate!
        measurementSchedule: 'MONTHLY',
        recordedByName: 'Worker',
        notes: null,
      },
    ],
    feedingRecords: [
      {
        id: 'f-1',
        goatId: 'g-buck',
        goatTagNumber: 'GOAT-0001',
        goatName: 'Abdi',
        penGroup: null,
        feedingDate: d('2026-12-10'),
        feedType: 'CONCENTRATES',
        forageSource: null,
        concentrateType: 'Noug cake',
        quantity: 2,
        unit: 'KG',
        totalCostEtb: 100,
        recordedByName: 'Worker',
      },
      {
        id: 'f-2',
        goatId: null,
        goatTagNumber: null,
        goatName: null,
        penGroup: 'Lactation Pen D',
        feedingDate: d('2026-12-12'),
        feedType: 'CLEAN_WATER',
        forageSource: 'Borehole water',
        concentrateType: null,
        quantity: 40,
        unit: 'LITERS',
        totalCostEtb: null, // Unpriced
        recordedByName: 'Worker',
      },
    ],
    financialTransactions: canViewFinance
      ? [
          {
            id: 'tx-feed-linked',
            transactionDate: d('2026-12-10'),
            type: 'EXPENSE',
            category: 'FEED',
            classification: 'CASH_EXPENSE',
            amountEtb: 100,
            currency: 'ETB',
            paymentMethod: 'CASH',
            referenceNumber: null,
            counterparty: 'Feed Co',
            goatId: 'g-buck',
            goatTagNumber: 'GOAT-0001',
            goatName: 'Abdi',
            treatmentId: null,
            vaccinationId: null,
            dewormingId: null,
            feedingRecordId: 'f-1', // Linked to f-1 -> MUST NOT double count in feedingExpenses!
            recordedByName: 'Worker',
            description: 'Abdi concentrate',
            notes: null,
            receiptUrl: null,
            receiptFileName: null,
            receiptMimeType: null,
          },
          {
            id: 'tx-feed-standalone',
            transactionDate: d('2026-12-15'),
            type: 'EXPENSE',
            category: 'FEED',
            classification: 'CASH_EXPENSE',
            amountEtb: 450,
            currency: 'ETB',
            paymentMethod: 'CASH',
            referenceNumber: null,
            counterparty: 'Hay Co',
            goatId: null,
            goatTagNumber: null,
            goatName: null,
            treatmentId: null,
            vaccinationId: null,
            dewormingId: null,
            feedingRecordId: null,
            recordedByName: 'Manager',
            description: 'Bulk hay purchase',
            notes: null,
            receiptUrl: null,
            receiptFileName: null,
            receiptMimeType: null,
          },
          {
            id: 'tx-sale',
            transactionDate: d('2026-11-20'),
            type: 'INCOME',
            category: 'KID_SALE',
            classification: 'OPERATING_INCOME',
            amountEtb: 4800,
            currency: 'ETB',
            paymentMethod: 'MOBILE_MONEY',
            referenceNumber: 'TEL-1',
            counterparty: 'Buyer',
            goatId: null,
            goatTagNumber: null,
            goatName: null,
            treatmentId: null,
            vaccinationId: null,
            dewormingId: null,
            feedingRecordId: null,
            recordedByName: 'Manager',
            description: 'Kid sale',
            notes: null,
            receiptUrl: null,
            receiptFileName: null,
            receiptMimeType: null,
          },
          {
            id: 'tx-construction',
            transactionDate: d('2025-12-01'),
            type: 'EXPENSE',
            category: 'CONSTRUCTION',
            classification: 'INVESTMENT',
            amountEtb: 5000,
            currency: 'ETB',
            paymentMethod: 'BANK_TRANSFER',
            referenceNumber: 'CBE-1',
            counterparty: 'Hardware',
            goatId: null,
            goatTagNumber: null,
            goatName: null,
            treatmentId: null,
            vaccinationId: null,
            dewormingId: null,
            feedingRecordId: null,
            recordedByName: 'Manager',
            description: 'Shed construction',
            notes: null,
            receiptUrl: null,
            receiptFileName: null,
            receiptMimeType: null,
          },
        ]
      : [
          {
            id: 'tx-feed-standalone',
            transactionDate: d('2026-12-15'),
            type: 'EXPENSE',
            category: 'FEED',
            classification: 'CASH_EXPENSE',
            amountEtb: 450,
            currency: 'ETB',
            paymentMethod: 'CASH',
            referenceNumber: null,
            counterparty: 'Hay Co',
            goatId: null,
            goatTagNumber: null,
            goatName: null,
            treatmentId: null,
            vaccinationId: null,
            dewormingId: null,
            feedingRecordId: null,
            recordedByName: 'Manager',
            description: 'Bulk hay purchase',
            notes: null,
            receiptUrl: null,
            receiptFileName: null,
            receiptMimeType: null,
          },
        ],
  };
}

test('computeReportsOverview generates all 15 reports and distinguishes confirmed vs estimated vs unknown', () => {
  const dataset = buildSampleReportsDataset(true);
  const res = computeReportsOverview(dataset, {}, true);

  // 1. Total herd population
  assert.equal(res.reports.totalHerdPopulation.activeOnFarmTotal, 4);
  assert.equal(res.reports.totalHerdPopulation.offFarmTotal, 1);
  assert.equal(res.reports.totalHerdPopulation.certainty.confirmedDob, 2); // Abdi, Bona
  assert.equal(res.reports.totalHerdPopulation.certainty.estimatedDob, 1); // Biftu
  assert.equal(res.reports.totalHerdPopulation.certainty.unknownDob, 1); // Korme
  assert.equal(res.reports.totalHerdPopulation.certainty.unknownBreed, 1);

  // 2. Sex breakdown
  assert.equal(res.reports.populationBySex.confirmedSexTotal, 3);
  assert.equal(res.reports.populationBySex.unknownSexTotal, 1);

  // 3. Age breakdown with confirmed vs estimated vs unknown DOB
  const unknownAgeRow = res.reports.populationByAge.rows.find((r) =>
    r.bracket.startsWith('Unknown Age')
  )!;
  assert.equal(unknownAgeRow.activeCount, 1);
  assert.equal(unknownAgeRow.unknownDobCount, 1);

  // 4. Birth history & 5. Death history
  assert.equal(res.reports.birthHistory.totalKiddings, 1);
  assert.equal(res.reports.birthHistory.confirmedBirthTimeCount, 1);
  assert.equal(res.reports.deathHistory.totalDeaths, 1);
  assert.equal(res.reports.deathHistory.necropsyConfirmedCount, 1);

  // 6. Pregnancy history & 7. Pregnancy losses
  assert.equal(res.reports.pregnancyHistory.confirmedCount, 2); // COMPLETED/ULTRASOUND + MISCARRIED/PALPATION
  assert.equal(res.reports.pregnancyHistory.suspectedOrEstimatedCount, 1); // SUSPECTED/OBSERVATION
  assert.equal(res.reports.pregnancyLosses.totalLossEvents, 2); // 1 miscarriage + 1 stillbirth
  assert.equal(res.reports.pregnancyLosses.miscarriagesCount, 1);
  assert.equal(res.reports.pregnancyLosses.stillbirthsCount, 1);

  // 8. Mother reproductive performance & 9. Kid survival rate
  assert.equal(res.reports.motherReproductivePerformance.mothersEvaluatedCount, 2);
  assert.equal(res.reports.kidSurvivalRate.totalKidsBorn, 2);
  assert.equal(res.reports.kidSurvivalRate.currentlySurvivingCount, 1);
  assert.equal(res.reports.kidSurvivalRate.birthSurvivalRatePct, 50);

  // 10. Vaccination history & 11. Disease history
  assert.equal(res.reports.vaccinationHistory.totalDoses, 2);
  assert.equal(res.reports.vaccinationHistory.overdueBoostersCount, 1);
  assert.equal(res.reports.diseaseHistory.totalCases, 2);
  assert.equal(res.reports.diseaseHistory.vetConfirmedDiagnosisCount, 1);
  assert.equal(res.reports.diseaseHistory.presumptiveOrUndiagnosedCount, 1);

  // 12. Weight development (separates Scale/Tape vs Estimated)
  assert.equal(res.reports.weightDevelopment.totalMeasurements, 2);
  assert.equal(res.reports.weightDevelopment.measuredScaleOrTapeCount, 1);
  assert.equal(res.reports.weightDevelopment.estimatedMethodCount, 1);

  // 13. Feeding expenses (100 ETB from f-1 + 450 ETB standalone = 550 ETB, NO double counting!)
  assert.equal(res.reports.feedingExpenses.totalFeedingLogCostEtb, 100);
  assert.equal(res.reports.feedingExpenses.standaloneFeedTransactionsEtb, 450);
  assert.equal(res.reports.feedingExpenses.combinedActualFeedExpenseEtb, 550);
  assert.equal(res.reports.feedingExpenses.unpricedLogsCount, 1);

  // 14. Monthly expenses & 15. Annual financial performance
  assert.ok(res.reports.monthlyExpenses);
  assert.equal(res.reports.monthlyExpenses.totalCashExpensesEtb, 550);
  assert.equal(res.reports.monthlyExpenses.totalInvestmentsEtb, 5000);
  assert.ok(res.reports.annualFinancialPerformance);
  assert.equal(res.reports.annualFinancialPerformance.totalIncomeEtb, 4800);
  assert.equal(res.reports.annualFinancialPerformance.operatingProfitLossEtb, 4250);
  assert.equal(res.reports.annualFinancialPerformance.years.length, 2); // 2025 & 2026

  // Date & Goat filter test: scope to Abdi (g-buck) in December 2026
  const filtered = computeReportsOverview(
    dataset,
    {
      startDate: d('2026-12-01'),
      endDate: d('2026-12-31'),
      goatId: 'g-buck',
    },
    true
  );
  assert.equal(filtered.reports.totalHerdPopulation.activeOnFarmTotal, 1);
  assert.equal(filtered.reports.diseaseHistory.totalCases, 1);
  assert.equal(filtered.reports.vaccinationHistory.totalDoses, 0); // Abdi vax was June 2026
  assert.equal(filtered.reports.feedingExpenses.combinedActualFeedExpenseEtb, 100);
});

test('reports routes enforce RBAC and generate valid PDF and multi-sheet Excel (.xlsx) exports', async () => {
  const service = createReportsService(async (canViewFinance, asOf) => ({
    ...buildSampleReportsDataset(canViewFinance),
    asOf,
  }));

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
  router.use('/reports', createReportsRouter(service, verifier));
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

  const mgrToken = makeToken(UserRole.MANAGER);
  const vetToken = makeToken(UserRole.VETERINARIAN);
  const attendantToken = makeToken(UserRole.ATTENDANT);

  try {
    // 1. Attendant blocked from reports (403)
    assert.equal(
      (
        await fetch(`${baseUrl}/reports`, {
          headers: { Authorization: `Bearer ${attendantToken}` },
        })
      ).status,
      403
    );

    // 2. Veterinarian gets reports 1-13 (200) with finance reports null & blocked from financial export (403)
    const vetRes = await fetch(`${baseUrl}/reports`, {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    assert.equal(vetRes.status, 200);
    const vetBody = (await vetRes.json()) as {
      permissions: { canViewFinance: boolean };
      reports: {
        monthlyExpenses: unknown;
        annualFinancialPerformance: unknown;
      };
    };
    assert.equal(vetBody.permissions.canViewFinance, false);
    assert.equal(vetBody.reports.monthlyExpenses, null);
    assert.equal(vetBody.reports.annualFinancialPerformance, null);

    assert.equal(
      (
        await fetch(
          `${baseUrl}/reports/export?format=pdf&reportKey=annualFinancialPerformance`,
          { headers: { Authorization: `Bearer ${vetToken}` } }
        )
      ).status,
      403
    );

    // 3. Manager gets all 15 reports
    const mgrRes = await fetch(
      `${baseUrl}/reports?startDate=2026-01-01&endDate=2026-12-31`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    assert.equal(mgrRes.status, 200);
    const mgrBody = (await mgrRes.json()) as {
      permissions: { canViewFinance: boolean };
      reports: {
        monthlyExpenses: { totalCashExpensesEtb: number };
        annualFinancialPerformance: { totalIncomeEtb: number };
      };
    };
    assert.equal(mgrBody.permissions.canViewFinance, true);
    assert.equal(mgrBody.reports.monthlyExpenses.totalCashExpensesEtb, 550);
    assert.equal(mgrBody.reports.annualFinancialPerformance.totalIncomeEtb, 4800);

    // 4. Genuine PDF export
    const pdfRes = await fetch(
      `${baseUrl}/reports/export?format=pdf&reportKey=all`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    const pdfText = pdfBuf.toString('latin1');
    assert.ok(pdfText.startsWith('%PDF-1.4'));
    assert.ok(pdfText.includes('1. Total Herd Population'));
    assert.ok(pdfText.includes('15. Annual Financial Performance'));
    assert.ok(pdfText.trimEnd().endsWith('%%EOF'));

    // 5. Genuine OOXML Excel (.xlsx) export
    const xlsxRes = await fetch(
      `${baseUrl}/reports/export?format=xlsx&reportKey=all`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    assert.equal(xlsxRes.status, 200);
    assert.equal(
      xlsxRes.headers.get('content-type'),
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    const xlsxBuf = Buffer.from(await xlsxRes.arrayBuffer());
    assert.equal(xlsxBuf[0], 0x50); // 'P'
    assert.equal(xlsxBuf[1], 0x4b); // 'K'
    assert.equal(xlsxBuf[2], 0x03);
    assert.equal(xlsxBuf[3], 0x04);
    assert.ok(xlsxBuf.includes(Buffer.from('[Content_Types].xml', 'utf8')));
    assert.ok(xlsxBuf.includes(Buffer.from('xl/workbook.xml', 'utf8')));
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
