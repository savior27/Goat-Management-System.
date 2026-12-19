import {
  AcquisitionSource,
  BirthType,
  DeliveryType,
  GoatSex,
  GoatStatus,
  KidBirthStatus,
  PregnancyStatus,
  Prisma,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { AppError, badRequest, notFound } from '../../utils/appError.js';
import { saveGoatPhotoDataUrl } from '../../utils/uploads.js';
import { allocateNextSequenceTagInTx } from '../goats/goats.service.js';
import {
  computeBirthOverview,
  WEAK_KID_WEIGHT_THRESHOLD_KG,
  type BirthKidDto,
  type BirthOverviewDto,
  type BirthRecordDto,
} from './births.calculator.js';
import type {
  RecordBirthInput,
  UpdateBirthPostDeliveryInput,
  UpdateNewbornKidInput,
} from './births.schema.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface BirthServiceDeps {
  getOverview: (asOf?: Date) => Promise<BirthOverviewDto>;
  recordBirth: (
    input: RecordBirthInput,
    userId: string
  ) => Promise<BirthRecordDto>;
  updatePostDelivery: (
    id: string,
    input: UpdateBirthPostDeliveryInput,
    userId: string
  ) => Promise<BirthRecordDto>;
  updateKid: (
    kidId: string,
    input: UpdateNewbornKidInput,
    userId: string
  ) => Promise<BirthKidDto>;
}

const BIRTH_RECORD_INCLUDE = {
  mother: {
    select: {
      tagNumber: true,
      name: true,
      breed: true,
      status: true,
      photos: {
        orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'desc' as const }],
        take: 1,
        select: { photoUrl: true },
      },
    },
  },
  father: {
    select: { tagNumber: true, name: true },
  },
  attendedBy: { select: { fullName: true } },
  kids: {
    orderBy: [{ kidTagNumber: 'asc' as const }],
    include: {
      kidGoat: {
        select: {
          primaryPhotoUrl: true,
        },
      },
      fosterMother: {
        select: { id: true, tagNumber: true, name: true },
      },
    },
  },
} satisfies Prisma.BirthRecordInclude;

type BirthRowWithIncludes = Prisma.BirthRecordGetPayload<{
  include: typeof BIRTH_RECORD_INCLUDE;
}>;

function mapRowToSource(r: BirthRowWithIncludes) {
  return {
    id: r.id,
    motherId: r.motherId,
    motherTagNumber: r.mother.tagNumber,
    motherName: r.mother.name,
    motherBreed: r.mother.breed,
    motherPhotoUrl: r.mother.photos[0]?.photoUrl ?? null,
    motherStatus: r.mother.status,
    fatherId: r.fatherId,
    fatherTagNumber: r.father?.tagNumber ?? null,
    fatherName: r.father?.name ?? null,
    kiddingDate: r.kiddingDate,
    kiddingTime: r.kiddingTime,
    birthType: r.birthType,
    deliveryType: r.deliveryType,
    assistanceProvided: r.assistanceProvided,
    vetInvolved: r.vetInvolved,
    vetName: r.vetName,
    motherCondition: r.motherCondition,
    motherPostDeliveryCheckDone: r.motherPostDeliveryCheckDone,
    motherInsufficientMilk: r.motherInsufficientMilk,
    postDeliveryNotes: r.postDeliveryNotes,
    totalKidsBorn: r.totalKidsBorn,
    liveKidsCount: r.liveKidsCount,
    stillbornCount: r.stillbornCount,
    complications: r.complications,
    notes: r.notes,
    attendedByName: r.attendedBy?.fullName ?? null,
    kids: r.kids.map((k) => ({
      id: k.id,
      kidTagNumber: k.kidTagNumber,
      kidGoatId: k.kidGoatId,
      temporaryName: k.temporaryName,
      photoUrl: k.kidGoat?.primaryPhotoUrl ?? k.photoUrl ?? null,
      sex: k.sex,
      birthWeightKg:
        k.birthWeightKg !== null ? Number(k.birthWeightKg) : null,
      birthStatus: k.birthStatus,
      healthCondition: k.healthCondition,
      requiresMonitoring: k.requiresMonitoring,
      monitoringNotes: k.monitoringNotes,
      nursingStatus: k.nursingStatus,
      fosterMotherId: k.fosterMotherId,
      fosterMotherTagNumber: k.fosterMother?.tagNumber ?? null,
      fosterMotherName: k.fosterMother?.name ?? null,
      colostrumGiven: k.colostrumGiven,
      notes: k.notes,
    })),
  };
}

