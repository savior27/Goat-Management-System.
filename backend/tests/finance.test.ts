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
  computeFinanceOverview,
  deriveTransactionClassification,
  type FinanceTransactionSource,
  type LivestockValuationSource,
} from '../src/modules/finance/finance.calculator.js';
import { createFinanceRouter } from '../src/modules/finance/finance.routes.js';
import type { FinanceServiceDeps } from '../src/modules/finance/finance.service.js';
import { conflict, notFound } from '../src/utils/appError.js';
import { deleteStoredGoatPhoto, saveReceiptDataUrl } from '../src/utils/uploads.js';

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

// Valid minimal 1x1 PNG & minimal PDF payloads for receipt magic-byte tests
const TINY_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const TINY_PDF_DATA_URL = `data:application/pdf;base64,${Buffer.from(
  '%PDF-1.4\n1 0 obj <<>> endobj\ntrailer <<>>\n%%EOF\n',
  'utf8'
).toString('base64')}`;

test('computeFinanceOverview separates cash expenses, investments, and non-cash livestock valuation without double counting', () => {
  assert.equal(
    deriveTransactionClassification('INCOME', 'KID_SALE'),
    'OPERATING_INCOME'
  );
  assert.equal(
    deriveTransactionClassification('EXPENSE', 'CONSTRUCTION'),
    'INVESTMENT'
  );
  assert.equal(
    deriveTransactionClassification('EXPENSE', 'MEDICINE'),
    'CASH_EXPENSE'
  );

  const transactions: FinanceTransactionSource[] = [
    // Income: Goat sale (14,000) + Kid sale (4,500) + Other farm income (500) = 19,000 ETB
    {
      id: 'tx-1',
      transactionDate: utcDate('2026-11-10'),
      type: 'INCOME',
      category: 'GOAT_SALE',
      classification: 'OPERATING_INCOME',
      amountEtb: 14000,
      currency: 'ETB',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: 'CBE-101',
      counterparty: 'Agaro Co-op',
      goatId: 'g-sold',
      goatTagNumber: 'GOAT-0005',
      goatName: 'Daba',
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Adult goat sale',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-2',
      transactionDate: utcDate('2026-12-05'),
      type: 'INCOME',
      category: 'KID_SALE',
      classification: 'OPERATING_INCOME',
      amountEtb: 4500,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Local buyer',
      goatId: 'g-kid-sold',
      goatTagNumber: 'GOAT-0012',
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Weaned kid sale',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-3',
      transactionDate: utcDate('2026-12-08'),
      type: 'INCOME',
      category: 'OTHER',
      classification: 'OPERATING_INCOME',
      amountEtb: 500,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Coffee farm',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Composted manure sale',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    // Operating Cash Expenses: Feed (1200) + Medicine (400) + Vaccination (150) + Vet (350) + Labor (3000) + Transport (400) + Other (200) = 5,700 ETB
    {
      id: 'tx-4',
      transactionDate: utcDate('2026-12-01'),
      type: 'EXPENSE',
      category: 'FEED',
      classification: 'CASH_EXPENSE',
      amountEtb: 1200,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Feed store',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: 'feed-1',
      recordedByName: 'Worker',
      description: 'Hay and concentrates',
      notes: null,
      receiptUrl: '/uploads/receipts/2026-12/sample.png',
      receiptFileName: 'feed.png',
      receiptMimeType: 'image/png',
    },
    // Duplicate feedingRecordId MUST NOT be counted twice!
    {
      id: 'tx-4-dup',
      transactionDate: utcDate('2026-12-01'),
      type: 'EXPENSE',
      category: 'FEED',
      classification: 'CASH_EXPENSE',
      amountEtb: 1200,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Feed store',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: 'feed-1',
      recordedByName: 'Worker',
      description: 'Duplicate feed record entry',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-5',
      transactionDate: utcDate('2026-12-02'),
      type: 'EXPENSE',
      category: 'MEDICINE',
      amountEtb: 400,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Vet pharmacy',
      goatId: 'g-active-1',
      goatTagNumber: 'GOAT-0001',
      goatName: 'Abdi',
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Antibiotic stock',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-6',
      transactionDate: utcDate('2026-12-03'),
      type: 'EXPENSE',
      category: 'VACCINE',
      amountEtb: 150,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'NVI',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: 'vax-1',
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Vet',
      description: 'PPR vaccine',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-7',
      transactionDate: utcDate('2026-12-04'),
      type: 'EXPENSE',
      category: 'VETERINARY',
      amountEtb: 350,
      currency: 'ETB',
      paymentMethod: 'MOBILE_MONEY',
      referenceNumber: null,
      counterparty: 'Dr. Dawit',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: 'tr-1',
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Vet',
      description: 'Veterinary clinical call',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-8',
      transactionDate: utcDate('2026-12-06'),
      type: 'EXPENSE',
      category: 'LABOR',
      amountEtb: 3000,
      currency: 'ETB',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: null,
      counterparty: 'Staff',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Monthly labor wages',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-9',
      transactionDate: utcDate('2026-12-07'),
      type: 'EXPENSE',
      category: 'TRANSPORT',
      amountEtb: 400,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Bajaj',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Transporting feed',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-10',
      transactionDate: utcDate('2026-12-09'),
      type: 'EXPENSE',
      category: 'OTHER',
      amountEtb: 200,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: null,
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Stationery & ear tags',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    // Capital Investments: Goat Purchase (7000) + Construction (6000) = 13,000 ETB
    {
      id: 'tx-11',
      transactionDate: utcDate('2025-11-20'),
      type: 'EXPENSE',
      category: 'GOAT_PURCHASE',
      classification: 'INVESTMENT',
      amountEtb: 7000,
      currency: 'ETB',
      paymentMethod: 'CASH',
      referenceNumber: null,
      counterparty: 'Agaro Market',
      goatId: 'g-active-1',
      goatTagNumber: 'GOAT-0001',
      goatName: 'Abdi',
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Breeding buck purchase',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
    {
      id: 'tx-12',
      transactionDate: utcDate('2026-12-10'),
      type: 'EXPENSE',
      category: 'CONSTRUCTION',
      classification: 'INVESTMENT',
      amountEtb: 6000,
      currency: 'ETB',
      paymentMethod: 'BANK_TRANSFER',
      referenceNumber: 'CBE-992',
      counterparty: 'Hardware store',
      goatId: null,
      goatTagNumber: null,
      goatName: null,
      treatmentId: null,
      vaccinationId: null,
      dewormingId: null,
      feedingRecordId: null,
      recordedByName: 'Manager',
      description: 'Goat pen roof construction',
      notes: null,
      receiptUrl: null,
      receiptFileName: null,
      receiptMimeType: null,
    },
  ];

  // Living herd includes an animal with acquisitionPriceEtb WITHOUT a transaction & custom appraisal
  const livestock: LivestockValuationSource[] = [
    {
      id: 'g-active-1',
      tagNumber: 'GOAT-0001',
      name: 'Abdi',
      sex: 'MALE',
      breed: 'Boer',
      status: 'ACTIVE',
      dateOfBirth: utcDate('2023-01-01'),
      acquisitionPriceEtb: 7000,
      estimatedValueEtb: 12000, // custom appraisal
      currentWeightKg: 52,
    },
    {
      id: 'g-active-2',
      tagNumber: 'GOAT-0002',
      name: 'Biftu',
      sex: 'FEMALE',
      breed: 'Hararghe',
      status: 'PREGNANT',
      dateOfBirth: utcDate('2023-05-01'),
      acquisitionPriceEtb: 6500, // Not recorded as transaction here -> MUST NOT affect P&L or investments!
      estimatedValueEtb: null,
      currentWeightKg: 35, // 35 * 220 ETB/kg = 7,700 ETB
    },
    {
      id: 'g-sold',
      tagNumber: 'GOAT-0005',
      name: 'Daba',
      sex: 'CASTRATED',
      breed: 'Highland',
      status: 'SOLD', // Off-farm -> excluded from active livestock valuation
      dateOfBirth: utcDate('2024-01-01'),
      acquisitionPriceEtb: 4000,
      estimatedValueEtb: 15000,
      currentWeightKg: 42,
    },
  ];

  const overview = computeFinanceOverview({
    asOf: utcDate('2026-12-18'),
    transactions,
    livestock,
    filters: { liveWeightRateEtbPerKg: 220 },
  });

  // Deduplication: 13 rows passed in, 1 duplicate feedingRecordId removed -> 12 unique
  assert.equal(overview.summary.deduplicatedSourceCount, 12);
  assert.equal(overview.summary.totalIncomeEtb, 19000);
  assert.equal(overview.summary.cashExpensesEtb, 5700);
  assert.equal(overview.summary.investmentsEtb, 13000);
  assert.equal(overview.summary.totalOutflowsEtb, 18700);
  // Operating Profit = 19,000 - 5,700 = +13,300 (investments separated!)
  assert.equal(overview.summary.operatingProfitLossEtb, 13300);
  assert.equal(overview.summary.operatingStatus, 'PROFIT');
  // Net Cash Flow after investments = 19,000 - 5,700 - 13,000 = +300
  assert.equal(overview.summary.netCashFlowAfterInvestmentsEtb, 300);
  assert.equal(overview.summary.receiptsAttachedCount, 1);

  // Livestock valuation is strictly non-cash & excludes SOLD goat: 12,000 + (35 * 220) = 19,700 ETB
  assert.equal(overview.livestockValuation.activeHerdCount, 2);
  assert.equal(overview.livestockValuation.totalEstimatedValueEtb, 19700);
  // Recorded Goat Purchase Investment uses ONLY actual transactions (7,000, NOT +6,500)
  assert.equal(
    overview.livestockValuation.recordedGoatPurchaseInvestmentEtb,
    7000
  );

  // Annual & Monthly reports
  assert.equal(overview.annualReports.length, 2); // 2025 & 2026
  assert.equal(overview.annualReports[0].period, '2025');
  assert.equal(overview.annualReports[0].investmentsEtb, 7000);
  assert.equal(overview.annualReports[1].period, '2026');
  assert.equal(overview.annualReports[1].incomeEtb, 19000);
  assert.equal(overview.annualReports[1].cashExpensesEtb, 5700);
  assert.equal(overview.annualReports[1].investmentsEtb, 6000);

  // Monthly reports: 2025-11, 2026-11, 2026-12
  assert.equal(overview.monthlyReports.length, 3);
  const dec2026 = overview.monthlyReports.find((m) => m.period === '2026-12')!;
  assert.equal(dec2026.incomeEtb, 5000);
  assert.equal(dec2026.cashExpensesEtb, 5700);
  assert.equal(dec2026.investmentsEtb, 6000);
  assert.equal(dec2026.operatingProfitLossEtb, -700);
});

test('finance routes enforce RBAC, category validation, receipt upload, idempotency & no double counting', async () => {
  const txRows: FinanceTransactionSource[] = [];
  const usedKeys = new Map<string, string>();
  const uploadedKeysToCleanup: string[] = [];
  const goats: LivestockValuationSource[] = [
    {
      id: 'g-1',
      tagNumber: 'GOAT-0001',
      name: 'Abdi',
      sex: 'MALE',
      breed: 'Boer',
      status: 'ACTIVE',
      dateOfBirth: utcDate('2024-01-01'),
      acquisitionPriceEtb: null,
      estimatedValueEtb: null,
      currentWeightKg: 45,
    },
  ];

  const service: FinanceServiceDeps = {
    async getOverview(query = {}, asOf = utcDate('2026-12-18')) {
      return computeFinanceOverview({
        asOf,
        transactions: txRows,
        livestock: goats,
        filters: query,
      });
    },
    async createTransaction(input) {
      if (input.idempotencyKey && usedKeys.has(input.idempotencyKey)) {
        const existingId = usedKeys.get(input.idempotencyKey)!;
        const existingDto = computeFinanceOverview({
          transactions: txRows.filter((t) => t.id === existingId),
          livestock: [],
        }).transactions[0];
        return { transaction: existingDto, deduplicated: true };
      }

      if (input.goatId && input.category === 'GOAT_PURCHASE') {
        const dup = txRows.find(
          (t) => t.goatId === input.goatId && t.category === 'GOAT_PURCHASE'
        );
        if (dup) throw conflict('Duplicate goat purchase transaction');
      }

      let receiptInfo: {
        receiptUrl: string;
        storageKey: string;
        fileName: string;
        mimeType: string;
      } | null = null;
      if (input.receiptDataUrl) {
        receiptInfo = await saveReceiptDataUrl(
          input.receiptDataUrl,
          input.receiptFileName
        );
        uploadedKeysToCleanup.push(receiptInfo.storageKey);
      }

      const goat = input.goatId
        ? goats.find((g) => g.id === input.goatId) ?? null
        : null;
      if (input.goatId && !goat) throw notFound('Goat not found');

      const row: FinanceTransactionSource = {
        id: randomUUID(),
        transactionDate: input.transactionDate,
        type: input.type,
        category: input.category,
        classification: deriveTransactionClassification(
          input.type,
          input.category,
          input.classification
        ),
        amountEtb: input.amountEtb,
        currency: 'ETB',
        paymentMethod: input.paymentMethod,
        referenceNumber: input.referenceNumber,
        counterparty: input.counterparty,
        goatId: goat?.id ?? null,
        goatTagNumber: goat?.tagNumber ?? null,
        goatName: goat?.name ?? null,
        treatmentId: input.treatmentId,
        vaccinationId: input.vaccinationId,
        dewormingId: input.dewormingId,
        feedingRecordId: input.feedingRecordId,
        recordedByName: 'Manager',
        description: input.description,
        notes: input.notes,
        receiptUrl: receiptInfo?.receiptUrl ?? null,
        receiptFileName: receiptInfo?.fileName ?? null,
        receiptMimeType: receiptInfo?.mimeType ?? null,
      };
      txRows.push(row);
      if (input.idempotencyKey) usedKeys.set(input.idempotencyKey, row.id);

      const dto = computeFinanceOverview({
        transactions: [row],
        livestock: [],
      }).transactions[0];
      return { transaction: dto, deduplicated: false };
    },
    async attachReceipt(transactionId, input) {
      const target = txRows.find((t) => t.id === transactionId);
      if (!target) throw notFound('Transaction not found');
      const saved = await saveReceiptDataUrl(
        input.receiptDataUrl,
        input.receiptFileName
      );
      uploadedKeysToCleanup.push(saved.storageKey);
      target.receiptUrl = saved.receiptUrl;
      target.receiptFileName = saved.fileName;
      target.receiptMimeType = saved.mimeType;

      return computeFinanceOverview({
        transactions: [target],
        livestock: [],
      }).transactions[0];
    },
    async updateGoatValuation(goatId, input) {
      const goat = goats.find((g) => g.id === goatId);
      if (!goat) throw notFound('Goat not found');
      goat.estimatedValueEtb = input.estimatedValueEtb;
      return {
        goatId: goat.id,
        tagNumber: goat.tagNumber,
        estimatedValueEtb: goat.estimatedValueEtb,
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
  router.use('/finance', createFinanceRouter(service, verifier));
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
    // 1. RBAC blocks Veterinarian & Farm Attendant from financial routes (403)
    for (const restricted of [vetToken, attendantToken]) {
      assert.equal(
        (
          await fetch(`${baseUrl}/finance`, {
            headers: { Authorization: `Bearer ${restricted}` },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/finance/transactions`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${restricted}`,
            },
            body: JSON.stringify({
              transactionDate: '2026-12-18',
              type: 'EXPENSE',
              category: 'FEED',
              amountEtb: 100,
              description: 'Blocked feed entry',
            }),
          })
        ).status,
        403
      );
    }

    // 2. Reject invalid category/type pairing (INCOME + FEED -> 400)
    const badCategoryRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-18',
        type: 'INCOME',
        category: 'FEED',
        amountEtb: 500,
        description: 'Invalid pairing',
      }),
    });
    assert.equal(badCategoryRes.status, 400);

    // 3. Reject spoofed receipt magic bytes
    const badReceiptRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-18',
        type: 'EXPENSE',
        category: 'MEDICINE',
        amountEtb: 320,
        description: 'Antibiotics',
        receiptDataUrl: `data:image/png;base64,${Buffer.from('not-actually-a-png-file').toString('base64')}`,
        receiptFileName: 'fake.png',
      }),
    });
    assert.equal(badReceiptRes.status, 400);

    // 4. Manager records goat purchase investment WITH PNG receipt & idempotencyKey
    const idemKey = `test-idem-${randomUUID()}`;
    const purchaseRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-10',
        type: 'EXPENSE',
        category: 'GOAT_PURCHASE',
        amountEtb: 8500,
        goatId: 'g-1',
        counterparty: 'Agaro Market',
        description: 'Breeding buck acquisition',
        idempotencyKey: idemKey,
        receiptDataUrl: TINY_PNG_DATA_URL,
        receiptFileName: 'market-receipt.png',
      }),
    });
    assert.equal(purchaseRes.status, 201);
    const purchaseBody = (await purchaseRes.json()) as {
      transaction: { id: string; classification: string; receiptUrl: string };
      deduplicated: boolean;
    };
    assert.equal(purchaseBody.deduplicated, false);
    assert.equal(purchaseBody.transaction.classification, 'INVESTMENT');
    assert.ok(purchaseBody.transaction.receiptUrl.startsWith('/uploads/receipts/'));

    // Replaying exact idempotencyKey deduplicates (200, deduplicated: true)
    const replayRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-10',
        type: 'EXPENSE',
        category: 'GOAT_PURCHASE',
        amountEtb: 8500,
        goatId: 'g-1',
        description: 'Breeding buck acquisition',
        idempotencyKey: idemKey,
      }),
    });
    assert.equal(replayRes.status, 200);
    const replayBody = (await replayRes.json()) as { deduplicated: boolean };
    assert.equal(replayBody.deduplicated, true);

    // Different idempotencyKey on SAME goat GOAT_PURCHASE returns 409 Conflict
    const dupGoatPurchaseRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-10',
        type: 'EXPENSE',
        category: 'GOAT_PURCHASE',
        amountEtb: 8500,
        goatId: 'g-1',
        description: 'Duplicate purchase entry',
      }),
    });
    assert.equal(dupGoatPurchaseRes.status, 409);

    // 5. Manager records kid sale income, then attaches PDF receipt afterwards
    const kidSaleRes = await fetch(`${baseUrl}/finance/transactions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        transactionDate: '2026-12-15',
        type: 'INCOME',
        category: 'KID_SALE',
        amountEtb: 4900,
        paymentMethod: 'MOBILE_MONEY',
        counterparty: 'Bonga Farmer',
        description: 'Sale of weaned kid',
      }),
    });
    assert.equal(kidSaleRes.status, 201);
    const kidTxId = ((await kidSaleRes.json()) as {
      transaction: { id: string };
    }).transaction.id;

    const attachPdfRes = await fetch(
      `${baseUrl}/finance/transactions/${kidTxId}/receipt`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({
          receiptDataUrl: TINY_PDF_DATA_URL,
          receiptFileName: 'telebirr-slip.pdf',
        }),
      }
    );
    assert.equal(attachPdfRes.status, 200);
    const attachBody = (await attachPdfRes.json()) as {
      transaction: { receiptMimeType: string; receiptUrl: string };
    };
    assert.equal(attachBody.transaction.receiptMimeType, 'application/pdf');
    assert.ok(attachBody.transaction.receiptUrl.endsWith('.pdf'));

    // 6. Search & valuation check
    const searchRes = await fetch(
      `${baseUrl}/finance?search=Bonga&hasReceipt=YES&liveWeightRateEtbPerKg=250`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as {
      transactions: Array<{ id: string }>;
      livestockValuation: { totalEstimatedValueEtb: number };
      summary: { totalIncomeEtb: number; investmentsEtb: number; receiptsAttachedCount: number };
    };
    assert.equal(searchBody.transactions.length, 1);
    assert.equal(searchBody.transactions[0].id, kidTxId);
    assert.equal(searchBody.summary.totalIncomeEtb, 4900);
    assert.equal(searchBody.summary.investmentsEtb, 8500);
    assert.equal(searchBody.summary.receiptsAttachedCount, 2);
    // 45 kg * 250 ETB/kg = 11,250 ETB
    assert.equal(searchBody.livestockValuation.totalEstimatedValueEtb, 11250);

    // 7. Update custom goat valuation
    const valRes = await fetch(
      `${baseUrl}/finance/livestock-valuation/g-1`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({ estimatedValueEtb: 14000 }),
      }
    );
    assert.equal(valRes.status, 200);
    const valCheck = (await valRes.json()) as {
      valuation: { estimatedValueEtb: number };
    };
    assert.equal(valCheck.valuation.estimatedValueEtb, 14000);
  } finally {
    for (const key of uploadedKeysToCleanup) {
      await deleteStoredGoatPhoto(key);
    }
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
