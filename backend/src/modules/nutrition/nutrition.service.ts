import {
  Prisma,
  TransactionCategory,
  TransactionType,
  WeightMethod,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError, notFound } from '../../utils/appError.js';
import {
  computeFeedingOverview,
  computeWeightOverview,
  normalizeFeedToKgApproximation,
  type FeedingOverviewDto,
  type WeightHistoryEntryDto,
  type WeightOverviewDto,
} from './nutrition.calculator.js';
import type {
  CreateFeedingInput,
  CreateWeightInput,
} from './nutrition.schema.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface NutritionServiceDeps {
  getFeedingOverview: (asOf?: Date) => Promise<FeedingOverviewDto>;
  recordFeeding: (
    input: CreateFeedingInput,
    userId: string
  ) => Promise<FeedingOverviewDto['records'][number]>;
  getWeightOverview: (asOf?: Date) => Promise<WeightOverviewDto>;
  recordWeight: (
    input: CreateWeightInput,
    userId: string
  ) => Promise<WeightHistoryEntryDto>;
}

export const prismaNutritionService: NutritionServiceDeps = {
  async getFeedingOverview(asOf = new Date()) {
    ensureDbReady();
    const rows = await prisma.feedingRecord.findMany({
      orderBy: [{ feedingDate: 'desc' }, { createdAt: 'desc' }],
      take: 300,
      include: {
        goat: { select: { tagNumber: true, name: true } },
        recordedBy: { select: { fullName: true } },
      },
    });

    return computeFeedingOverview({
      asOf,
      records: rows.map((r) => ({
        id: r.id,
        goatId: r.goatId,
        goatTagNumber: r.goat?.tagNumber ?? null,
        goatName: r.goat?.name ?? null,
        penGroup: r.penGroup,
        feedingDate: r.feedingDate,
        feedType: r.feedType,
        forageSource: r.forageSource,
        concentrateType: r.concentrateType,
        quantity:
          r.quantity !== null ? Number(r.quantity) : Number(r.quantityKg),
        unit: r.unit,
        totalCostEtb: r.totalCostEtb !== null ? Number(r.totalCostEtb) : null,
        recordedByName: r.recordedBy?.fullName ?? null,
        notes: r.notes,
      })),
    });
  },

  async recordFeeding(input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      let goatTagNumber: string | null = null;
      let goatName: string | null = null;

      if (input.goatId) {
        const goat = await tx.goat.findUnique({
          where: { id: input.goatId },
          select: { id: true, tagNumber: true, name: true },
        });
        if (!goat) {
          throw notFound(`Target goat (${input.goatId}) not found`);
        }
        goatTagNumber = goat.tagNumber;
        goatName = goat.name;
      }

      const quantityKg = normalizeFeedToKgApproximation(
        input.quantity,
        input.unit
      );

      const created = await tx.feedingRecord.create({
        data: {
          goatId: input.goatId ?? null,
          penGroup: input.penGroup ?? null,
          feedingDate: input.feedingDate,
          feedType: input.feedType,
          forageSource: input.forageSource ?? null,
          concentrateType: input.concentrateType ?? null,
          quantity: new Prisma.Decimal(input.quantity),
          unit: input.unit,
          quantityKg: new Prisma.Decimal(quantityKg),
          totalCostEtb:
            input.estimatedCostEtb !== null
              ? new Prisma.Decimal(input.estimatedCostEtb)
              : null,
          recordedById: userId,
          notes: input.notes ?? null,
        },
        include: {
          recordedBy: { select: { fullName: true } },
        },
      });

      if (input.estimatedCostEtb !== null && input.estimatedCostEtb > 0) {
        const targetLabel = goatTagNumber ?? input.penGroup ?? 'Herd Group';
        await tx.financialTransaction.create({
          data: {
            transactionDate: input.feedingDate,
            type: TransactionType.EXPENSE,
            category: TransactionCategory.FEED,
            classification: 'CASH_EXPENSE',
            amountEtb: new Prisma.Decimal(input.estimatedCostEtb),
            goatId: input.goatId ?? null,
            feedingRecordId: created.id,
            recordedById: userId,
            description: `Feed (${input.feedType}: ${input.quantity} ${input.unit}) for ${targetLabel}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'FEEDING_RECORDED',
          entityType: 'FeedingRecord',
          entityId: created.id,
          metadata: {
            feedType: created.feedType,
            quantity: input.quantity,
            unit: created.unit,
            target: goatTagNumber ?? created.penGroup,
          } as Prisma.InputJsonValue,
        },
      });

      return computeFeedingOverview({
        records: [
          {
            id: created.id,
            goatId: created.goatId,
            goatTagNumber,
            goatName,
            penGroup: created.penGroup,
            feedingDate: created.feedingDate,
            feedType: created.feedType,
            forageSource: created.forageSource,
            concentrateType: created.concentrateType,
            quantity: Number(created.quantity ?? created.quantityKg),
            unit: created.unit,
            totalCostEtb:
              created.totalCostEtb !== null
                ? Number(created.totalCostEtb)
                : null,
            recordedByName: created.recordedBy?.fullName ?? null,
            notes: created.notes,
          },
        ],
      }).records[0];
    });
  },

  async getWeightOverview(asOf = new Date()) {
    ensureDbReady();

    const [goats, weights] = await Promise.all([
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
        },
      }),
      prisma.weightRecord.findMany({
        orderBy: [{ measuredAt: 'asc' }, { createdAt: 'asc' }],
        include: {
          recordedBy: { select: { fullName: true } },
        },
      }),
    ]);

    return computeWeightOverview({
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
      })),
      weights: weights.map((w) => ({
        id: w.id,
        goatId: w.goatId,
        measuredAt: w.measuredAt,
        weightKg: Number(w.weightKg),
        bodyConditionScore:
          w.bodyConditionScore !== null
            ? Number(w.bodyConditionScore)
            : null,
        measurementMethod: w.measurementMethod,
        measurementSchedule: w.measurementSchedule,
        recordedByName: w.recordedBy?.fullName ?? null,
        notes: w.notes,
      })),
    });
  },

  async recordWeight(input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const goat = await tx.goat.findUnique({
        where: { id: input.goatId },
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
            take: 1,
            select: { kiddingDate: true },
          },
        },
      });
      if (!goat) {
        throw notFound(`Individual goat (${input.goatId}) not found`);
      }

      if (
        input.measurementSchedule === 'INITIAL' ||
        input.setAsInitialWeight
      ) {
        await tx.goat.update({
          where: { id: goat.id },
          data: {
            initialWeightKg: new Prisma.Decimal(input.weightKg),
          },
        });
      }

      const created = await tx.weightRecord.create({
        data: {
          goatId: goat.id,
          measuredAt: input.measuredAt,
          weightKg: new Prisma.Decimal(input.weightKg),
          bodyConditionScore:
            input.bodyConditionScore !== null
              ? new Prisma.Decimal(input.bodyConditionScore)
              : null,
          measurementMethod: input.measurementMethod as WeightMethod,
          measurementSchedule: input.measurementSchedule,
          recordedById: userId,
          notes: input.notes ?? null,
        },
      });

      const effectiveInitialWeight =
        input.measurementSchedule === 'INITIAL' || input.setAsInitialWeight
          ? input.weightKg
          : goat.initialWeightKg !== null
            ? Number(goat.initialWeightKg)
            : null;

      const goatWeights = await tx.weightRecord.findMany({
        where: { goatId: goat.id },
        orderBy: [{ measuredAt: 'asc' }, { createdAt: 'asc' }],
        include: { recordedBy: { select: { fullName: true } } },
      });

      const computed = computeWeightOverview({
        goats: [
          {
            id: goat.id,
            tagNumber: goat.tagNumber,
            name: goat.name,
            sex: goat.sex,
            breed: goat.breed,
            status: goat.status,
            penName: goat.penName,
            primaryPhotoUrl: goat.primaryPhotoUrl,
            dateOfBirth: goat.dateOfBirth,
            acquisitionDate: goat.acquisitionDate,
            initialWeightKg: effectiveInitialWeight,
            hasBirthRecord: Boolean(goat.originKidRecord),
            birthCount: goat.maternalBirths.length,
            latestKiddingDate: goat.maternalBirths[0]?.kiddingDate ?? null,
          },
        ],
        weights: goatWeights.map((w) => ({
          id: w.id,
          goatId: w.goatId,
          measuredAt: w.measuredAt,
          weightKg: Number(w.weightKg),
          bodyConditionScore:
            w.bodyConditionScore !== null
              ? Number(w.bodyConditionScore)
              : null,
          measurementMethod: w.measurementMethod,
          measurementSchedule: w.measurementSchedule,
          recordedByName: w.recordedBy?.fullName ?? null,
          notes: w.notes,
        })),
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'WEIGHT_RECORDED',
          entityType: 'WeightRecord',
          entityId: created.id,
          metadata: {
            goatTag: goat.tagNumber,
            weightKg: input.weightKg,
            unexpectedLossCount: computed.unexpectedWeightLossAlerts.length,
          } as Prisma.InputJsonValue,
        },
      });

      return computed.records.find((r) => r.id === created.id)!;
    });
  },
};
