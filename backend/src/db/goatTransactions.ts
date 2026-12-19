import {
  AcquisitionSource,
  BirthType,
  DeathCauseCategory,
  DeliveryType,
  GoatSex,
  GoatStatus,
  KidBirthStatus,
  PaymentMethod,
  Prisma,
} from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { badRequest, conflict, notFound } from '../utils/appError.js';

export function normalizeTagNumber(tag: string): string {
  const normalized = tag.trim().toUpperCase();
  if (!normalized) {
    throw badRequest('Goat identification number (tagNumber) cannot be empty');
  }
  return normalized;
}

/**
 * Verifies inside a transaction that proposed motherId/fatherId are valid,
 * compatible by sex (allowing UNKNOWN), distinct, non-self, and cycle-free.
 */
export async function assertValidLineage(
  tx: Prisma.TransactionClient,
  goatId: string | null,
  motherId?: string | null,
  fatherId?: string | null
): Promise<void> {
  if (goatId && (motherId === goatId || fatherId === goatId)) {
    throw badRequest('A goat cannot be its own mother or father');
  }

  if (motherId && fatherId && motherId === fatherId) {
    throw badRequest('Mother ID and Father ID cannot reference the same goat');
  }

  if (motherId) {
    const mother = await tx.goat.findUnique({
      where: { id: motherId },
      select: { id: true, sex: true, tagNumber: true },
    });
    if (!mother) {
      throw notFound(`Mother goat (${motherId}) does not exist`);
    }
    if (mother.sex !== GoatSex.FEMALE && mother.sex !== GoatSex.UNKNOWN) {
      throw badRequest(
        `Goat ${mother.tagNumber} has sex ${mother.sex} and cannot be assigned as a mother`
      );
    }
  }

  if (fatherId) {
    const father = await tx.goat.findUnique({
      where: { id: fatherId },
      select: { id: true, sex: true, tagNumber: true },
    });
    if (!father) {
      throw notFound(`Father goat (${fatherId}) does not exist`);
    }
    if (father.sex !== GoatSex.MALE && father.sex !== GoatSex.UNKNOWN) {
      throw badRequest(
        `Goat ${father.tagNumber} has sex ${father.sex} and cannot be assigned as a father`
      );
    }
  }

  // On update of an existing goat, walk all ancestors upward from proposed parents
  // to guarantee goatId does not appear anywhere above them (prevents multi-hop cycles).
  if (goatId && (motherId || fatherId)) {
    const queue: string[] = [];
    if (motherId) queue.push(motherId);
    if (fatherId) queue.push(fatherId);

    const visited = new Set<string>();
    while (queue.length > 0) {
      const batch = queue.splice(0, 50).filter((id) => !visited.has(id));
      if (batch.length === 0) continue;

      for (const id of batch) {
        if (id === goatId) {
          throw conflict(
            'Circular family relationship detected: a goat cannot descend from itself'
          );
        }
        visited.add(id);
      }

      const parents = await tx.goat.findMany({
        where: { id: { in: batch } },
        select: { motherId: true, fatherId: true },
      });

      for (const parent of parents) {
        if (parent.motherId === goatId || parent.fatherId === goatId) {
          throw conflict(
            'Circular family relationship detected: a goat cannot descend from itself'
          );
        }
        if (parent.motherId && !visited.has(parent.motherId)) {
          queue.push(parent.motherId);
        }
        if (parent.fatherId && !visited.has(parent.fatherId)) {
          queue.push(parent.fatherId);
        }
      }
    }
  }
}

export interface RegisterGoatInput {
  tagNumber: string;
  name?: string | null;
  primaryPhotoUrl?: string | null;
  sex?: GoatSex;
  breed?: string;
  dateOfBirth?: Date | null;
  isBirthDateEstimated?: boolean;
  acquisitionDate?: Date | null;
  acquisitionSource?: AcquisitionSource;
  acquisitionSourceDetail?: string | null;
  initialWeightKg?: number | null;
  status?: GoatStatus;
  penName?: string | null;
  motherId?: string | null;
  fatherId?: string | null;
  notes?: string | null;
  recordedByUserId?: string | null;
}

