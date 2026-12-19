import {
  FinancialClassification,
  GoatStatus,
  PaymentMethod,
  Prisma,
  TransactionCategory,
  TransactionType,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError, conflict, notFound } from '../../utils/appError.js';
import { deleteStoredGoatPhoto, saveReceiptDataUrl } from '../../utils/uploads.js';
import {
  computeFinanceOverview,
  deriveTransactionClassification,
  type FinanceOverviewDto,
  type TransactionItemDto,
} from './finance.calculator.js';
import type {
  AttachReceiptInput,
  CreateTransactionInput,
  FinanceQueryInput,
  UpdateGoatValuationInput,
} from './finance.schema.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface FinanceServiceDeps {
  getOverview: (
    query?: Partial<FinanceQueryInput>,
    asOf?: Date
  ) => Promise<FinanceOverviewDto>;
  createTransaction: (
    input: CreateTransactionInput,
    userId: string
  ) => Promise<{ transaction: TransactionItemDto; deduplicated: boolean }>;
  attachReceipt: (
    transactionId: string,
    input: AttachReceiptInput,
    userId: string
  ) => Promise<TransactionItemDto>;
  updateGoatValuation: (
    goatId: string,
    input: UpdateGoatValuationInput,
    userId: string
  ) => Promise<{ goatId: string; tagNumber: string; estimatedValueEtb: number | null }>;
}

const TX_INCLUDE = {
  goat: { select: { tagNumber: true, name: true } },
  recordedBy: { select: { fullName: true } },
} as const;

function mapDbRowToDto(
  row: Prisma.FinancialTransactionGetPayload<{ include: typeof TX_INCLUDE }>
): TransactionItemDto {
  return computeFinanceOverview({
    transactions: [
      {
        id: row.id,
        transactionDate: row.transactionDate,
        type: row.type,
        category: row.category,
        classification: row.classification,
        amountEtb: Number(row.amountEtb),
        currency: row.currency,
        paymentMethod: row.paymentMethod,
        referenceNumber: row.referenceNumber,
        counterparty: row.counterparty,
        goatId: row.goatId,
        goatTagNumber: row.goat?.tagNumber ?? null,
        goatName: row.goat?.name ?? null,
        treatmentId: row.treatmentId,
        vaccinationId: row.vaccinationId,
        dewormingId: row.dewormingId,
        feedingRecordId: row.feedingRecordId,
        recordedByName: row.recordedBy?.fullName ?? null,
        description: row.description,
        notes: row.notes,
        receiptUrl: row.receiptUrl,
        receiptFileName: row.receiptFileName,
        receiptMimeType: row.receiptMimeType,
      },
    ],
    livestock: [],
  }).transactions[0];
}

