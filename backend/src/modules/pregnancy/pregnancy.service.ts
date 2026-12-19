import {
  GoatSex,
  GoatStatus,
  PregnancyCheckMethod,
  PregnancyStatus,
  Prisma,
  UserRole,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import {
  AppError,
  badRequest,
  forbidden,
  notFound,
} from '../../utils/appError.js';
import {
  calculateExpectedDueDateFromMating,
  computePregnancyMonitoringOverview,
  DEFAULT_GESTATION_DAYS,
  toIsoDate,
  type PregnancyExaminationDto,
  type PregnancyMonitoringOverviewDto,
} from './pregnancy.calculator.js';
import type {
  CreatePregnancyInput,
  UpdatePregnancyInput,
} from './pregnancy.schema.js';

const OFF_FARM_STATUSES = new Set<GoatStatus>([
  GoatStatus.SOLD,
  GoatStatus.DECEASED,
  GoatStatus.CULLED,
  GoatStatus.MISSING,
]);

const VET_DUE_DATE_ADJUSTMENT_ROLES = new Set<UserRole>([
  UserRole.ADMIN,
  UserRole.MANAGER,
  UserRole.VETERINARIAN,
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

export interface PregnancyServiceDeps {
  getOverview: (asOf?: Date) => Promise<PregnancyMonitoringOverviewDto>;
  createExamination: (
    input: CreatePregnancyInput,
    userId: string,
    userRole: UserRole
  ) => Promise<PregnancyExaminationDto>;
  updateExamination: (
    id: string,
    input: UpdatePregnancyInput,
    userId: string,
    userRole: UserRole
  ) => Promise<PregnancyExaminationDto>;
}

function mapExamRecordToDto(
  row: {
    id: string;
    goatId: string;
    breedingRecordId: string | null;
    checkDate: Date;
    confirmationMethod: PregnancyCheckMethod;
    status: PregnancyStatus;
    estimatedFetusCount: number | null;
    expectedKiddingDate: Date | null;
    isVetExam: boolean;
    examinerName: string | null;
    complicationsObserved: boolean;
    complicationNotes: string | null;
    dueDateAdjustedReason: string | null;
    vetAdjustedAt: Date | null;
    notes: string | null;
    goat: {
      tagNumber: string;
      name: string | null;
      breed: string;
      photos: Array<{ photoUrl: string }>;
    };
    breedingRecord: {
      breedingDate: Date;
      sire: { tagNumber: string } | null;
    } | null;
    checkedBy: { fullName: string } | null;
  },
  gestationDays: number
): PregnancyExaminationDto {
  const defaultEst = row.breedingRecord
    ? toIsoDate(
        calculateExpectedDueDateFromMating(
          row.breedingRecord.breedingDate,
          gestationDays
        )
      )
    : null;
  const currentEst = row.expectedKiddingDate
    ? toIsoDate(row.expectedKiddingDate)
    : null;

  return {
    id: row.id,
    goatId: row.goatId,
    tagNumber: row.goat.tagNumber,
    goatName: row.goat.name,
    goatBreed: row.goat.breed,
    primaryPhotoUrl: row.goat.photos[0]?.photoUrl ?? null,
    breedingRecordId: row.breedingRecordId,
    matingDate: row.breedingRecord
      ? toIsoDate(row.breedingRecord.breedingDate)
      : null,
    sireTagNumber: row.breedingRecord?.sire?.tagNumber ?? null,
    checkDate: toIsoDate(row.checkDate),
    confirmationMethod: row.confirmationMethod,
    status: row.status,
    estimatedFetusCount: row.estimatedFetusCount,
    expectedKiddingDate: currentEst,
    defaultEstimatedDeliveryDate: defaultEst,
    isVetAdjusted: Boolean(
      row.vetAdjustedAt ||
        row.dueDateAdjustedReason ||
        (currentEst && defaultEst && currentEst !== defaultEst)
    ),
    isVetExam: row.isVetExam,
    examinerName: row.examinerName,
    complicationsObserved: row.complicationsObserved,
    complicationNotes: row.complicationNotes,
    dueDateAdjustedReason: row.dueDateAdjustedReason,
    vetAdjustedAt: row.vetAdjustedAt ? row.vetAdjustedAt.toISOString() : null,
    checkedByName: row.checkedBy?.fullName ?? null,
    notes: row.notes,
  };
}

export const prismaPregnancyService: PregnancyServiceDeps = {
  async getOverview(asOf = new Date()) {
    ensureDbReady();

    const [settings, goats, breedings, pregnancies, births] = await Promise.all(
      [
        prisma.farmSetting.findUnique({
          where: { id: 'primary' },
          select: { gestationDays: true, reminderLeadDays: true },
        }),
        prisma.goat.findMany({
          where: { sex: GoatSex.FEMALE },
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
        }),
        prisma.breedingRecord.findMany({
          orderBy: [{ breedingDate: 'desc' }, { createdAt: 'desc' }],
          include: {
            doe: {
              select: {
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
            sire: { select: { tagNumber: true, name: true } },
          },
        }),
        prisma.pregnancyRecord.findMany({
          orderBy: [{ checkDate: 'desc' }, { createdAt: 'desc' }],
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
            breedingRecord: {
              select: {
                breedingDate: true,
                sire: { select: { tagNumber: true, name: true } },
              },
            },
            checkedBy: { select: { fullName: true } },
          },
        }),
        prisma.birthRecord.findMany({
          orderBy: [{ kiddingDate: 'desc' }],
          include: {
            mother: { select: { tagNumber: true, name: true } },
          },
        }),
      ]
    );

    return computePregnancyMonitoringOverview({
      asOf,
      gestationDays: settings?.gestationDays ?? DEFAULT_GESTATION_DAYS,
      reminderLeadDays: settings?.reminderLeadDays ?? 14,
      goats: goats.map((g) => ({
        id: g.id,
        tagNumber: g.tagNumber,
        name: g.name,
        breed: g.breed,
        status: g.status,
        primaryPhotoUrl: g.photos[0]?.photoUrl ?? null,
      })),
      breedings: breedings.map((b) => ({
        id: b.id,
        doeId: b.doeId,
        doeTagNumber: b.doe.tagNumber,
        doeName: b.doe.name,
        doeBreed: b.doe.breed,
        doePhotoUrl: b.doe.photos[0]?.photoUrl ?? null,
        sireId: b.sireId,
        sireTagNumber: b.sire?.tagNumber ?? null,
        sireName: b.sire?.name ?? null,
        sireExternalInfo: b.sireExternalInfo,
        breedingMethod: b.breedingMethod,
        breedingDate: b.breedingDate,
        expectedCheckDate: b.expectedCheckDate,
        expectedDueDate: b.expectedDueDate,
        outcome: b.outcome,
        notes: b.notes,
      })),
      pregnancies: pregnancies.map((p) => ({
        id: p.id,
        goatId: p.goatId,
        goatTagNumber: p.goat.tagNumber,
        goatName: p.goat.name,
        goatBreed: p.goat.breed,
        goatStatus: p.goat.status,
        goatPhotoUrl: p.goat.photos[0]?.photoUrl ?? null,
        breedingRecordId: p.breedingRecordId,
        matingDate: p.breedingRecord?.breedingDate ?? null,
        sireTagNumber: p.breedingRecord?.sire?.tagNumber ?? null,
        sireName: p.breedingRecord?.sire?.name ?? null,
        checkDate: p.checkDate,
        confirmationMethod: p.confirmationMethod,
        status: p.status,
        estimatedFetusCount: p.estimatedFetusCount,
        expectedKiddingDate: p.expectedKiddingDate,
        isVetExam: p.isVetExam,
        examinerName: p.examinerName,
        complicationsObserved: p.complicationsObserved,
        complicationNotes: p.complicationNotes,
        dueDateAdjustedReason: p.dueDateAdjustedReason,
        vetAdjustedAt: p.vetAdjustedAt,
        checkedByName: p.checkedBy?.fullName ?? null,
        notes: p.notes,
        createdAt: p.createdAt,
      })),
      births: births.map((br) => ({
        id: br.id,
        motherId: br.motherId,
        motherTagNumber: br.mother.tagNumber,
        motherName: br.mother.name,
        kiddingDate: br.kiddingDate,
        birthType: br.birthType,
        deliveryType: br.deliveryType,
        totalKidsBorn: br.totalKidsBorn,
        liveKidsCount: br.liveKidsCount,
        stillbornCount: br.stillbornCount,
        complications: br.complications,
      })),
    });
  },

  async createExamination(input, userId, userRole) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const [settings, goat, breeding] = await Promise.all([
        tx.farmSetting.findUnique({
          where: { id: 'primary' },
          select: { gestationDays: true },
        }),
        tx.goat.findUnique({
          where: { id: input.goatId },
          select: { id: true, tagNumber: true, sex: true, status: true },
        }),
        input.breedingRecordId
          ? tx.breedingRecord.findUnique({
              where: { id: input.breedingRecordId },
              select: {
                id: true,
                doeId: true,
                breedingDate: true,
                expectedDueDate: true,
              },
            })
          : Promise.resolve(null),
      ]);

      if (!goat) {
        throw notFound(`Female goat (${input.goatId}) not found`);
      }
      if (goat.sex !== GoatSex.FEMALE) {
        throw badRequest(
          `Selected goat ${goat.tagNumber} has sex ${goat.sex}; pregnancy exams require a FEMALE goat`
        );
      }
      if (input.breedingRecordId && !breeding) {
        throw notFound(`Linked breeding record (${input.breedingRecordId}) not found`);
      }
      if (breeding && breeding.doeId !== goat.id) {
        throw badRequest(
          'Selected breeding record does not belong to the chosen female goat'
        );
      }

      const gestationDays = settings?.gestationDays ?? DEFAULT_GESTATION_DAYS;
      const defaultDueDate = breeding
        ? breeding.expectedDueDate ??
          calculateExpectedDueDateFromMating(
            breeding.breedingDate,
            gestationDays
          )
        : null;

      let finalExpectedKiddingDate: Date | null =
        input.expectedKiddingDate ?? defaultDueDate;
      let isAdjusted = false;

      if (
        input.expectedKiddingDate &&
        defaultDueDate &&
        toIsoDate(input.expectedKiddingDate) !== toIsoDate(defaultDueDate)
      ) {
        if (!VET_DUE_DATE_ADJUSTMENT_ROLES.has(userRole)) {
          throw forbidden(
            'Only a Veterinarian, Farm Manager, or Administrator may adjust estimated delivery dates'
          );
        }
        if (
          !input.dueDateAdjustedReason ||
          input.dueDateAdjustedReason.trim().length < 3
        ) {
          throw badRequest(
            'Provide a veterinary or clinical reason when adjusting the expected delivery date'
          );
        }
        finalExpectedKiddingDate = input.expectedKiddingDate;
        isAdjusted = true;
      } else if (
        input.status === 'NOT_PREGNANT' ||
        input.status === 'MISCARRIED'
      ) {
        finalExpectedKiddingDate = input.expectedKiddingDate ?? null;
      }

      const created = await tx.pregnancyRecord.create({
        data: {
          goatId: input.goatId,
          breedingRecordId: input.breedingRecordId ?? null,
          checkDate: input.checkDate,
          confirmationMethod:
            input.confirmationMethod as PregnancyCheckMethod,
          status: input.status as PregnancyStatus,
          estimatedFetusCount: input.estimatedFetusCount ?? null,
          expectedKiddingDate: finalExpectedKiddingDate,
          isVetExam:
            input.isVetExam || userRole === UserRole.VETERINARIAN || isAdjusted,
          examinerName: input.examinerName ?? null,
          complicationsObserved: Boolean(input.complicationsObserved),
          complicationNotes: input.complicationNotes ?? null,
          dueDateAdjustedReason: isAdjusted
            ? input.dueDateAdjustedReason ?? null
            : null,
          vetAdjustedAt: isAdjusted ? new Date() : null,
          checkedById: userId,
          notes: input.notes ?? null,
        },
        include: {
          goat: {
            select: {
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
          breedingRecord: {
            select: {
              breedingDate: true,
              sire: { select: { tagNumber: true } },
            },
          },
          checkedBy: { select: { fullName: true } },
        },
      });

      // Synchronize linked BreedingRecord outcome & Goat.status safely
      if (breeding) {
        if (input.status === 'CONFIRMED') {
          await tx.breedingRecord.update({
            where: { id: breeding.id },
            data: {
              outcome: 'CONCEIVED',
              ...(finalExpectedKiddingDate
                ? { expectedDueDate: finalExpectedKiddingDate }
                : {}),
            },
          });
        } else if (input.status === 'NOT_PREGNANT') {
          await tx.breedingRecord.update({
            where: { id: breeding.id },
            data: { outcome: 'NOT_CONCEIVED' },
          });
        }
      }

      if (!OFF_FARM_STATUSES.has(goat.status)) {
        if (input.status === 'CONFIRMED') {
          await tx.goat.update({
            where: { id: goat.id },
            data: { status: GoatStatus.PREGNANT },
          });
        } else if (
          (input.status === 'NOT_PREGNANT' || input.status === 'MISCARRIED') &&
          goat.status === GoatStatus.PREGNANT
        ) {
          const otherConfirmedCount = await tx.pregnancyRecord.count({
            where: {
              goatId: goat.id,
              id: { not: created.id },
              status: PregnancyStatus.CONFIRMED,
            },
          });
          if (otherConfirmedCount === 0) {
            await tx.goat.update({
              where: { id: goat.id },
              data: {
                status:
                  input.status === 'MISCARRIED' && input.complicationsObserved
                    ? GoatStatus.SICK
                    : GoatStatus.ACTIVE,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action:
            input.status === 'MISCARRIED'
              ? 'PREGNANCY_LOSS_RECORDED'
              : input.status === 'CONFIRMED'
                ? 'PREGNANCY_CONFIRMED'
                : 'PREGNANCY_EXAM_RECORDED',
          entityType: 'PregnancyRecord',
          entityId: created.id,
          metadata: {
            goatTag: goat.tagNumber,
            status: input.status,
            method: input.confirmationMethod,
            isVetExam: created.isVetExam,
            expectedKiddingDate: finalExpectedKiddingDate
              ? toIsoDate(finalExpectedKiddingDate)
              : null,
          } as Prisma.InputJsonValue,
        },
      });

      return mapExamRecordToDto(created, gestationDays);
    });
  },

  async updateExamination(id, input, userId, userRole) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const [settings, existing] = await Promise.all([
        tx.farmSetting.findUnique({
          where: { id: 'primary' },
          select: { gestationDays: true },
        }),
        tx.pregnancyRecord.findUnique({
          where: { id },
          include: {
            goat: { select: { id: true, tagNumber: true, status: true } },
            breedingRecord: {
              select: { id: true, breedingDate: true, expectedDueDate: true },
            },
          },
        }),
      ]);

      if (!existing) {
        throw notFound(`Pregnancy record (${id}) not found`);
      }

      const gestationDays = settings?.gestationDays ?? DEFAULT_GESTATION_DAYS;
      const previousDueIso = existing.expectedKiddingDate
        ? toIsoDate(existing.expectedKiddingDate)
        : null;
      const incomingDueIso =
        input.expectedKiddingDate !== undefined
          ? input.expectedKiddingDate
            ? toIsoDate(input.expectedKiddingDate)
            : null
          : previousDueIso;

      const dueDateChanged =
        input.expectedKiddingDate !== undefined &&
        incomingDueIso !== previousDueIso;

      if (dueDateChanged) {
        if (!VET_DUE_DATE_ADJUSTMENT_ROLES.has(userRole)) {
          throw forbidden(
            'Only a Veterinarian, Farm Manager, or Administrator may adjust estimated delivery dates'
          );
        }
        if (
          incomingDueIso !== null &&
          (!input.dueDateAdjustedReason ||
            input.dueDateAdjustedReason.trim().length < 3)
        ) {
          throw badRequest(
            'Provide a veterinary or clinical reason when adjusting the expected delivery date'
          );
        }
      }

      const nextStatus =
        (input.status as PregnancyStatus | undefined) ?? existing.status;

      const updated = await tx.pregnancyRecord.update({
        where: { id },
        data: {
          ...(input.checkDate ? { checkDate: input.checkDate } : {}),
          ...(input.confirmationMethod
            ? {
                confirmationMethod:
                  input.confirmationMethod as PregnancyCheckMethod,
              }
            : {}),
          status: nextStatus,
          ...(input.estimatedFetusCount !== undefined
            ? { estimatedFetusCount: input.estimatedFetusCount }
            : {}),
          ...(input.expectedKiddingDate !== undefined
            ? { expectedKiddingDate: input.expectedKiddingDate }
            : {}),
          ...(input.isVetExam !== undefined
            ? { isVetExam: input.isVetExam }
            : {}),
          ...(input.examinerName !== undefined
            ? { examinerName: input.examinerName }
            : {}),
          ...(input.complicationsObserved !== undefined
            ? { complicationsObserved: input.complicationsObserved }
            : {}),
          ...(input.complicationNotes !== undefined
            ? { complicationNotes: input.complicationNotes }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          ...(dueDateChanged
            ? {
                dueDateAdjustedReason: input.dueDateAdjustedReason ?? null,
                vetAdjustedAt: new Date(),
                isVetExam:
                  input.isVetExam ??
                  (existing.isVetExam || userRole === UserRole.VETERINARIAN),
              }
            : input.dueDateAdjustedReason !== undefined
              ? { dueDateAdjustedReason: input.dueDateAdjustedReason }
              : {}),
        },
        include: {
          goat: {
            select: {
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
          breedingRecord: {
            select: {
              breedingDate: true,
              sire: { select: { tagNumber: true } },
            },
          },
          checkedBy: { select: { fullName: true } },
        },
      });

      if (existing.breedingRecordId) {
        if (nextStatus === PregnancyStatus.CONFIRMED) {
          await tx.breedingRecord.update({
            where: { id: existing.breedingRecordId },
            data: {
              outcome: 'CONCEIVED',
              ...(updated.expectedKiddingDate
                ? { expectedDueDate: updated.expectedKiddingDate }
                : {}),
            },
          });
        } else if (nextStatus === PregnancyStatus.NOT_PREGNANT) {
          await tx.breedingRecord.update({
            where: { id: existing.breedingRecordId },
            data: { outcome: 'NOT_CONCEIVED' },
          });
        }
      }

      if (!OFF_FARM_STATUSES.has(existing.goat.status)) {
        if (nextStatus === PregnancyStatus.CONFIRMED) {
          await tx.goat.update({
            where: { id: existing.goat.id },
            data: { status: GoatStatus.PREGNANT },
          });
        } else if (
          (nextStatus === PregnancyStatus.NOT_PREGNANT ||
            nextStatus === PregnancyStatus.MISCARRIED ||
            nextStatus === PregnancyStatus.COMPLETED) &&
          existing.goat.status === GoatStatus.PREGNANT
        ) {
          const otherConfirmedCount = await tx.pregnancyRecord.count({
            where: {
              goatId: existing.goat.id,
              id: { not: existing.id },
              status: PregnancyStatus.CONFIRMED,
            },
          });
          if (otherConfirmedCount === 0) {
            const fallbackStatus =
              nextStatus === PregnancyStatus.COMPLETED
                ? GoatStatus.LACTATING
                : nextStatus === PregnancyStatus.MISCARRIED &&
                    updated.complicationsObserved
                  ? GoatStatus.SICK
                  : GoatStatus.ACTIVE;
            await tx.goat.update({
              where: { id: existing.goat.id },
              data: { status: fallbackStatus },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: dueDateChanged
            ? 'PREGNANCY_DUE_DATE_ADJUSTED'
            : 'PREGNANCY_EXAM_UPDATED',
          entityType: 'PregnancyRecord',
          entityId: updated.id,
          metadata: {
            goatTag: existing.goat.tagNumber,
            status: nextStatus,
            expectedKiddingDate: updated.expectedKiddingDate
              ? toIsoDate(updated.expectedKiddingDate)
              : null,
            dueDateAdjustedReason: updated.dueDateAdjustedReason,
          } as Prisma.InputJsonValue,
        },
      });

      return mapExamRecordToDto(updated, gestationDays);
    });
  },
};
