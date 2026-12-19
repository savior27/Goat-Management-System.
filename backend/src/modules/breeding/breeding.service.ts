import { BreedingMethod, GoatSex, Prisma } from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError, badRequest, notFound } from '../../utils/appError.js';
import type { CreateBreedingInput } from './breeding.schema.js';
import {
  evaluateBreedingSafety,
  type BreedingSafetyResult,
  type PedigreeNode,
} from './inbreeding.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface BreedingRecordDto {
  id: string;
  doe: {
    id: string;
    tagNumber: string;
    name: string | null;
    breed: string;
    primaryPhotoUrl?: string | null;
  };
  sire: {
    id: string;
    tagNumber: string;
    name: string | null;
    breed: string;
  } | null;
  sireExternalInfo: string | null;
  breedingMethod: string;
  breedingDate: string;
  heatObservedAt?: string | null;
  expectedCheckDate: string | null;
  expectedDueDate: string | null;
  outcome: string;
  latestPregnancy?: {
    id: string;
    status: string;
    checkDate: string;
    expectedKiddingDate: string | null;
  } | null;
  inbreedingRiskLevel: string | null;
  inbreedingWarningSummary: string | null;
  riskAcknowledged: boolean;
  riskOverrideReason: string | null;
  recordedByName: string | null;
  notes: string | null;
  createdAt: string;
}

export interface BreedingServiceDeps {
  checkSafety: (doeId: string, sireId: string) => Promise<BreedingSafetyResult>;
  listBreedings: () => Promise<BreedingRecordDto[]>;
  createBreeding: (
    input: CreateBreedingInput,
    userId: string
  ) => Promise<{
    record: BreedingRecordDto;
    safety: BreedingSafetyResult | null;
  }>;
}

function validateMatingParties(
  doe: PedigreeNode | undefined,
  sire: PedigreeNode | undefined,
  doeId: string,
  sireId: string | null
): void {
  if (!doe) {
    throw notFound(`Female goat (${doeId}) not found`);
  }
  if (doe.sex !== GoatSex.FEMALE) {
    throw badRequest(
      `Selected doe ${doe.tagNumber} has sex ${doe.sex}; only FEMALE goats can be bred as dams`
    );
  }
  if (sireId) {
    if (!sire) {
      throw notFound(`Sire goat (${sireId}) not found`);
    }
    if (sireId === doeId) {
      throw badRequest('A goat cannot be mated with itself');
    }
    if (sire.sex !== GoatSex.MALE) {
      throw badRequest(
        `Selected sire ${sire.tagNumber} has sex ${sire.sex}; only MALE goats can be assigned as sires`
      );
    }
  }
}