export const prismaFinanceService: FinanceServiceDeps = {
  async getOverview(query = {}, asOf = new Date()) {
    ensureDbReady();

    const [farmSettings, txRows, goats] = await Promise.all([
      prisma.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { currency: true },
      }),
      prisma.financialTransaction.findMany({
        orderBy: [{ transactionDate: 'desc' }, { createdAt: 'desc' }],
        include: TX_INCLUDE,
      }),
      prisma.goat.findMany({
        orderBy: [{ tagNumber: 'asc' }],
        select: {
          id: true,
          tagNumber: true,
          name: true,
          sex: true,
          breed: true,
          status: true,
          dateOfBirth: true,
          acquisitionPriceEtb: true,
          estimatedValueEtb: true,
          initialWeightKg: true,
          weightRecords: {
            orderBy: [{ measuredAt: 'desc' }, { createdAt: 'desc' }],
            take: 1,
            select: { weightKg: true },
          },
        },
      }),
    ]);

    return computeFinanceOverview({
      asOf,
      currency: farmSettings?.currency ?? 'ETB',
      filters: query,
      transactions: txRows.map((row) => ({
        id: row.id,
        transactionDate: row.transactionDate,
        type: row.type,
        category: row.category,
        classification: row.classification,
        amountEtb: Number(row.amountEtb),
        currency: row.currency,
        paymentMethod: row.paymentMethod,
        referenceNumber: row.referenceNumber,
        counterparty: row.counterparty,
        goatId: row.goatId,
        goatTagNumber: row.goat?.tagNumber ?? null,
        goatName: row.goat?.name ?? null,
        treatmentId: row.treatmentId,
        vaccinationId: row.vaccinationId,
        dewormingId: row.dewormingId,
        feedingRecordId: row.feedingRecordId,
        recordedByName: row.recordedBy?.fullName ?? null,
        description: row.description,
        notes: row.notes,
        receiptUrl: row.receiptUrl,
        receiptFileName: row.receiptFileName,
        receiptMimeType: row.receiptMimeType,
      })),
      livestock: goats.map((g) => ({
        id: g.id,
        tagNumber: g.tagNumber,
        name: g.name,
        sex: g.sex,
        breed: g.breed,
        status: g.status,
        dateOfBirth: g.dateOfBirth,
        acquisitionPriceEtb:
          g.acquisitionPriceEtb !== null ? Number(g.acquisitionPriceEtb) : null,
        estimatedValueEtb:
          g.estimatedValueEtb !== null ? Number(g.estimatedValueEtb) : null,
        currentWeightKg:
          g.weightRecords[0] !== undefined
            ? Number(g.weightRecords[0].weightKg)
            : g.initialWeightKg !== null
              ? Number(g.initialWeightKg)
              : null,
      })),
    });
  },

  async createTransaction(input, userId) {
    ensureDbReady();

    if (input.idempotencyKey) {
      const existingByKey = await prisma.financialTransaction.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: TX_INCLUDE,
      });
      if (existingByKey) {
        return {
          transaction: mapDbRowToDto(existingByKey),
          deduplicated: true,
        };
      }
    }

    let savedReceipt: {
      receiptUrl: string;
      storageKey: string;
      fileName: string;
      mimeType: string;
    } | null = null;

    if (input.receiptDataUrl) {
      savedReceipt = await saveReceiptDataUrl(
        input.receiptDataUrl,
        input.receiptFileName
      );
    }

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Prevent double-counting linked operational records
        if (input.treatmentId) {
          const tRec = await tx.treatmentRecord.findUnique({
            where: { id: input.treatmentId },
            select: { id: true },
          });
          if (!tRec) throw notFound(`Treatment (${input.treatmentId}) not found`);
          const dup = await tx.financialTransaction.findUnique({
            where: { treatmentId: input.treatmentId },
            select: { id: true },
          });
          if (dup) {
            throw conflict(
              'A financial transaction already exists for this treatment record'
            );
          }
        }

        if (input.vaccinationId) {
          const vRec = await tx.vaccinationRecord.findUnique({
            where: { id: input.vaccinationId },
            select: { id: true },
          });
          if (!vRec) {
            throw notFound(`Vaccination (${input.vaccinationId}) not found`);
          }
          const dup = await tx.financialTransaction.findUnique({
            where: { vaccinationId: input.vaccinationId },
            select: { id: true },
          });
          if (dup) {
            throw conflict(
              'A financial transaction already exists for this vaccination record'
            );
          }
        }

        if (input.dewormingId) {
          const dRec = await tx.dewormingRecord.findUnique({
            where: { id: input.dewormingId },
            select: { id: true },
          });
          if (!dRec) {
            throw notFound(`Deworming (${input.dewormingId}) not found`);
          }
          const dup = await tx.financialTransaction.findUnique({
            where: { dewormingId: input.dewormingId },
            select: { id: true },
          });
          if (dup) {
            throw conflict(
              'A financial transaction already exists for this deworming record'
            );
          }
        }

        if (input.feedingRecordId) {
          const fRec = await tx.feedingRecord.findUnique({
            where: { id: input.feedingRecordId },
            select: { id: true },
          });
          if (!fRec) {
            throw notFound(
              `Feeding record (${input.feedingRecordId}) not found`
            );
          }
          const dup = await tx.financialTransaction.findUnique({
            where: { feedingRecordId: input.feedingRecordId },
            select: { id: true },
          });
          if (dup) {
            throw conflict(
              'A financial transaction already exists for this feeding record'
            );
          }
        }

        if (input.goatId) {
          const goat = await tx.goat.findUnique({
            where: { id: input.goatId },
            select: { id: true, tagNumber: true, status: true },
          });
          if (!goat) throw notFound(`Goat (${input.goatId}) not found`);

          if (input.category === 'GOAT_PURCHASE') {
            const existingPurchase = await tx.financialTransaction.findFirst({
              where: {
                goatId: goat.id,
                category: TransactionCategory.GOAT_PURCHASE,
              },
              select: { id: true },
            });
            if (existingPurchase) {
              throw conflict(
                `Goat ${goat.tagNumber} already has a recorded purchase transaction`
              );
            }
          }

          if (input.category === 'GOAT_SALE' || input.category === 'KID_SALE') {
            if (goat.status === GoatStatus.DECEASED) {
              throw conflict(
                `Goat ${goat.tagNumber} is marked DECEASED and cannot be sold`
              );
            }
            if (goat.status === GoatStatus.SOLD) {
              throw conflict(
                `Goat ${goat.tagNumber} is already marked SOLD`
              );
            }
            const existingSale = await tx.financialTransaction.findFirst({
              where: {
                goatId: goat.id,
                category: {
                  in: [TransactionCategory.GOAT_SALE, TransactionCategory.KID_SALE],
                },
              },
              select: { id: true },
            });
            if (existingSale) {
              throw conflict(
                `Goat ${goat.tagNumber} already has a recorded sale transaction`
              );
            }

            await tx.goat.update({
              where: { id: goat.id },
              data: {
                status: GoatStatus.SOLD,
                soldAt: input.transactionDate,
              },
            });

            await tx.reminder.updateMany({
              where: {
                goatId: goat.id,
                status: { in: ['PENDING', 'OVERDUE'] },
              },
              data: { status: 'DISMISSED' },
            });
          }
        }

        const classification = deriveTransactionClassification(
          input.type,
          input.category,
          input.classification
        );

        const row = await tx.financialTransaction.create({
          data: {
            transactionDate: input.transactionDate,
            type: input.type as TransactionType,
            category: input.category as TransactionCategory,
            classification: classification as FinancialClassification,
            amountEtb: new Prisma.Decimal(input.amountEtb),
            currency: input.currency || 'ETB',
            paymentMethod: input.paymentMethod as PaymentMethod,
            referenceNumber: input.referenceNumber,
            counterparty: input.counterparty,
            goatId: input.goatId,
            treatmentId: input.treatmentId,
            vaccinationId: input.vaccinationId,
            dewormingId: input.dewormingId,
            feedingRecordId: input.feedingRecordId,
            recordedById: userId,
            description: input.description,
            notes: input.notes,
            receiptUrl: savedReceipt?.receiptUrl ?? null,
            receiptStorageKey: savedReceipt?.storageKey ?? null,
            receiptFileName: savedReceipt?.fileName ?? null,
            receiptMimeType: savedReceipt?.mimeType ?? null,
            idempotencyKey: input.idempotencyKey,
          },
          include: TX_INCLUDE,
        });

        await tx.auditLog.create({
          data: {
            userId,
            action: 'FINANCE_TRANSACTION_RECORDED',
            entityType: 'FinancialTransaction',
            entityId: row.id,
            metadata: {
              type: row.type,
              category: row.category,
              classification: row.classification,
              amountEtb: input.amountEtb,
              hasReceipt: Boolean(savedReceipt),
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

      return {
        transaction: mapDbRowToDto(created),
        deduplicated: false,
      };
    } catch (err) {
      if (savedReceipt) {
        await deleteStoredGoatPhoto(savedReceipt.storageKey);
      }
      throw err;
    }
  },

  async attachReceipt(transactionId, input, userId) {
    ensureDbReady();

    const existing = await prisma.financialTransaction.findUnique({
      where: { id: transactionId },
      select: { id: true, receiptStorageKey: true },
    });
    if (!existing) {
      throw notFound(`Financial transaction (${transactionId}) not found`);
    }

    const savedReceipt = await saveReceiptDataUrl(
      input.receiptDataUrl,
      input.receiptFileName
    );

    try {
      const updated = await prisma.$transaction(async (tx) => {
        const row = await tx.financialTransaction.update({
          where: { id: transactionId },
          data: {
            receiptUrl: savedReceipt.receiptUrl,
            receiptStorageKey: savedReceipt.storageKey,
            receiptFileName: savedReceipt.fileName,
            receiptMimeType: savedReceipt.mimeType,
          },
          include: TX_INCLUDE,
        });

        await tx.auditLog.create({
          data: {
            userId,
            action: 'FINANCE_RECEIPT_ATTACHED',
            entityType: 'FinancialTransaction',
            entityId: row.id,
            metadata: {
              receiptFileName: savedReceipt.fileName,
              receiptMimeType: savedReceipt.mimeType,
            } as Prisma.InputJsonValue,
          },
        });

        return row;
      });

      if (existing.receiptStorageKey) {
        await deleteStoredGoatPhoto(existing.receiptStorageKey);
      }

      return mapDbRowToDto(updated);
    } catch (err) {
      await deleteStoredGoatPhoto(savedReceipt.storageKey);
      throw err;
    }
  },

  async updateGoatValuation(goatId, input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const goat = await tx.goat.findUnique({
        where: { id: goatId },
        select: { id: true, tagNumber: true, status: true },
      });
      if (!goat) {
        throw notFound(`Goat (${goatId}) not found`);
      }
      if (
        goat.status === GoatStatus.SOLD ||
        goat.status === GoatStatus.DECEASED ||
        goat.status === GoatStatus.CULLED ||
        goat.status === GoatStatus.MISSING
      ) {
        throw conflict(
          `Cannot set active livestock valuation for off-farm goat ${goat.tagNumber} (${goat.status})`
        );
      }

      const updated = await tx.goat.update({
        where: { id: goatId },
        data: {
          estimatedValueEtb:
            input.estimatedValueEtb !== null
              ? new Prisma.Decimal(input.estimatedValueEtb)
              : null,
        },
        select: { id: true, tagNumber: true, estimatedValueEtb: true },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_VALUATION_UPDATED',
          entityType: 'Goat',
          entityId: goat.id,
          metadata: {
            tagNumber: goat.tagNumber,
            estimatedValueEtb: input.estimatedValueEtb,
          } as Prisma.InputJsonValue,
        },
      });

      return {
        goatId: updated.id,
        tagNumber: updated.tagNumber,
        estimatedValueEtb:
          updated.estimatedValueEtb !== null
            ? Number(updated.estimatedValueEtb)
            : null,
      };
    });
  },
};