/**
 * Registers a goat along with optional primary photo, initial weight log, and audit trail atomically.
 */
export async function registerGoatTransaction(input: RegisterGoatInput) {
  const normalizedTag = normalizeTagNumber(input.tagNumber);

  return prisma.$transaction(async (tx) => {
    const existingTag = await tx.goat.findFirst({
      where: {
        tagNumber: {
          equals: normalizedTag,
          mode: 'insensitive',
        },
      },
      select: { id: true },
    });
    if (existingTag) {
      throw conflict(`Goat identification number ${normalizedTag} already exists`);
    }

    await assertValidLineage(tx, null, input.motherId, input.fatherId);

    const goat = await tx.goat.create({
      data: {
        tagNumber: normalizedTag,
        name: input.name?.trim() || null,
        primaryPhotoUrl: input.primaryPhotoUrl || null,
        sex: input.sex ?? GoatSex.UNKNOWN,
        breed: input.breed?.trim() || 'Unknown',
        dateOfBirth: input.dateOfBirth ?? null,
        isBirthDateEstimated: input.isBirthDateEstimated ?? false,
        acquisitionDate: input.acquisitionDate ?? null,
        acquisitionSource: input.acquisitionSource ?? AcquisitionSource.BORN_ON_FARM,
        acquisitionSourceDetail: input.acquisitionSourceDetail?.trim() || null,
        initialWeightKg:
          input.initialWeightKg !== undefined && input.initialWeightKg !== null
            ? new Prisma.Decimal(input.initialWeightKg)
            : null,
        status: input.status ?? GoatStatus.ACTIVE,
        penName: input.penName?.trim() || null,
        motherId: input.motherId ?? null,
        fatherId: input.fatherId ?? null,
        notes: input.notes?.trim() || null,
      },
    });

    if (input.primaryPhotoUrl) {
      await tx.goatPhoto.create({
        data: {
          goatId: goat.id,
          photoUrl: input.primaryPhotoUrl,
          isPrimary: true,
          uploadedById: input.recordedByUserId ?? null,
        },
      });
    }

    if (
      input.initialWeightKg !== undefined &&
      input.initialWeightKg !== null &&
      input.initialWeightKg > 0
    ) {
      await tx.weightRecord.create({
        data: {
          goatId: goat.id,
          measuredAt: input.acquisitionDate ?? input.dateOfBirth ?? new Date(),
          weightKg: new Prisma.Decimal(input.initialWeightKg),
          recordedById: input.recordedByUserId ?? null,
          notes: 'Initial weight recorded on registration',
        },
      });
    }

    await tx.auditLog.create({
      data: {
        userId: input.recordedByUserId ?? null,
        action: 'GOAT_REGISTERED',
        entityType: 'Goat',
        entityId: goat.id,
        metadata: { tagNumber: goat.tagNumber },
      },
    });

    return goat;
  });
}

/**
 * Safely updates a goat's motherId / fatherId inside a transaction after cycle validation.
 */
export async function updateGoatLineageTransaction(params: {
  goatId: string;
  motherId?: string | null;
  fatherId?: string | null;
  updatedByUserId?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.goat.findUnique({
      where: { id: params.goatId },
      select: { id: true, motherId: true, fatherId: true, tagNumber: true },
    });
    if (!existing) {
      throw notFound(`Goat (${params.goatId}) not found`);
    }

    const nextMotherId =
      params.motherId !== undefined ? params.motherId : existing.motherId;
    const nextFatherId =
      params.fatherId !== undefined ? params.fatherId : existing.fatherId;

    await assertValidLineage(tx, existing.id, nextMotherId, nextFatherId);

    const updated = await tx.goat.update({
      where: { id: existing.id },
      data: {
        motherId: nextMotherId,
        fatherId: nextFatherId,
      },
    });

    await tx.auditLog.create({
      data: {
        userId: params.updatedByUserId ?? null,
        action: 'GOAT_LINEAGE_UPDATED',
        entityType: 'Goat',
        entityId: updated.id,
        metadata: {
          tagNumber: updated.tagNumber,
          motherId: nextMotherId,
          fatherId: nextFatherId,
        },
      },
    });

    return updated;
  });
}