export const prismaBreedingService: BreedingServiceDeps = {
  async checkSafety(doeId, sireId) {
    ensureDbReady();
    const goats = await prisma.goat.findMany({
      select: {
        id: true,
        tagNumber: true,
        name: true,
        sex: true,
        motherId: true,
        fatherId: true,
      },
    });
    const nodeMap = new Map(goats.map((g) => [g.id, g]));
    validateMatingParties(nodeMap.get(doeId), nodeMap.get(sireId), doeId, sireId);
    return evaluateBreedingSafety(doeId, sireId, goats);
  },

  async listBreedings() {
    ensureDbReady();
    const rows = await prisma.breedingRecord.findMany({
      orderBy: [{ breedingDate: 'desc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        doe: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            breed: true,
            photos: {
              orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
              take: 1,
              select: { photoUrl: true },
            },
          },
        },
        sire: {
          select: { id: true, tagNumber: true, name: true, breed: true },
        },
        pregnancyRecords: {
          orderBy: [{ checkDate: 'desc' }, { createdAt: 'desc' }],
          take: 1,
          select: {
            id: true,
            status: true,
            checkDate: true,
            expectedKiddingDate: true,
          },
        },
        recordedBy: { select: { fullName: true } },
      },
    });

    return rows.map((r) => ({
      id: r.id,
      doe: {
        id: r.doe.id,
        tagNumber: r.doe.tagNumber,
        name: r.doe.name,
        breed: r.doe.breed,
        primaryPhotoUrl: r.doe.photos[0]?.photoUrl ?? null,
      },
      sire: r.sire,
      sireExternalInfo: r.sireExternalInfo,
      breedingMethod: r.breedingMethod,
      breedingDate: r.breedingDate.toISOString().slice(0, 10),
      heatObservedAt: r.heatObservedAt
        ? r.heatObservedAt.toISOString().slice(0, 10)
        : null,
      expectedCheckDate: r.expectedCheckDate
        ? r.expectedCheckDate.toISOString().slice(0, 10)
        : null,
      expectedDueDate: r.expectedDueDate
        ? r.expectedDueDate.toISOString().slice(0, 10)
        : null,
      outcome: r.outcome,
      latestPregnancy: r.pregnancyRecords[0]
        ? {
            id: r.pregnancyRecords[0].id,
            status: r.pregnancyRecords[0].status,
            checkDate: r.pregnancyRecords[0].checkDate
              .toISOString()
              .slice(0, 10),
            expectedKiddingDate: r.pregnancyRecords[0].expectedKiddingDate
              ? r.pregnancyRecords[0].expectedKiddingDate
                  .toISOString()
                  .slice(0, 10)
              : null,
          }
        : null,
      inbreedingRiskLevel: r.inbreedingRiskLevel,
      inbreedingWarningSummary: r.inbreedingWarningSummary,
      riskAcknowledged: r.riskAcknowledged,
      riskOverrideReason: r.riskOverrideReason,
      recordedByName: r.recordedBy?.fullName ?? null,
      notes: r.notes,
      createdAt: r.createdAt.toISOString(),
    }));
  },

  async createBreeding(input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const goats = await tx.goat.findMany({
        select: {
          id: true,
          tagNumber: true,
          name: true,
          sex: true,
          motherId: true,
          fatherId: true,
        },
      });
      const nodeMap = new Map(goats.map((g) => [g.id, g]));
      const doe = nodeMap.get(input.doeId);
      const sire = input.sireId ? nodeMap.get(input.sireId) : undefined;
      validateMatingParties(doe, sire, input.doeId, input.sireId);

      let safety: BreedingSafetyResult | null = null;
      if (input.sireId) {
        safety = evaluateBreedingSafety(input.doeId, input.sireId, goats);

        // Never silently allow unsafe breeding records
        if (!safety.safe && !input.acknowledgeInbreedingRisk) {
          throw new AppError(
            safety.warnings[0]?.message ||
              'Inbreeding risk detected between selected doe and sire. Explicit confirmation is required.',
            409,
            'INBREEDING_WARNING',
            safety
          );
        }

        if (
          !safety.safe &&
          input.acknowledgeInbreedingRisk &&
          (!input.riskOverrideReason || input.riskOverrideReason.length < 5)
        ) {
          throw badRequest(
            'Provide an override reason (at least 5 characters) when proceeding with an inbreeding warning.'
          );
        }
      }

      const settings = await tx.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { gestationDays: true },
      });
      const gestationDays = settings?.gestationDays ?? 150;

      const expectedCheckDate = new Date(input.breedingDate);
      expectedCheckDate.setUTCDate(expectedCheckDate.getUTCDate() + 35);

      const expectedDueDate = new Date(input.breedingDate);
      expectedDueDate.setUTCDate(
        expectedDueDate.getUTCDate() + gestationDays
      );

      const warningSummary =
        safety && !safety.safe
          ? safety.warnings.map((w) => w.message).join(' | ')
          : null;

      const created = await tx.breedingRecord.create({
        data: {
          doeId: input.doeId,
          sireId: input.sireId,
          sireExternalInfo: input.sireExternalInfo,
          breedingMethod: input.breedingMethod as BreedingMethod,
          breedingDate: input.breedingDate,
          heatObservedAt: input.heatObservedAt ?? null,
          expectedCheckDate,
          expectedDueDate,
          outcome: 'PENDING', // Mating never automatically confirms pregnancy
          inbreedingRiskLevel: safety?.riskLevel ?? 'NONE',
          inbreedingWarningSummary: warningSummary,
          riskAcknowledged:
            safety && !safety.safe ? input.acknowledgeInbreedingRisk : false,
          riskOverrideReason:
            safety && !safety.safe ? input.riskOverrideReason : null,
          recordedById: userId,
          notes: input.notes,
        },
        include: {
          doe: {
            select: {
              id: true,
              tagNumber: true,
              name: true,
              breed: true,
              photos: {
                orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
                take: 1,
                select: { photoUrl: true },
              },
            },
          },
          sire: {
            select: { id: true, tagNumber: true, name: true, breed: true },
          },
          recordedBy: { select: { fullName: true } },
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action:
            safety && !safety.safe
              ? 'UNSAFE_BREEDING_ACKNOWLEDGED'
              : 'BREEDING_RECORDED',
          entityType: 'BreedingRecord',
          entityId: created.id,
          metadata: {
            doeTag: created.doe.tagNumber,
            sireTag: created.sire?.tagNumber ?? null,
            riskLevel: safety?.riskLevel ?? 'NONE',
            riskOverrideReason: input.riskOverrideReason ?? null,
          } as Prisma.InputJsonValue,
        },
      });

      return {
        record: {
          id: created.id,
          doe: {
            id: created.doe.id,
            tagNumber: created.doe.tagNumber,
            name: created.doe.name,
            breed: created.doe.breed,
            primaryPhotoUrl: created.doe.photos[0]?.photoUrl ?? null,
          },
          sire: created.sire,
          sireExternalInfo: created.sireExternalInfo,
          breedingMethod: created.breedingMethod,
          breedingDate: created.breedingDate.toISOString().slice(0, 10),
          heatObservedAt: created.heatObservedAt
            ? created.heatObservedAt.toISOString().slice(0, 10)
            : null,
          expectedCheckDate: created.expectedCheckDate
            ? created.expectedCheckDate.toISOString().slice(0, 10)
            : null,
          expectedDueDate: created.expectedDueDate
            ? created.expectedDueDate.toISOString().slice(0, 10)
            : null,
          outcome: created.outcome,
          latestPregnancy: null,
          inbreedingRiskLevel: created.inbreedingRiskLevel,
          inbreedingWarningSummary: created.inbreedingWarningSummary,
          riskAcknowledged: created.riskAcknowledged,
          riskOverrideReason: created.riskOverrideReason,
          recordedByName: created.recordedBy?.fullName ?? null,
          notes: created.notes,
          createdAt: created.createdAt.toISOString(),
        },
        safety,
      };
    });
  },
};