export const prismaBirthsService: BirthServiceDeps = {
  async getOverview(asOf = new Date()) {
    ensureDbReady();
    const rows = await prisma.birthRecord.findMany({
      orderBy: [{ kiddingDate: 'desc' }, { createdAt: 'desc' }],
      include: BIRTH_RECORD_INCLUDE,
    });

    return computeBirthOverview({
      asOf,
      births: rows.map(mapRowToSource),
    });
  },

  async recordBirth(input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const mother = await tx.goat.findUnique({
        where: { id: input.motherId },
        select: {
          id: true,
          tagNumber: true,
          sex: true,
          breed: true,
          penName: true,
          status: true,
        },
      });
      if (!mother) {
        throw notFound(`Biological mother (${input.motherId}) not found`);
      }
      if (mother.sex !== GoatSex.FEMALE) {
        throw badRequest(
          `Goat ${mother.tagNumber} has sex ${mother.sex}; biological mother must be a registered FEMALE goat`
        );
      }

      let fatherId = input.fatherId ?? null;
      if (fatherId) {
        if (fatherId === mother.id) {
          throw badRequest('Mother and Father cannot reference the same goat');
        }
        const father = await tx.goat.findUnique({
          where: { id: fatherId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!father) {
          throw notFound(`Father goat (${fatherId}) not found`);
        }
        if (father.sex !== GoatSex.MALE) {
          throw badRequest(
            `Goat ${father.tagNumber} has sex ${father.sex}; father must be a registered MALE goat`
          );
        }
      }

      // Validate every per-kid foster mother up front without modifying biological motherId
      const distinctFosterIds = Array.from(
        new Set(
          input.kids
            .map((k) => k.fosterMotherId)
            .filter((id): id is string => Boolean(id))
        )
      );
      for (const fId of distinctFosterIds) {
        const foster = await tx.goat.findUnique({
          where: { id: fId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!foster) {
          throw notFound(`Foster / nursing mother (${fId}) not found`);
        }
        if (foster.sex !== GoatSex.FEMALE) {
          throw badRequest(
            `Foster mother (${foster.tagNumber}) must be a registered FEMALE goat`
          );
        }
      }

      // Resolve linked pregnancy/breeding if provided or locate latest active CONFIRMED/SUSPECTED pregnancy for this mother
      let linkedPregnancy = input.pregnancyRecordId
        ? await tx.pregnancyRecord.findUnique({
            where: { id: input.pregnancyRecordId },
            select: {
              id: true,
              goatId: true,
              breedingRecordId: true,
              breedingRecord: { select: { sireId: true } },
            },
          })
        : await tx.pregnancyRecord.findFirst({
            where: {
              goatId: mother.id,
              status: { in: [PregnancyStatus.CONFIRMED, PregnancyStatus.SUSPECTED] },
              birthRecord: { is: null },
            },
            orderBy: [{ checkDate: 'desc' }],
            select: {
              id: true,
              goatId: true,
              breedingRecordId: true,
              breedingRecord: { select: { sireId: true } },
            },
          });

      if (linkedPregnancy && linkedPregnancy.goatId !== mother.id) {
        throw badRequest(
          'Linked pregnancy record does not belong to the selected mother'
        );
      }

      const linkedBreedingId =
        input.breedingRecordId ?? linkedPregnancy?.breedingRecordId ?? null;

      if (!fatherId && linkedPregnancy?.breedingRecord?.sireId) {
        fatherId = linkedPregnancy.breedingRecord.sireId;
      }

      const totalKidsBorn = input.kids.length;
      const stillbornCount = input.kids.filter(
        (k) => k.birthStatus === KidBirthStatus.STILLBORN
      ).length;
      const liveKidsCount = totalKidsBorn - stillbornCount;

      const derivedBirthType: BirthType =
        input.birthType ??
        (totalKidsBorn === 1
          ? BirthType.SINGLE
          : totalKidsBorn === 2
            ? BirthType.TWINS
            : totalKidsBorn === 3
              ? BirthType.TRIPLETS
              : totalKidsBorn === 4
                ? BirthType.QUADRUPLETS
                : BirthType.OTHER);

      const birthRecord = await tx.birthRecord.create({
        data: {
          motherId: mother.id,
          fatherId,
          breedingRecordId: linkedBreedingId,
          pregnancyRecordId: linkedPregnancy?.id ?? null,
          kiddingDate: input.kiddingDate,
          kiddingTime: input.kiddingTime ?? null,
          birthType: derivedBirthType,
          deliveryType: input.deliveryType as DeliveryType,
          assistanceProvided: input.assistanceProvided ?? null,
          vetInvolved: input.vetInvolved,
          vetName: input.vetName ?? null,
          motherCondition: input.motherCondition,
          motherPostDeliveryCheckDone: input.motherPostDeliveryCheckDone,
          motherInsufficientMilk: input.motherInsufficientMilk,
          postDeliveryNotes: input.postDeliveryNotes ?? null,
          totalKidsBorn,
          liveKidsCount,
          stillbornCount,
          attendedById: userId,
          complications: input.complications ?? null,
          notes: input.notes ?? null,
        },
      });

      // Automatically complete pregnancy & update breeding outcome
      if (linkedPregnancy) {
        await tx.pregnancyRecord.update({
          where: { id: linkedPregnancy.id },
          data: { status: PregnancyStatus.COMPLETED },
        });
      }
      if (linkedBreedingId) {
        await tx.breedingRecord.update({
          where: { id: linkedBreedingId },
          data: { outcome: 'CONCEIVED' },
        });
      }

      // Automatically update mother's herd status based on condition & live delivery
      if (
        !['SOLD', 'DECEASED', 'CULLED', 'MISSING'].includes(mother.status)
      ) {
        const nextMotherStatus =
          input.motherCondition === 'DECEASED'
            ? GoatStatus.DECEASED
            : input.motherCondition === 'CRITICAL'
              ? GoatStatus.SICK
              : liveKidsCount > 0
                ? GoatStatus.LACTATING
                : GoatStatus.ACTIVE;

        await tx.goat.update({
          where: { id: mother.id },
          data: {
            status: nextMotherStatus,
            ...(nextMotherStatus === GoatStatus.DECEASED
              ? { deceasedAt: input.kiddingDate }
              : {}),
          },
        });
      }

      const settings = await tx.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { weaningAgeDays: true },
      });
      const weaningDueDate = new Date(input.kiddingDate);
      weaningDueDate.setUTCDate(
        weaningDueDate.getUTCDate() + (settings?.weaningAgeDays ?? 90)
      );

      for (const kidItem of input.kids) {
        const kidTagNumber = await allocateNextSequenceTagInTx(tx, 'KID');
        const birthStatus = kidItem.birthStatus as KidBirthStatus;

        let savedPhoto: { photoUrl: string; storageKey: string } | null = null;
        if (kidItem.photoDataUrl) {
          savedPhoto = await saveGoatPhotoDataUrl(
            kidTagNumber,
            kidItem.photoDataUrl
          );
        }

        const effectiveRequiresMonitoring =
          birthStatus === KidBirthStatus.ALIVE &&
          (kidItem.requiresMonitoring ||
            kidItem.healthCondition !== 'HEALTHY' ||
            (kidItem.birthWeightKg !== null &&
              kidItem.birthWeightKg < WEAK_KID_WEIGHT_THRESHOLD_KG) ||
            kidItem.nursingStatus === 'UNABLE_TO_NURSE');

        const effectiveNursingStatus =
          birthStatus === KidBirthStatus.STILLBORN
            ? 'NOT_APPLICABLE'
            : kidItem.fosterMotherId && kidItem.nursingStatus === 'NURSING_MOTHER'
              ? 'FOSTER_MOTHER'
              : kidItem.nursingStatus;

        let kidGoatId: string | null = null;
        if (birthStatus !== KidBirthStatus.STILLBORN) {
          const createdGoat = await tx.goat.create({
            data: {
              tagNumber: kidTagNumber,
              name: kidItem.name,
              primaryPhotoUrl: savedPhoto?.photoUrl ?? null,
              sex: kidItem.sex as GoatSex,
              breed: kidItem.breed || mother.breed,
              dateOfBirth: input.kiddingDate,
              isBirthDateEstimated: false,
              acquisitionDate: input.kiddingDate,
              acquisitionSource: AcquisitionSource.BORN_ON_FARM,
              initialWeightKg:
                kidItem.birthWeightKg !== null
                  ? new Prisma.Decimal(kidItem.birthWeightKg)
                  : null,
              status:
                birthStatus === KidBirthStatus.DIED_NEONATAL
                  ? GoatStatus.DECEASED
                  : kidItem.healthCondition === 'CRITICAL'
                    ? GoatStatus.SICK
                    : GoatStatus.ACTIVE,
              deceasedAt:
                birthStatus === KidBirthStatus.DIED_NEONATAL
                  ? input.kiddingDate
                  : null,
              penName: input.penName ?? mother.penName,
              motherId: mother.id, // Biological mother NEVER overwritten
              fatherId,
              fosterMotherId:
                birthStatus === KidBirthStatus.ALIVE
                  ? kidItem.fosterMotherId ?? null
                  : null,
              notes: kidItem.notes ?? input.notes,
            },
          });

          kidGoatId = createdGoat.id;

          if (savedPhoto) {
            await tx.goatPhoto.create({
              data: {
                goatId: createdGoat.id,
                photoUrl: savedPhoto.photoUrl,
                storageKey: savedPhoto.storageKey,
                caption: 'Newborn birth registration photograph',
                isPrimary: true,
                takenAt: input.kiddingDate,
                uploadedById: userId,
              },
            });
          }

          if (kidItem.birthWeightKg !== null && kidItem.birthWeightKg > 0) {
            await tx.weightRecord.create({
              data: {
                goatId: createdGoat.id,
                measuredAt: input.kiddingDate,
                weightKg: new Prisma.Decimal(kidItem.birthWeightKg),
                recordedById: userId,
                notes: 'Birth weight',
              },
            });
          }

          if (birthStatus === KidBirthStatus.ALIVE) {
            await tx.reminder.create({
              data: {
                title: `Weaning due for kid ${kidTagNumber}`,
                titleAm: `የግልገል ${kidTagNumber} ጡት መጣያ ጊዜ`,
                category: 'WEANING',
                priority: 'MEDIUM',
                dueDate: weaningDueDate,
                goatId: createdGoat.id,
                createdById: userId,
                sourceTable: 'birth_records',
                sourceRecordId: birthRecord.id,
              },
            });
          }
        }

        await tx.kidRecord.create({
          data: {
            birthRecordId: birthRecord.id,
            kidTagNumber,
            kidGoatId,
            fosterMotherId:
              birthStatus === KidBirthStatus.ALIVE
                ? kidItem.fosterMotherId ?? null
                : null,
            temporaryName: kidItem.name,
            photoUrl: savedPhoto?.photoUrl ?? null,
            sex: kidItem.sex as GoatSex,
            birthWeightKg:
              kidItem.birthWeightKg !== null
                ? new Prisma.Decimal(kidItem.birthWeightKg)
                : null,
            birthStatus,
            healthCondition: kidItem.healthCondition,
            requiresMonitoring: effectiveRequiresMonitoring,
            monitoringNotes: kidItem.monitoringNotes ?? null,
            nursingStatus: effectiveNursingStatus,
            colostrumGiven: kidItem.colostrumGiven,
            notes: kidItem.notes ?? null,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'BIRTH_RECORDED',
          entityType: 'BirthRecord',
          entityId: birthRecord.id,
          metadata: {
            motherTag: mother.tagNumber,
            birthType: derivedBirthType,
            totalKidsBorn,
            liveKidsCount,
            stillbornCount,
            motherCondition: input.motherCondition,
          } as Prisma.InputJsonValue,
        },
      });

      const full = await tx.birthRecord.findUniqueOrThrow({
        where: { id: birthRecord.id },
        include: BIRTH_RECORD_INCLUDE,
      });

      return computeBirthOverview({ births: [mapRowToSource(full)] }).births[0];
    });
  },

  async updatePostDelivery(id, input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.birthRecord.findUnique({
        where: { id },
        select: { id: true, motherId: true, liveKidsCount: true },
      });
      if (!existing) {
        throw notFound(`Birth record (${id}) not found`);
      }

      const updated = await tx.birthRecord.update({
        where: { id },
        data: {
          ...(input.motherCondition !== undefined
            ? { motherCondition: input.motherCondition }
            : {}),
          ...(input.motherPostDeliveryCheckDone !== undefined
            ? { motherPostDeliveryCheckDone: input.motherPostDeliveryCheckDone }
            : {}),
          ...(input.motherInsufficientMilk !== undefined
            ? { motherInsufficientMilk: input.motherInsufficientMilk }
            : {}),
          ...(input.postDeliveryNotes !== undefined
            ? { postDeliveryNotes: input.postDeliveryNotes }
            : {}),
          ...(input.complications !== undefined
            ? { complications: input.complications }
            : {}),
          ...(input.vetInvolved !== undefined
            ? { vetInvolved: input.vetInvolved }
            : {}),
          ...(input.vetName !== undefined ? { vetName: input.vetName } : {}),
        },
        include: BIRTH_RECORD_INCLUDE,
      });

      if (input.motherCondition !== undefined) {
        const mother = await tx.goat.findUnique({
          where: { id: existing.motherId },
          select: { status: true },
        });
        if (
          mother &&
          !['SOLD', 'DECEASED', 'CULLED', 'MISSING'].includes(mother.status)
        ) {
          if (input.motherCondition === 'CRITICAL') {
            await tx.goat.update({
              where: { id: existing.motherId },
              data: { status: GoatStatus.SICK },
            });
          } else if (
            mother.status === GoatStatus.SICK &&
            input.motherCondition === 'GOOD'
          ) {
            await tx.goat.update({
              where: { id: existing.motherId },
              data: {
                status:
                  existing.liveKidsCount > 0
                    ? GoatStatus.LACTATING
                    : GoatStatus.ACTIVE,
              },
            });
          }
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'BIRTH_POST_DELIVERY_UPDATED',
          entityType: 'BirthRecord',
          entityId: id,
          metadata: {
            motherCondition: updated.motherCondition,
            motherPostDeliveryCheckDone: updated.motherPostDeliveryCheckDone,
            motherInsufficientMilk: updated.motherInsufficientMilk,
          } as Prisma.InputJsonValue,
        },
      });

      return computeBirthOverview({
        births: [mapRowToSource(updated)],
      }).births[0];
    });
  },

  async updateKid(kidId, input, userId) {
    ensureDbReady();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.kidRecord.findUnique({
        where: { id: kidId },
        include: {
          birthRecord: { select: { id: true, motherId: true } },
        },
      });
      if (!existing) {
        throw notFound(`Kid record (${kidId}) not found`);
      }

      if (input.fosterMotherId) {
        const foster = await tx.goat.findUnique({
          where: { id: input.fosterMotherId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!foster) {
          throw notFound(`Foster mother (${input.fosterMotherId}) not found`);
        }
        if (foster.sex !== GoatSex.FEMALE) {
          throw badRequest(
            `Foster mother (${foster.tagNumber}) must be a registered FEMALE goat`
          );
        }
        if (existing.kidGoatId && existing.kidGoatId === input.fosterMotherId) {
          throw badRequest('A kid cannot be its own foster mother');
        }
      }

      const nextNursingStatus =
        input.nursingStatus ??
        (input.fosterMotherId !== undefined
          ? input.fosterMotherId
            ? 'FOSTER_MOTHER'
            : 'NURSING_MOTHER'
          : existing.nursingStatus);

      await tx.kidRecord.update({
        where: { id: kidId },
        data: {
          ...(input.healthCondition !== undefined
            ? { healthCondition: input.healthCondition }
            : {}),
          ...(input.requiresMonitoring !== undefined
            ? { requiresMonitoring: input.requiresMonitoring }
            : {}),
          ...(input.monitoringNotes !== undefined
            ? { monitoringNotes: input.monitoringNotes }
            : {}),
          nursingStatus: nextNursingStatus,
          ...(input.fosterMotherId !== undefined
            ? { fosterMotherId: input.fosterMotherId }
            : {}),
          ...(input.colostrumGiven !== undefined
            ? { colostrumGiven: input.colostrumGiven }
            : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
        },
      });

      // Synchronize fosterMotherId on live Goat row WITHOUT altering biological motherId
      if (input.fosterMotherId !== undefined && existing.kidGoatId) {
        await tx.goat.update({
          where: { id: existing.kidGoatId },
          data: { fosterMotherId: input.fosterMotherId },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'KID_NEWBORN_STATUS_UPDATED',
          entityType: 'KidRecord',
          entityId: kidId,
          metadata: {
            kidTagNumber: existing.kidTagNumber,
            fosterMotherId: input.fosterMotherId ?? existing.fosterMotherId,
            healthCondition: input.healthCondition ?? existing.healthCondition,
            nursingStatus: nextNursingStatus,
          } as Prisma.InputJsonValue,
        },
      });

      const parentBirth = await tx.birthRecord.findUniqueOrThrow({
        where: { id: existing.birthRecordId },
        include: BIRTH_RECORD_INCLUDE,
      });
      const mapped = computeBirthOverview({
        births: [mapRowToSource(parentBirth)],
      }).births[0];

      return mapped.kids.find((k) => k.id === kidId)!;
    });
  },
};