export interface KidBirthItemInput {
  kidTagNumber: string;
  temporaryName?: string | null;
  sex?: GoatSex;
  breed?: string;
  birthWeightKg?: number | null;
  birthStatus?: KidBirthStatus;
  colostrumGiven?: boolean;
  penName?: string | null;
  notes?: string | null;
}

export interface RecordBirthInput {
  motherId: string;
  fatherId?: string | null;
  breedingRecordId?: string | null;
  pregnancyRecordId?: string | null;
  kiddingDate: Date;
  deliveryType?: DeliveryType;
  attendedById?: string | null;
  complications?: string | null;
  notes?: string | null;
  kids: KidBirthItemInput[];
}

function inferBirthType(count: number): BirthType {
  if (count === 1) return BirthType.SINGLE;
  if (count === 2) return BirthType.TWINS;
  if (count === 3) return BirthType.TRIPLETS;
  if (count === 4) return BirthType.QUADRUPLETS;
  return BirthType.OTHER;
}

/**
 * Records a kidding event, updates breeding/pregnancy records, registers live kids as Goat records
 * with mother/father linkage, and creates weaning reminders inside one atomic transaction.
 */
export async function recordBirthTransaction(input: RecordBirthInput) {
  if (input.kids.length === 0) {
    throw badRequest('At least one kid record is required for a birth event');
  }

  return prisma.$transaction(async (tx) => {
    await assertValidLineage(tx, null, input.motherId, input.fatherId);

    const mother = await tx.goat.findUniqueOrThrow({
      where: { id: input.motherId },
      select: { id: true, breed: true, penName: true, tagNumber: true },
    });

    const totalKidsBorn = input.kids.length;
    const stillbornCount = input.kids.filter(
      (k) => k.birthStatus === KidBirthStatus.STILLBORN
    ).length;
    const liveKidsCount = totalKidsBorn - stillbornCount;

    if (input.breedingRecordId) {
      await tx.breedingRecord.update({
        where: { id: input.breedingRecordId },
        data: { outcome: 'CONCEIVED' },
      });
    }

    if (input.pregnancyRecordId) {
      await tx.pregnancyRecord.update({
        where: { id: input.pregnancyRecordId },
        data: { status: 'COMPLETED' },
      });
    }

    await tx.goat.update({
      where: { id: input.motherId },
      data: {
        status: liveKidsCount > 0 ? GoatStatus.LACTATING : GoatStatus.ACTIVE,
      },
    });

    const birthRecord = await tx.birthRecord.create({
      data: {
        motherId: input.motherId,
        fatherId: input.fatherId ?? null,
        breedingRecordId: input.breedingRecordId ?? null,
        pregnancyRecordId: input.pregnancyRecordId ?? null,
        kiddingDate: input.kiddingDate,
        birthType: inferBirthType(totalKidsBorn),
        deliveryType: input.deliveryType ?? DeliveryType.NORMAL,
        totalKidsBorn,
        liveKidsCount,
        stillbornCount,
        attendedById: input.attendedById ?? null,
        complications: input.complications?.trim() || null,
        notes: input.notes?.trim() || null,
      },
    });

    const settings = await tx.farmSetting.findUnique({
      where: { id: 'primary' },
      select: { weaningAgeDays: true },
    });
    const weaningDays = settings?.weaningAgeDays ?? 90;
    const weaningDueDate = new Date(input.kiddingDate);
    weaningDueDate.setUTCDate(weaningDueDate.getUTCDate() + weaningDays);

    const createdKids = [];
    for (const kidInput of input.kids) {
      const normalizedKidTag = normalizeTagNumber(kidInput.kidTagNumber);
      const status = kidInput.birthStatus ?? KidBirthStatus.ALIVE;

      let kidGoatId: string | null = null;
      if (status !== KidBirthStatus.STILLBORN) {
        const kidGoat = await tx.goat.create({
          data: {
            tagNumber: normalizedKidTag,
            name: kidInput.temporaryName?.trim() || null,
            sex: kidInput.sex ?? GoatSex.UNKNOWN,
            breed: kidInput.breed?.trim() || mother.breed,
            dateOfBirth: input.kiddingDate,
            isBirthDateEstimated: false,
            acquisitionDate: input.kiddingDate,
            acquisitionSource: AcquisitionSource.BORN_ON_FARM,
            initialWeightKg:
              kidInput.birthWeightKg !== undefined && kidInput.birthWeightKg !== null
                ? new Prisma.Decimal(kidInput.birthWeightKg)
                : null,
            status:
              status === KidBirthStatus.DIED_NEONATAL
                ? GoatStatus.DECEASED
                : GoatStatus.ACTIVE,
            deceasedAt:
              status === KidBirthStatus.DIED_NEONATAL ? input.kiddingDate : null,
            penName: kidInput.penName?.trim() || mother.penName,
            motherId: input.motherId,
            fatherId: input.fatherId ?? null,
          },
        });
        kidGoatId = kidGoat.id;

        if (
          kidInput.birthWeightKg !== undefined &&
          kidInput.birthWeightKg !== null &&
          kidInput.birthWeightKg > 0
        ) {
          await tx.weightRecord.create({
            data: {
              goatId: kidGoat.id,
              measuredAt: input.kiddingDate,
              weightKg: new Prisma.Decimal(kidInput.birthWeightKg),
              recordedById: input.attendedById ?? null,
              notes: 'Birth weight',
            },
          });
        }

        if (status === KidBirthStatus.ALIVE) {
          await tx.reminder.create({
            data: {
              title: `Weaning due for kid ${normalizedKidTag}`,
              titleAm: `የግልገል ${normalizedKidTag} ጡት መጣያ ጊዜ`,
              category: 'WEANING',
              priority: 'MEDIUM',
              dueDate: weaningDueDate,
              goatId: kidGoat.id,
              createdById: input.attendedById ?? null,
              sourceTable: 'birth_records',
              sourceRecordId: birthRecord.id,
            },
          });
        }
      }

      const kidRecord = await tx.kidRecord.create({
        data: {
          birthRecordId: birthRecord.id,
          kidTagNumber: normalizedKidTag,
          kidGoatId,
          temporaryName: kidInput.temporaryName?.trim() || null,
          sex: kidInput.sex ?? GoatSex.UNKNOWN,
          birthWeightKg:
            kidInput.birthWeightKg !== undefined && kidInput.birthWeightKg !== null
              ? new Prisma.Decimal(kidInput.birthWeightKg)
              : null,
          birthStatus: status,
          colostrumGiven: kidInput.colostrumGiven ?? false,
          notes: kidInput.notes?.trim() || null,
        },
      });

      createdKids.push(kidRecord);
    }

    await tx.auditLog.create({
      data: {
        userId: input.attendedById ?? null,
        action: 'BIRTH_RECORDED',
        entityType: 'BirthRecord',
        entityId: birthRecord.id,
        metadata: {
          motherTag: mother.tagNumber,
          totalKidsBorn,
          liveKidsCount,
          stillbornCount,
        },
      },
    });

    return { birthRecord, kids: createdKids };
  });
}

/**
 * Records goat mortality while preserving the Goat row and all historical records.
 */
export async function recordDeathTransaction(params: {
  goatId: string;
  deathDate: Date;
  causeCategory?: DeathCauseCategory;
  causeDetail?: string | null;
  necropsyPerformed?: boolean;
  necropsyFindings?: string | null;
  disposalMethod?: string | null;
  estimatedLossEtb?: number | null;
  recordedById?: string | null;
  notes?: string | null;
}) {
  return prisma.$transaction(async (tx) => {
    const goat = await tx.goat.findUnique({
      where: { id: params.goatId },
      select: { id: true, tagNumber: true, status: true },
    });
    if (!goat) {
      throw notFound(`Goat (${params.goatId}) not found`);
    }

    const deathRecord = await tx.deathRecord.create({
      data: {
        goatId: goat.id,
        deathDate: params.deathDate,
        causeCategory: params.causeCategory ?? DeathCauseCategory.UNKNOWN,
        causeDetail: params.causeDetail?.trim() || null,
        necropsyPerformed: params.necropsyPerformed ?? false,
        necropsyFindings: params.necropsyFindings?.trim() || null,
        disposalMethod: params.disposalMethod?.trim() || null,
        estimatedLossEtb:
          params.estimatedLossEtb !== undefined && params.estimatedLossEtb !== null
            ? new Prisma.Decimal(params.estimatedLossEtb)
            : null,
        recordedById: params.recordedById ?? null,
        notes: params.notes?.trim() || null,
      },
    });

    await tx.goat.update({
      where: { id: goat.id },
      data: {
        status: GoatStatus.DECEASED,
        deceasedAt: params.deathDate,
      },
    });

    await tx.reminder.updateMany({
      where: {
        goatId: goat.id,
        status: { in: ['PENDING', 'OVERDUE'] },
      },
      data: { status: 'DISMISSED' },
    });

    await tx.auditLog.create({
      data: {
        userId: params.recordedById ?? null,
        action: 'GOAT_DEATH_RECORDED',
        entityType: 'DeathRecord',
        entityId: deathRecord.id,
        metadata: { tagNumber: goat.tagNumber, deathDate: params.deathDate },
      },
    });

    return deathRecord;
  });
}

/**
 * Records a goat sale transaction and transitions Goat.status to SOLD without deleting historical records.
 */
export async function recordSaleTransaction(params: {
  goatId: string;
  saleDate: Date;
  saleAmountEtb: number;
  category?: 'GOAT_SALE' | 'KID_SALE';
  buyerName?: string | null;
  paymentMethod?: PaymentMethod;
  referenceNumber?: string | null;
  recordedById?: string | null;
  notes?: string | null;
}) {
  if (params.saleAmountEtb <= 0) {
    throw badRequest('Sale amount must be greater than zero');
  }

  return prisma.$transaction(async (tx) => {
    const goat = await tx.goat.findUnique({
      where: { id: params.goatId },
      select: { id: true, tagNumber: true, status: true },
    });
    if (!goat) {
      throw notFound(`Goat (${params.goatId}) not found`);
    }
    if (goat.status === GoatStatus.DECEASED) {
      throw conflict(`Goat ${goat.tagNumber} is marked DECEASED and cannot be sold`);
    }
    if (goat.status === GoatStatus.SOLD) {
      throw conflict(`Goat ${goat.tagNumber} is already marked SOLD`);
    }

    const transaction = await tx.financialTransaction.create({
      data: {
        transactionDate: params.saleDate,
        type: 'INCOME',
        category: params.category ?? 'GOAT_SALE',
        classification: 'OPERATING_INCOME',
        amountEtb: new Prisma.Decimal(params.saleAmountEtb),
        currency: 'ETB',
        paymentMethod: params.paymentMethod ?? PaymentMethod.CASH,
        referenceNumber: params.referenceNumber?.trim() || null,
        counterparty: params.buyerName?.trim() || null,
        goatId: goat.id,
        recordedById: params.recordedById ?? null,
        description: `Sale of goat ${goat.tagNumber}`,
        notes: params.notes?.trim() || null,
      },
    });

    await tx.goat.update({
      where: { id: goat.id },
      data: {
        status: GoatStatus.SOLD,
        soldAt: params.saleDate,
      },
    });

    await tx.reminder.updateMany({
      where: {
        goatId: goat.id,
        status: { in: ['PENDING', 'OVERDUE'] },
      },
      data: { status: 'DISMISSED' },
    });

    await tx.auditLog.create({
      data: {
        userId: params.recordedById ?? null,
        action: 'GOAT_SOLD',
        entityType: 'FinancialTransaction',
        entityId: transaction.id,
        metadata: {
          tagNumber: goat.tagNumber,
          amountEtb: params.saleAmountEtb,
        },
      },
    });

    return transaction;
  });
}
