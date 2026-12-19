import {
  AcquisitionSource,
  BirthType,
  DeliveryType,
  GoatSex,
  GoatStatus,
  KidBirthStatus,
  Prisma,
  type UserRole,
} from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { hasPermission } from '../../config/rbac.js';
import { assertValidLineage } from '../../db/goatTransactions.js';
import { AppError, badRequest, notFound } from '../../utils/appError.js';
import {
  deleteStoredGoatPhoto,
  saveGoatPhotoDataUrl,
} from '../../utils/uploads.js';
import type {
  CreateGoatInput,
  ListGoatsQuery,
  RegisterNewbornKidInput,
  ReplaceGoatPhotoInput,
  UpdateGoatInput,
  UploadGoatPhotoInput,
} from './goats.schema.js';
import type {
  GoatParentRefDto,
  GoatProfileDto,
  GoatSummaryDto,
} from './goats.types.js';

const MS_PER_DAY = 86_400_000;

export function formatSequentialTag(prefix: string, seq: number): string {
  return `${prefix.toUpperCase()}-${String(seq).padStart(4, '0')}`;
}

export function formatSequentialGoatId(seq: number): string {
  return formatSequentialTag('GOAT', seq);
}

export function formatSequentialKidId(seq: number): string {
  return formatSequentialTag('KID', seq);
}

export function extractSequentialTagNumber(
  tagNumber: string,
  prefix = 'GOAT'
): number | null {
  const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`^${escaped}-(\\d+)$`, 'i').exec(tagNumber.trim());
  if (!match) return null;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

export function extractGoatIdNumber(tagNumber: string): number | null {
  return extractSequentialTagNumber(tagNumber, 'GOAT');
}

export function calculateAgeSummary(
  dateOfBirth: Date | null,
  asOf: Date = new Date()
): { ageDisplay: string; ageMonths: number | null } {
  if (!dateOfBirth) {
    return { ageDisplay: 'Unknown', ageMonths: null };
  }

  const dobMs = dateOfBirth.getTime();
  const nowMs = asOf.getTime();
  if (dobMs > nowMs) {
    return { ageDisplay: '0d', ageMonths: 0 };
  }

  const totalDays = Math.floor((nowMs - dobMs) / MS_PER_DAY);
  if (totalDays < 30) {
    return { ageDisplay: `${totalDays}d`, ageMonths: 0 };
  }

  const totalMonths = Math.floor(totalDays / 30.4375);
  if (totalMonths < 12) {
    return { ageDisplay: `${totalMonths}m`, ageMonths: totalMonths };
  }

  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  return {
    ageDisplay: remMonths > 0 ? `${years}y ${remMonths}m` : `${years}y`,
    ageMonths: totalMonths,
  };
}

function toIsoDate(d: Date | null | undefined): string | null {
  if (!d) return null;
  return d.toISOString().slice(0, 10);
}

function toNum(d: Prisma.Decimal | number | null | undefined): number | null {
  if (d === null || d === undefined) return null;
  return Number(d);
}

function escapeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function ensureGoatsDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export async function getHighestExistingSequence(
  tx: Prisma.TransactionClient | typeof prisma,
  seqId: 'GOAT' | 'KID' = 'GOAT'
): Promise<number> {
  const prefix = seqId;
  const [seqRow, matchingGoats, matchingKids] = await Promise.all([
    tx.goatIdSequence.findUnique({ where: { id: seqId } }),
    tx.goat.findMany({
      where: { tagNumber: { startsWith: `${prefix}-`, mode: 'insensitive' } },
      select: { tagNumber: true },
    }),
    tx.kidRecord.findMany({
      where: { kidTagNumber: { startsWith: `${prefix}-`, mode: 'insensitive' } },
      select: { kidTagNumber: true },
    }),
  ]);

  let maxVal = seqRow?.lastValue ?? 0;
  for (const row of matchingGoats) {
    const n = extractSequentialTagNumber(row.tagNumber, prefix);
    if (n !== null && n > maxVal) maxVal = n;
  }
  for (const row of matchingKids) {
    const n = extractSequentialTagNumber(row.kidTagNumber, prefix);
    if (n !== null && n > maxVal) maxVal = n;
  }
  return maxVal;
}

export async function getHighestExistingGoatSequence(
  tx: Prisma.TransactionClient | typeof prisma
): Promise<number> {
  return getHighestExistingSequence(tx, 'GOAT');
}

export async function allocateNextSequenceTagInTx(
  tx: Prisma.TransactionClient,
  seqId: 'GOAT' | 'KID'
): Promise<string> {
  const prefix = seqId;
  await tx.goatIdSequence.upsert({
    where: { id: seqId },
    update: {},
    create: { id: seqId, prefix, lastValue: 0 },
  });

  if (seqId === 'GOAT') {
    await tx.$queryRaw`SELECT "id" FROM "goat_id_sequences" WHERE "id" = 'GOAT' FOR UPDATE`;
  } else {
    await tx.$queryRaw`SELECT "id" FROM "goat_id_sequences" WHERE "id" = 'KID' FOR UPDATE`;
  }

  let candidateNum = (await getHighestExistingSequence(tx, seqId)) + 1;
  let candidateTag = formatSequentialTag(prefix, candidateNum);

  while (true) {
    const [existingGoat, existingKid] = await Promise.all([
      tx.goat.findFirst({
        where: { tagNumber: { equals: candidateTag, mode: 'insensitive' } },
        select: { id: true },
      }),
      tx.kidRecord.findFirst({
        where: { kidTagNumber: { equals: candidateTag, mode: 'insensitive' } },
        select: { id: true },
      }),
    ]);

    if (!existingGoat && !existingKid) {
      break;
    }
    candidateNum += 1;
    candidateTag = formatSequentialTag(prefix, candidateNum);
  }

  await tx.goatIdSequence.update({
    where: { id: seqId },
    data: { lastValue: candidateNum },
  });

  return candidateTag;
}

export async function allocateNextGoatTagInTx(
  tx: Prisma.TransactionClient
): Promise<string> {
  return allocateNextSequenceTagInTx(tx, 'GOAT');
}

type GoatListRow = Prisma.GoatGetPayload<{
  include: {
    mother: { select: { id: true; tagNumber: true; name: true } };
    father: { select: { id: true; tagNumber: true; name: true } };
    fosterMother: { select: { id: true; tagNumber: true; name: true } };
    weightRecords: {
      orderBy: { measuredAt: 'desc' };
      take: 1;
      select: { weightKg: true };
    };
  };
}>;

function mapGoatRowToSummary(row: GoatListRow): GoatSummaryDto {
  const { ageDisplay, ageMonths } = calculateAgeSummary(row.dateOfBirth);
  const latestWeight = row.weightRecords[0]
    ? toNum(row.weightRecords[0].weightKg)
    : null;
  const initialWeight = toNum(row.initialWeightKg);

  return {
    id: row.id,
    tagNumber: row.tagNumber,
    name: row.name,
    primaryPhotoUrl: row.primaryPhotoUrl,
    sex: row.sex,
    breed: row.breed,
    dateOfBirth: toIsoDate(row.dateOfBirth),
    isBirthDateEstimated: row.isBirthDateEstimated,
    ageDisplay,
    ageMonths,
    acquisitionDate: toIsoDate(row.acquisitionDate),
    acquisitionSource: row.acquisitionSource,
    acquisitionSourceDetail: row.acquisitionSourceDetail,
    acquisitionPriceEtb: toNum(row.acquisitionPriceEtb),
    initialWeightKg: initialWeight,
    currentWeightKg: latestWeight ?? initialWeight,
    status: row.status,
    penName: row.penName,
    motherId: row.motherId,
    motherTagNumber: row.mother?.tagNumber ?? null,
    motherName: row.mother?.name ?? null,
    fatherId: row.fatherId,
    fatherTagNumber: row.father?.tagNumber ?? null,
    fatherName: row.father?.name ?? null,
    fosterMotherId: row.fosterMotherId,
    fosterMotherTagNumber: row.fosterMother?.tagNumber ?? null,
    fosterMotherName: row.fosterMother?.name ?? null,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function buildGoatWhere(query: ListGoatsQuery): Prisma.GoatWhereInput {
  const filters: Prisma.GoatWhereInput[] = [];

  if (query.status !== 'ALL') {
    filters.push({ status: query.status as GoatStatus });
  } else if (!query.includeArchived) {
    filters.push({
      status: {
        notIn: [
          GoatStatus.SOLD,
          GoatStatus.DECEASED,
          GoatStatus.CULLED,
          GoatStatus.MISSING,
        ],
      },
    });
  }

  if (query.sex !== 'ALL') {
    filters.push({ sex: query.sex as GoatSex });
  }

  if (query.breed && query.breed !== 'ALL') {
    filters.push({ breed: { equals: query.breed, mode: 'insensitive' } });
  }

  if (query.penName && query.penName !== 'ALL') {
    filters.push({ penName: { equals: query.penName, mode: 'insensitive' } });
  }

  if (query.search && query.search.trim().length > 0) {
    const term = query.search.trim();
    filters.push({
      OR: [
        { tagNumber: { contains: term, mode: 'insensitive' } },
        { name: { contains: term, mode: 'insensitive' } },
        { breed: { contains: term, mode: 'insensitive' } },
        { penName: { contains: term, mode: 'insensitive' } },
        { notes: { contains: term, mode: 'insensitive' } },
      ],
    });
  }

  return filters.length > 0 ? { AND: filters } : {};
}

export interface GoatServiceDeps {
  ensureReady: () => void;
  getNextTagPreview: () => Promise<string>;
  getNextKidTagPreview: () => Promise<string>;
  listGoats: (query: ListGoatsQuery) => Promise<{
    items: GoatSummaryDto[];
    pagination: {
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    };
    facets: {
      breeds: string[];
      pens: string[];
    };
  }>;
  exportCsv: (query: ListGoatsQuery) => Promise<string>;
  getParentOptions: (excludeGoatId?: string) => Promise<{
    does: GoatParentRefDto[];
    bucks: GoatParentRefDto[];
  }>;
  registerGoat: (
    input: CreateGoatInput,
    userId: string
  ) => Promise<GoatSummaryDto>;
  registerNewbornKid: (
    input: RegisterNewbornKidInput,
    userId: string
  ) => Promise<{
    birthRecordId: string;
    motherId: string;
    kids: Array<{
      kidRecordId: string;
      kidTagNumber: string;
      birthStatus: string;
      goat: GoatSummaryDto | null;
    }>;
  }>;
  assignFosterMother: (
    id: string,
    fosterMotherId: string | null,
    userId: string
  ) => Promise<GoatSummaryDto>;
  getGoatProfile: (id: string, role: UserRole) => Promise<GoatProfileDto>;
  updateGoat: (
    id: string,
    input: UpdateGoatInput,
    userId: string
  ) => Promise<GoatSummaryDto>;
  uploadGoatPhoto: (
    id: string,
    input: UploadGoatPhotoInput,
    userId: string
  ) => Promise<GoatProfileDto['photos'][number]>;
  replaceGoatPhoto: (
    id: string,
    photoId: string,
    input: ReplaceGoatPhotoInput,
    userId: string
  ) => Promise<GoatProfileDto['photos'][number]>;
  deleteGoatPhoto: (
    id: string,
    photoId: string,
    userId: string
  ) => Promise<void>;
  setPrimaryPhoto: (
    id: string,
    photoId: string,
    userId: string
  ) => Promise<void>;
}

export const prismaGoatsService: GoatServiceDeps = {
  ensureReady: ensureGoatsDbReady,

  async getNextTagPreview() {
    ensureGoatsDbReady();
    const highest = await getHighestExistingSequence(prisma, 'GOAT');
    return formatSequentialGoatId(highest + 1);
  },

  async getNextKidTagPreview() {
    ensureGoatsDbReady();
    const highest = await getHighestExistingSequence(prisma, 'KID');
    return formatSequentialKidId(highest + 1);
  },

  async listGoats(query) {
    ensureGoatsDbReady();
    const where = buildGoatWhere(query);

    const [allMatched, distinctBreeds, distinctPens] = await Promise.all([
      prisma.goat.findMany({
        where,
        include: {
          mother: { select: { id: true, tagNumber: true, name: true } },
          father: { select: { id: true, tagNumber: true, name: true } },
          fosterMother: { select: { id: true, tagNumber: true, name: true } },
          weightRecords: {
            orderBy: { measuredAt: 'desc' },
            take: 1,
            select: { weightKg: true },
          },
        },
        orderBy:
          query.sortBy === 'currentWeight'
            ? { createdAt: 'desc' }
            : { [query.sortBy]: query.sortOrder },
      }),
      prisma.goat.findMany({
        distinct: ['breed'],
        select: { breed: true },
        orderBy: { breed: 'asc' },
      }),
      prisma.goat.findMany({
        where: { penName: { not: null } },
        distinct: ['penName'],
        select: { penName: true },
        orderBy: { penName: 'asc' },
      }),
    ]);

    const mapped = allMatched.map(mapGoatRowToSummary);

    if (query.sortBy === 'currentWeight') {
      mapped.sort((a, b) => {
        const wa = a.currentWeightKg ?? -1;
        const wb = b.currentWeightKg ?? -1;
        return query.sortOrder === 'asc' ? wa - wb : wb - wa;
      });
    }

    const total = mapped.length;
    const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
    const safePage = Math.min(query.page, totalPages);
    const start = (safePage - 1) * query.pageSize;
    const items = mapped.slice(start, start + query.pageSize);

    return {
      items,
      pagination: {
        page: safePage,
        pageSize: query.pageSize,
        total,
        totalPages,
      },
      facets: {
        breeds: distinctBreeds.map((b) => b.breed).filter(Boolean),
        pens: distinctPens
          .map((p) => p.penName)
          .filter((p): p is string => Boolean(p)),
      },
    };
  },

  async exportCsv(query) {
    ensureGoatsDbReady();
    const res = await this.listGoats({
      ...query,
      page: 1,
      pageSize: 10000,
    });

    const headers = [
      'Goat ID',
      'Name',
      'Sex',
      'Breed',
      'Date of Birth',
      'Age',
      'Acquisition Date',
      'Acquisition Source',
      'Acquisition Price (ETB)',
      'Initial Weight (kg)',
      'Current Weight (kg)',
      'Status',
      'Pen',
      'Mother ID',
      'Father ID',
    ];

    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...res.items.map((g) =>
        [
          g.tagNumber,
          g.name ?? '',
          g.sex,
          g.breed,
          g.dateOfBirth ?? '',
          g.ageDisplay,
          g.acquisitionDate ?? '',
          g.acquisitionSource,
          g.acquisitionPriceEtb ?? '',
          g.initialWeightKg ?? '',
          g.currentWeightKg ?? '',
          g.status,
          g.penName ?? '',
          g.motherTagNumber ?? '',
          g.fatherTagNumber ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];

    return `\uFEFF${lines.join('\r\n')}`;
  },

  async getParentOptions(excludeGoatId) {
    ensureGoatsDbReady();
    const goats = await prisma.goat.findMany({
      where: excludeGoatId ? { id: { not: excludeGoatId } } : undefined,
      select: {
        id: true,
        tagNumber: true,
        name: true,
        sex: true,
        breed: true,
        status: true,
        primaryPhotoUrl: true,
      },
      orderBy: { tagNumber: 'asc' },
    });

    return {
      does: goats.filter(
        (g) => g.sex === GoatSex.FEMALE || g.sex === GoatSex.UNKNOWN
      ),
      bucks: goats.filter(
        (g) => g.sex === GoatSex.MALE || g.sex === GoatSex.UNKNOWN
      ),
    };
  },

  async registerGoat(input, userId) {
    ensureGoatsDbReady();

    return prisma.$transaction(async (tx) => {
      const assignedTag = await allocateNextGoatTagInTx(tx);

      await assertValidLineage(tx, null, input.motherId, input.fatherId);

      let savedPhoto: { photoUrl: string; storageKey: string } | null = null;
      if (input.primaryPhotoDataUrl) {
        savedPhoto = await saveGoatPhotoDataUrl(
          assignedTag,
          input.primaryPhotoDataUrl
        );
      }

      const soldAt =
        input.status === 'SOLD' ? (input.acquisitionDate ?? new Date()) : null;
      const deceasedAt =
        input.status === 'DECEASED'
          ? (input.acquisitionDate ?? new Date())
          : null;

      const created = await tx.goat.create({
        data: {
          tagNumber: assignedTag,
          name: input.name,
          primaryPhotoUrl: savedPhoto?.photoUrl ?? null,
          sex: input.sex as GoatSex,
          breed: input.breed,
          dateOfBirth: input.dateOfBirth,
          isBirthDateEstimated: input.isBirthDateEstimated,
          acquisitionDate: input.acquisitionDate,
          acquisitionSource: input.acquisitionSource as AcquisitionSource,
          acquisitionSourceDetail: input.acquisitionSourceDetail,
          acquisitionPriceEtb:
            input.acquisitionPriceEtb !== null
              ? new Prisma.Decimal(input.acquisitionPriceEtb)
              : null,
          initialWeightKg:
            input.initialWeightKg !== null
              ? new Prisma.Decimal(input.initialWeightKg)
              : null,
          status: input.status as GoatStatus,
          penName: input.penName,
          motherId: input.motherId,
          fatherId: input.fatherId,
          soldAt,
          deceasedAt,
          notes: input.notes,
        },
        include: {
          mother: { select: { id: true, tagNumber: true, name: true } },
          father: { select: { id: true, tagNumber: true, name: true } },
          fosterMother: { select: { id: true, tagNumber: true, name: true } },
          weightRecords: {
            orderBy: { measuredAt: 'desc' },
            take: 1,
            select: { weightKg: true },
          },
        },
      });

      if (savedPhoto) {
        await tx.goatPhoto.create({
          data: {
            goatId: created.id,
            photoUrl: savedPhoto.photoUrl,
            storageKey: savedPhoto.storageKey,
            caption: 'Primary registration photograph',
            isPrimary: true,
            uploadedById: userId,
          },
        });
      }

      if (input.initialWeightKg !== null && input.initialWeightKg > 0) {
        await tx.weightRecord.create({
          data: {
            goatId: created.id,
            measuredAt: input.acquisitionDate ?? input.dateOfBirth ?? new Date(),
            weightKg: new Prisma.Decimal(input.initialWeightKg),
            recordedById: userId,
            notes: 'Initial weight on registration',
          },
        });
      }

      if (
        input.acquisitionPriceEtb !== null &&
        input.acquisitionPriceEtb > 0
      ) {
        await tx.financialTransaction.create({
          data: {
            transactionDate: input.acquisitionDate ?? new Date(),
            type: 'EXPENSE',
            category: 'GOAT_PURCHASE',
            classification: 'INVESTMENT',
            amountEtb: new Prisma.Decimal(input.acquisitionPriceEtb),
            currency: 'ETB',
            goatId: created.id,
            counterparty: input.acquisitionSourceDetail ?? undefined,
            recordedById: userId,
            description: `Acquisition cost for ${created.tagNumber}${created.name ? ` (${created.name})` : ''}`,
          },
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_REGISTERED',
          entityType: 'Goat',
          entityId: created.id,
          metadata: {
            tagNumber: created.tagNumber,
            breed: created.breed,
            sex: created.sex,
          },
        },
      });

      return mapGoatRowToSummary(created);
       }, {
      maxWait: 10000,
      timeout: 30000,
    });
  },

  async registerNewbornKid(input, userId) {
    ensureGoatsDbReady();

    return prisma.$transaction(async (tx) => {
      const mother = await tx.goat.findUnique({
        where: { id: input.motherId },
        select: { id: true, tagNumber: true, sex: true, breed: true, penName: true },
      });
      if (!mother) {
        throw notFound(`Biological mother goat (${input.motherId}) not found`);
      }
      if (mother.sex !== GoatSex.FEMALE) {
        throw badRequest(
          `Goat ${mother.tagNumber} has sex ${mother.sex}; biological mother must be a registered FEMALE goat`
        );
      }

      if (input.fatherId) {
        if (input.fatherId === input.motherId) {
          throw badRequest('Mother and Father cannot be the same goat');
        }
        const father = await tx.goat.findUnique({
          where: { id: input.fatherId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!father) {
          throw notFound(`Father goat (${input.fatherId}) not found`);
        }
        if (father.sex !== GoatSex.MALE) {
          throw badRequest(
            `Goat ${father.tagNumber} has sex ${father.sex}; father must be a registered MALE goat`
          );
        }
      }

      if (input.fosterMotherId) {
        const foster = await tx.goat.findUnique({
          where: { id: input.fosterMotherId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!foster) {
          throw notFound(`Foster mother goat (${input.fosterMotherId}) not found`);
        }
        if (foster.sex !== GoatSex.FEMALE) {
          throw badRequest(
            `Goat ${foster.tagNumber} has sex ${foster.sex}; foster/nursing mother must be a registered FEMALE goat`
          );
        }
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
          fatherId: input.fatherId ?? null,
          kiddingDate: input.birthDate,
          birthType: derivedBirthType,
          deliveryType: input.deliveryType as DeliveryType,
          totalKidsBorn,
          liveKidsCount,
          stillbornCount,
          attendedById: userId,
          notes: input.notes,
        },
      });

      if (liveKidsCount > 0) {
        await tx.goat.update({
          where: { id: mother.id },
          data: { status: GoatStatus.LACTATING },
        });
      }

      const settings = await tx.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { weaningAgeDays: true },
      });
      const weaningDueDate = new Date(input.birthDate);
      weaningDueDate.setUTCDate(
        weaningDueDate.getUTCDate() + (settings?.weaningAgeDays ?? 90)
      );

      const results: Array<{
        kidRecordId: string;
        kidTagNumber: string;
        birthStatus: string;
        goat: GoatSummaryDto | null;
      }> = [];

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

        let createdGoatSummary: GoatSummaryDto | null = null;
        let kidGoatId: string | null = null;

        if (birthStatus !== KidBirthStatus.STILLBORN) {
          const createdKidGoat = await tx.goat.create({
            data: {
              tagNumber: kidTagNumber,
              name: kidItem.name,
              primaryPhotoUrl: savedPhoto?.photoUrl ?? null,
              sex: kidItem.sex as GoatSex,
              breed: kidItem.breed || mother.breed,
              dateOfBirth: input.birthDate,
              isBirthDateEstimated: false,
              acquisitionDate: input.birthDate,
              acquisitionSource: AcquisitionSource.BORN_ON_FARM,
              initialWeightKg:
                kidItem.birthWeightKg !== null
                  ? new Prisma.Decimal(kidItem.birthWeightKg)
                  : null,
              status:
                birthStatus === KidBirthStatus.DIED_NEONATAL
                  ? GoatStatus.DECEASED
                  : GoatStatus.ACTIVE,
              deceasedAt:
                birthStatus === KidBirthStatus.DIED_NEONATAL
                  ? input.birthDate
                  : null,
              penName: input.penName ?? mother.penName,
              motherId: mother.id,
              fatherId: input.fatherId ?? null,
              fosterMotherId: input.fosterMotherId ?? null,
              notes: kidItem.notes ?? input.notes,
            },
            include: {
              mother: { select: { id: true, tagNumber: true, name: true } },
              father: { select: { id: true, tagNumber: true, name: true } },
              fosterMother: { select: { id: true, tagNumber: true, name: true } },
              weightRecords: {
                orderBy: { measuredAt: 'desc' },
                take: 1,
                select: { weightKg: true },
              },
            },
          });

          kidGoatId = createdKidGoat.id;
          createdGoatSummary = mapGoatRowToSummary(createdKidGoat);

          if (savedPhoto) {
            await tx.goatPhoto.create({
              data: {
                goatId: createdKidGoat.id,
                photoUrl: savedPhoto.photoUrl,
                storageKey: savedPhoto.storageKey,
                caption: 'Newborn registration photograph',
                isPrimary: true,
                takenAt: input.birthDate,
                uploadedById: userId,
              },
            });
          }

          if (kidItem.birthWeightKg !== null && kidItem.birthWeightKg > 0) {
            await tx.weightRecord.create({
              data: {
                goatId: createdKidGoat.id,
                measuredAt: input.birthDate,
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
                goatId: createdKidGoat.id,
                createdById: userId,
                sourceTable: 'birth_records',
                sourceRecordId: birthRecord.id,
              },
            });
          }
        }

        const kidRecord = await tx.kidRecord.create({
          data: {
            birthRecordId: birthRecord.id,
            kidTagNumber,
            kidGoatId,
            fosterMotherId:
              birthStatus !== KidBirthStatus.STILLBORN
                ? input.fosterMotherId ?? null
                : null,
            temporaryName: kidItem.name,
            photoUrl: savedPhoto?.photoUrl ?? null,
            sex: kidItem.sex as GoatSex,
            birthWeightKg:
              kidItem.birthWeightKg !== null
                ? new Prisma.Decimal(kidItem.birthWeightKg)
                : null,
            birthStatus,
            nursingStatus:
              birthStatus === KidBirthStatus.STILLBORN
                ? 'NOT_APPLICABLE'
                : input.fosterMotherId
                  ? 'FOSTER_MOTHER'
                  : 'NURSING_MOTHER',
            colostrumGiven: kidItem.colostrumGiven,
            notes: kidItem.notes,
          },
        });

        results.push({
          kidRecordId: kidRecord.id,
          kidTagNumber,
          birthStatus,
          goat: createdGoatSummary,
        });
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'NEWBORN_KID_REGISTERED',
          entityType: 'BirthRecord',
          entityId: birthRecord.id,
          metadata: {
            motherTag: mother.tagNumber,
            totalKidsBorn,
            liveKidsCount,
            stillbornCount,
            kidTags: results.map((r) => r.kidTagNumber),
          },
        },
      });

      return {
        birthRecordId: birthRecord.id,
        motherId: mother.id,
        kids: results,
      };
    });
  },

  async assignFosterMother(id, fosterMotherId, userId) {
    ensureGoatsDbReady();

    return prisma.$transaction(async (tx) => {
      const kid = await tx.goat.findUnique({
        where: { id },
        select: { id: true, tagNumber: true, motherId: true, fatherId: true },
      });
      if (!kid) {
        throw notFound(`Goat (${id}) not found`);
      }

      if (fosterMotherId) {
        if (fosterMotherId === id) {
          throw badRequest('A goat cannot be its own foster/nursing mother');
        }
        if (kid.fatherId && fosterMotherId === kid.fatherId) {
          throw badRequest('Father cannot be assigned as foster/nursing mother');
        }
        const foster = await tx.goat.findUnique({
          where: { id: fosterMotherId },
          select: { id: true, tagNumber: true, sex: true },
        });
        if (!foster) {
          throw notFound(`Foster mother goat (${fosterMotherId}) not found`);
        }
        if (foster.sex !== GoatSex.FEMALE) {
          throw badRequest(
            `Goat ${foster.tagNumber} has sex ${foster.sex}; foster/nursing mother must be a registered FEMALE goat`
          );
        }
      }

      // IMPORTANT: Biological motherId is NEVER modified when assigning fosterMotherId
      const updated = await tx.goat.update({
        where: { id: kid.id },
        data: { fosterMotherId },
        include: {
          mother: { select: { id: true, tagNumber: true, name: true } },
          father: { select: { id: true, tagNumber: true, name: true } },
          fosterMother: { select: { id: true, tagNumber: true, name: true } },
          weightRecords: {
            orderBy: { measuredAt: 'desc' },
            take: 1,
            select: { weightKg: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'FOSTER_MOTHER_ASSIGNED',
          entityType: 'Goat',
          entityId: kid.id,
          metadata: {
            tagNumber: kid.tagNumber,
            biologicalMotherIdPreserved: kid.motherId,
            fosterMotherId,
          },
        },
      });

      return mapGoatRowToSummary(updated);
    });
  },

  async getGoatProfile(id, role) {
    ensureGoatsDbReady();
    const canViewFinance = hasPermission(role, 'finance:read');
    const canEdit = hasPermission(role, 'herd:write');

    const goat = await prisma.goat.findUnique({
      where: { id },
      include: {
        mother: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
            mother: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            father: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
          },
        },
        father: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
            mother: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            father: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
          },
        },
        fosterMother: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
          },
        },
        fosteredKids: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
            dateOfBirth: true,
            mother: { select: { tagNumber: true } },
          },
          orderBy: [{ dateOfBirth: 'desc' }, { tagNumber: 'asc' }],
        },
        maternalOffspring: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
            dateOfBirth: true,
          },
          orderBy: [{ dateOfBirth: 'desc' }, { tagNumber: 'asc' }],
        },
        paternalOffspring: {
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            primaryPhotoUrl: true,
            dateOfBirth: true,
          },
          orderBy: [{ dateOfBirth: 'desc' }, { tagNumber: 'asc' }],
        },
        photos: {
          orderBy: [{ isPrimary: 'desc' }, { createdAt: 'desc' }],
          include: { uploadedBy: { select: { fullName: true } } },
        },
        originKidRecord: {
          include: {
            birthRecord: {
              include: {
                mother: {
                  select: {
                    id: true,
                    tagNumber: true,
                    name: true,
                    sex: true,
                    breed: true,
                    status: true,
                    primaryPhotoUrl: true,
                  },
                },
                father: {
                  select: {
                    id: true,
                    tagNumber: true,
                    name: true,
                    sex: true,
                    breed: true,
                    status: true,
                    primaryPhotoUrl: true,
                  },
                },
              },
            },
          },
        },
        doeBreedings: {
          orderBy: { breedingDate: 'desc' },
          include: {
            sire: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            recordedBy: { select: { fullName: true } },
          },
        },
        sireBreedings: {
          orderBy: { breedingDate: 'desc' },
          include: {
            doe: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            recordedBy: { select: { fullName: true } },
          },
        },
        pregnancyRecords: {
          orderBy: { checkDate: 'desc' },
          include: {
            breedingRecord: { select: { breedingDate: true } },
            checkedBy: { select: { fullName: true } },
          },
        },
        maternalBirths: {
          orderBy: { kiddingDate: 'desc' },
          include: {
            father: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            attendedBy: { select: { fullName: true } },
            kids: {
              orderBy: { kidTagNumber: 'asc' },
              include: {
                kidGoat: {
                  select: {
                    status: true,
                    primaryPhotoUrl: true,
                  },
                },
              },
            },
          },
        },
        paternalBirths: {
          orderBy: { kiddingDate: 'desc' },
          include: {
            mother: {
              select: {
                id: true,
                tagNumber: true,
                name: true,
                sex: true,
                breed: true,
                status: true,
                primaryPhotoUrl: true,
              },
            },
            attendedBy: { select: { fullName: true } },
            kids: { orderBy: { kidTagNumber: 'asc' } },
          },
        },
        healthRecords: {
          orderBy: { recordedAt: 'desc' },
          include: { recordedBy: { select: { fullName: true } } },
        },
        treatments: {
          orderBy: { startDate: 'desc' },
          include: { administeredBy: { select: { fullName: true } } },
        },
        dewormings: {
          orderBy: { administeredDate: 'desc' },
          include: { administeredBy: { select: { fullName: true } } },
        },
        vaccinations: {
          orderBy: { administeredDate: 'desc' },
          include: { administeredBy: { select: { fullName: true } } },
        },
        weightRecords: {
          orderBy: { measuredAt: 'asc' },
          include: { recordedBy: { select: { fullName: true } } },
        },
      },
    });

    if (!goat) {
      throw notFound(`Goat (${id}) not found`);
    }

    // Siblings sharing mother or father
    const siblingFilters: Prisma.GoatWhereInput[] = [];
    if (goat.motherId) siblingFilters.push({ motherId: goat.motherId });
    if (goat.fatherId) siblingFilters.push({ fatherId: goat.fatherId });

    const siblingRows =
      siblingFilters.length > 0
        ? await prisma.goat.findMany({
            where: {
              id: { not: goat.id },
              OR: siblingFilters,
            },
            select: {
              id: true,
              tagNumber: true,
              name: true,
              sex: true,
              breed: true,
              status: true,
              primaryPhotoUrl: true,
              dateOfBirth: true,
              motherId: true,
              fatherId: true,
            },
            orderBy: [{ dateOfBirth: 'desc' }, { tagNumber: 'asc' }],
          })
        : [];

    const offspringMap = new Map<
      string,
      GoatParentRefDto & {
        dateOfBirth: string | null;
        relationRole: 'MATERNAL' | 'PATERNAL';
      }
    >();
    for (const child of goat.maternalOffspring) {
      offspringMap.set(child.id, {
        ...child,
        dateOfBirth: toIsoDate(child.dateOfBirth),
        relationRole: 'MATERNAL',
      });
    }
    for (const child of goat.paternalOffspring) {
      if (!offspringMap.has(child.id)) {
        offspringMap.set(child.id, {
          ...child,
          dateOfBirth: toIsoDate(child.dateOfBirth),
          relationRole: 'PATERNAL',
        });
      }
    }

    const breedingHistory = [
      ...goat.doeBreedings.map((b) => ({
        id: b.id,
        roleInMating: 'DOE' as const,
        mate: b.sire,
        sireExternalInfo: b.sireExternalInfo,
        breedingMethod: b.breedingMethod,
        breedingDate: toIsoDate(b.breedingDate)!,
        expectedCheckDate: toIsoDate(b.expectedCheckDate),
        expectedDueDate: toIsoDate(b.expectedDueDate),
        outcome: b.outcome,
        recordedByName: b.recordedBy?.fullName ?? null,
        notes: b.notes,
      })),
      ...goat.sireBreedings.map((b) => ({
        id: b.id,
        roleInMating: 'SIRE' as const,
        mate: b.doe,
        sireExternalInfo: b.sireExternalInfo,
        breedingMethod: b.breedingMethod,
        breedingDate: toIsoDate(b.breedingDate)!,
        expectedCheckDate: toIsoDate(b.expectedCheckDate),
        expectedDueDate: toIsoDate(b.expectedDueDate),
        outcome: b.outcome,
        recordedByName: b.recordedBy?.fullName ?? null,
        notes: b.notes,
      })),
    ].sort((a, b) => b.breedingDate.localeCompare(a.breedingDate));

    const birthAsParent = [
      ...goat.maternalBirths.map((b) => ({
        id: b.id,
        roleAsParent: 'MOTHER' as const,
        otherParent: b.father,
        kiddingDate: toIsoDate(b.kiddingDate)!,
        birthType: b.birthType,
        deliveryType: b.deliveryType,
        totalKidsBorn: b.totalKidsBorn,
        liveKidsCount: b.liveKidsCount,
        stillbornCount: b.stillbornCount,
        complications: b.complications,
        attendedByName: b.attendedBy?.fullName ?? null,
        kids: b.kids.map((k) => ({
          id: k.id,
          kidTagNumber: k.kidTagNumber,
          kidGoatId: k.kidGoatId,
          temporaryName: k.temporaryName,
          sex: k.sex,
          birthWeightKg: toNum(k.birthWeightKg),
          birthStatus: k.birthStatus,
          colostrumGiven: k.colostrumGiven,
        })),
      })),
      ...goat.paternalBirths.map((b) => ({
        id: b.id,
        roleAsParent: 'FATHER' as const,
        otherParent: b.mother,
        kiddingDate: toIsoDate(b.kiddingDate)!,
        birthType: b.birthType,
        deliveryType: b.deliveryType,
        totalKidsBorn: b.totalKidsBorn,
        liveKidsCount: b.liveKidsCount,
        stillbornCount: b.stillbornCount,
        complications: b.complications,
        attendedByName: b.attendedBy?.fullName ?? null,
        kids: b.kids.map((k) => ({
          id: k.id,
          kidTagNumber: k.kidTagNumber,
          kidGoatId: k.kidGoatId,
          temporaryName: k.temporaryName,
          sex: k.sex,
          birthWeightKg: toNum(k.birthWeightKg),
          birthStatus: k.birthStatus,
          colostrumGiven: k.colostrumGiven,
        })),
      })),
    ].sort((a, b) => b.kiddingDate.localeCompare(a.kiddingDate));

    // Weight history with calculated change & ADG
    const weightAsc = goat.weightRecords;
    const weightHistory = weightAsc.map((w, idx) => {
      const weightKg = Number(w.weightKg);
      let changeKg: number | null = null;
      let adgGramsPerDay: number | null = null;
      if (idx > 0) {
        const prev = weightAsc[idx - 1];
        const prevWeight = Number(prev.weightKg);
        changeKg = Math.round((weightKg - prevWeight) * 100) / 100;
        const days = Math.round(
          (w.measuredAt.getTime() - prev.measuredAt.getTime()) / MS_PER_DAY
        );
        if (days > 0) {
          adgGramsPerDay = Math.round(((weightKg - prevWeight) * 1000) / days);
        }
      }

      return {
        id: w.id,
        measuredAt: toIsoDate(w.measuredAt)!,
        weightKg,
        bodyConditionScore: toNum(w.bodyConditionScore),
        measurementMethod: w.measurementMethod,
        changeKg,
        adgGramsPerDay,
        recordedByName: w.recordedBy?.fullName ?? null,
        notes: w.notes,
      };
    });

    const latestWeight =
      weightAsc.length > 0
        ? Number(weightAsc[weightAsc.length - 1].weightKg)
        : null;
    const initialWeight = toNum(goat.initialWeightKg);
    const { ageDisplay, ageMonths } = calculateAgeSummary(goat.dateOfBirth);

    let financialHistory: GoatProfileDto['financialHistory'] = null;
    if (canViewFinance) {
      const financialRows = await prisma.financialTransaction.findMany({
        where: { goatId: goat.id },
        orderBy: { transactionDate: 'desc' },
        include: { recordedBy: { select: { fullName: true } } },
      });
      let totalIncomeEtb = 0;
      let totalExpenseEtb = 0;
      const txs = financialRows.map((tx) => {
        const amt = Number(tx.amountEtb);
        if (tx.type === 'INCOME') totalIncomeEtb += amt;
        else totalExpenseEtb += amt;
        return {
          id: tx.id,
          transactionDate: toIsoDate(tx.transactionDate)!,
          type: tx.type,
          category: tx.category,
          classification: tx.classification,
          amountEtb: amt,
          paymentMethod: tx.paymentMethod,
          referenceNumber: tx.referenceNumber,
          counterparty: tx.counterparty,
          description: tx.description,
          recordedByName: tx.recordedBy?.fullName ?? null,
          receiptUrl: tx.receiptUrl,
          receiptFileName: tx.receiptFileName,
          notes: tx.notes,
        };
      });

      totalIncomeEtb = Math.round(totalIncomeEtb * 100) / 100;
      totalExpenseEtb = Math.round(totalExpenseEtb * 100) / 100;

      financialHistory = {
        currency: 'ETB',
        acquisitionPriceEtb: toNum(goat.acquisitionPriceEtb),
        totalIncomeEtb,
        totalExpenseEtb,
        netEtb: Math.round((totalIncomeEtb - totalExpenseEtb) * 100) / 100,
        transactions: txs,
      };
    }

    const motherRef: GoatParentRefDto | null = goat.mother
      ? {
          id: goat.mother.id,
          tagNumber: goat.mother.tagNumber,
          name: goat.mother.name,
          sex: goat.mother.sex,
          breed: goat.mother.breed,
          status: goat.mother.status,
          primaryPhotoUrl: goat.mother.primaryPhotoUrl,
        }
      : null;

    const fatherRef: GoatParentRefDto | null = goat.father
      ? {
          id: goat.father.id,
          tagNumber: goat.father.tagNumber,
          name: goat.father.name,
          sex: goat.father.sex,
          breed: goat.father.breed,
          status: goat.father.status,
          primaryPhotoUrl: goat.father.primaryPhotoUrl,
        }
      : null;

    const birthKidsMap = new Map<
      string,
      GoatProfileDto['family']['birthKids'][number]
    >();
    for (const b of goat.maternalBirths) {
      const kDate = toIsoDate(b.kiddingDate)!;
      for (const k of b.kids) {
        birthKidsMap.set(k.id, {
          id: k.id,
          kidTagNumber: k.kidTagNumber,
          kidGoatId: k.kidGoatId,
          name: k.temporaryName,
          sex: k.sex,
          birthDate: kDate,
          birthWeightKg: toNum(k.birthWeightKg),
          birthStatus: k.birthStatus,
          currentStatus: k.kidGoat?.status ?? k.birthStatus,
          primaryPhotoUrl: k.kidGoat?.primaryPhotoUrl ?? null,
        });
      }
    }

    return {
      goat: {
        id: goat.id,
        tagNumber: goat.tagNumber,
        name: goat.name,
        primaryPhotoUrl: goat.primaryPhotoUrl,
        sex: goat.sex,
        breed: goat.breed,
        dateOfBirth: toIsoDate(goat.dateOfBirth),
        isBirthDateEstimated: goat.isBirthDateEstimated,
        ageDisplay,
        ageMonths,
        acquisitionDate: toIsoDate(goat.acquisitionDate),
        acquisitionSource: goat.acquisitionSource,
        acquisitionSourceDetail: goat.acquisitionSourceDetail,
        acquisitionPriceEtb: toNum(goat.acquisitionPriceEtb),
        initialWeightKg: initialWeight,
        currentWeightKg: latestWeight ?? initialWeight,
        status: goat.status,
        penName: goat.penName,
        motherId: goat.motherId,
        motherTagNumber: goat.mother?.tagNumber ?? null,
        motherName: goat.mother?.name ?? null,
        fatherId: goat.fatherId,
        fatherTagNumber: goat.father?.tagNumber ?? null,
        fatherName: goat.father?.name ?? null,
        fosterMotherId: goat.fosterMotherId,
        fosterMotherTagNumber: goat.fosterMother?.tagNumber ?? null,
        fosterMotherName: goat.fosterMother?.name ?? null,
        soldAt: toIsoDate(goat.soldAt),
        deceasedAt: toIsoDate(goat.deceasedAt),
        notes: goat.notes,
        createdAt: goat.createdAt.toISOString(),
        updatedAt: goat.updatedAt.toISOString(),
      },
      photos: goat.photos.map((p) => ({
        id: p.id,
        photoUrl: p.photoUrl,
        caption: p.caption,
        isPrimary: p.isPrimary,
        takenAt: toIsoDate(p.takenAt),
        createdAt: p.createdAt.toISOString(),
        uploadedByName: p.uploadedBy?.fullName ?? null,
      })),
      family: {
        mother: motherRef,
        father: fatherRef,
        fosterMother: goat.fosterMother,
        grandparents: {
          maternalGrandmother: goat.mother?.mother ?? null,
          maternalGrandfather: goat.mother?.father ?? null,
          paternalGrandmother: goat.father?.mother ?? null,
          paternalGrandfather: goat.father?.father ?? null,
        },
        offspring: Array.from(offspringMap.values()),
        birthKids: Array.from(birthKidsMap.values()),
        fosteredKids: goat.fosteredKids.map((fk) => ({
          id: fk.id,
          tagNumber: fk.tagNumber,
          name: fk.name,
          sex: fk.sex,
          breed: fk.breed,
          status: fk.status,
          primaryPhotoUrl: fk.primaryPhotoUrl,
          dateOfBirth: toIsoDate(fk.dateOfBirth),
          biologicalMotherTagNumber: fk.mother?.tagNumber ?? null,
        })),
        siblings: siblingRows.map((s) => ({
          id: s.id,
          tagNumber: s.tagNumber,
          name: s.name,
          sex: s.sex,
          breed: s.breed,
          status: s.status,
          primaryPhotoUrl: s.primaryPhotoUrl,
          dateOfBirth: toIsoDate(s.dateOfBirth),
          sharedParent:
            goat.motherId &&
            s.motherId === goat.motherId &&
            goat.fatherId &&
            s.fatherId === goat.fatherId
              ? 'BOTH'
              : goat.motherId && s.motherId === goat.motherId
                ? 'MOTHER'
                : 'FATHER',
        })),
        originBirth: goat.originKidRecord
          ? {
              birthRecordId: goat.originKidRecord.birthRecordId,
              kiddingDate: toIsoDate(goat.originKidRecord.birthRecord.kiddingDate)!,
              birthWeightKg: toNum(goat.originKidRecord.birthWeightKg),
              birthStatus: goat.originKidRecord.birthStatus,
              colostrumGiven: goat.originKidRecord.colostrumGiven,
              weaningDate: toIsoDate(goat.originKidRecord.weaningDate),
              weaningWeightKg: toNum(goat.originKidRecord.weaningWeightKg),
            }
          : null,
      },
      breedingHistory,
      pregnancyHistory: goat.pregnancyRecords.map((p) => ({
        id: p.id,
        checkDate: toIsoDate(p.checkDate)!,
        confirmationMethod: p.confirmationMethod,
        status: p.status,
        estimatedFetusCount: p.estimatedFetusCount,
        expectedKiddingDate: toIsoDate(p.expectedKiddingDate),
        breedingDate: toIsoDate(p.breedingRecord?.breedingDate),
        checkedByName: p.checkedBy?.fullName ?? null,
        notes: p.notes,
      })),
      birthHistory: {
        asParent: birthAsParent,
        ownBirth: goat.originKidRecord
          ? {
              birthRecordId: goat.originKidRecord.birthRecordId,
              kiddingDate: toIsoDate(goat.originKidRecord.birthRecord.kiddingDate)!,
              birthType: goat.originKidRecord.birthRecord.birthType,
              deliveryType: goat.originKidRecord.birthRecord.deliveryType,
              mother: goat.originKidRecord.birthRecord.mother,
              father: goat.originKidRecord.birthRecord.father,
              birthWeightKg: toNum(goat.originKidRecord.birthWeightKg),
              birthStatus: goat.originKidRecord.birthStatus,
              colostrumGiven: goat.originKidRecord.colostrumGiven,
              weaningDate: toIsoDate(goat.originKidRecord.weaningDate),
              weaningWeightKg: toNum(goat.originKidRecord.weaningWeightKg),
            }
          : null,
      },
      healthHistory: {
        clinicalCases: goat.healthRecords.map((h) => ({
          id: h.id,
          recordedAt: h.recordedAt.toISOString(),
          symptomSummary: h.symptomSummary,
          diagnosis: h.diagnosis,
          severity: h.severity,
          temperatureC: toNum(h.temperatureC),
          quarantineRequired: h.quarantineRequired,
          status: h.status,
          resolvedAt: h.resolvedAt ? h.resolvedAt.toISOString() : null,
          recordedByName: h.recordedBy?.fullName ?? null,
          notes: h.notes,
        })),
        treatments: goat.treatments.map((tr) => ({
          id: tr.id,
          healthRecordId: tr.healthRecordId,
          medicationName: tr.medicationName,
          activeIngredient: tr.activeIngredient,
          dosage: tr.dosage,
          route: tr.route,
          frequency: tr.frequency,
          startDate: toIsoDate(tr.startDate)!,
          endDate: toIsoDate(tr.endDate),
          withdrawalDays: tr.withdrawalDays,
          withdrawalUntil: toIsoDate(tr.withdrawalUntil),
          costEtb: toNum(tr.costEtb),
          administeredByName: tr.administeredBy?.fullName ?? null,
          notes: tr.notes,
        })),
        dewormings: goat.dewormings.map((dw) => ({
          id: dw.id,
          productName: dw.productName,
          activeIngredient: dw.activeIngredient,
          parasiteTarget: dw.parasiteTarget,
          dosage: dw.dosage,
          famachaScore: dw.famachaScore,
          bodyConditionScore: toNum(dw.bodyConditionScore),
          administeredDate: toIsoDate(dw.administeredDate)!,
          nextDueDate: toIsoDate(dw.nextDueDate),
          costEtb: toNum(dw.costEtb),
          administeredByName: dw.administeredBy?.fullName ?? null,
          notes: dw.notes,
        })),
      },
      vaccinationHistory: goat.vaccinations.map((v) => ({
        id: v.id,
        vaccineName: v.vaccineName,
        diseaseTarget: v.diseaseTarget,
        batchNumber: v.batchNumber,
        manufacturer: v.manufacturer,
        dosage: v.dosage,
        administeredDate: toIsoDate(v.administeredDate)!,
        nextDueDate: toIsoDate(v.nextDueDate),
        campaignName: v.campaignName,
        costEtb: toNum(v.costEtb),
        administeredByName: v.administeredBy?.fullName ?? null,
        notes: v.notes,
      })),
      weightHistory,
      financialHistory,
      permissions: {
        canEdit,
        canViewFinance,
      },
    };
  },

  async updateGoat(id, input, userId) {
    ensureGoatsDbReady();

    return prisma.$transaction(async (tx) => {
      const existing = await tx.goat.findUnique({
        where: { id },
      });
      if (!existing) {
        throw notFound(`Goat (${id}) not found`);
      }

      const nextMotherId =
        input.motherId !== undefined ? input.motherId : existing.motherId;
      const nextFatherId =
        input.fatherId !== undefined ? input.fatherId : existing.fatherId;

      if (input.motherId !== undefined || input.fatherId !== undefined) {
        await assertValidLineage(tx, existing.id, nextMotherId, nextFatherId);
      }

      // Preserve existing timestamps; set soldAt/deceasedAt only when transitioning
      let soldAt = existing.soldAt;
      let deceasedAt = existing.deceasedAt;
      if (input.status === 'SOLD' && !soldAt) {
        soldAt = new Date();
      }
      if (input.status === 'DECEASED' && !deceasedAt) {
        deceasedAt = new Date();
      }

      const updated = await tx.goat.update({
        where: { id: existing.id },
        data: {
          name: input.name !== undefined ? input.name : undefined,
          sex: input.sex ? (input.sex as GoatSex) : undefined,
          breed: input.breed !== undefined ? input.breed : undefined,
          dateOfBirth:
            input.dateOfBirth !== undefined ? input.dateOfBirth : undefined,
          isBirthDateEstimated:
            input.isBirthDateEstimated !== undefined
              ? input.isBirthDateEstimated
              : undefined,
          acquisitionDate:
            input.acquisitionDate !== undefined
              ? input.acquisitionDate
              : undefined,
          acquisitionSource: input.acquisitionSource
            ? (input.acquisitionSource as AcquisitionSource)
            : undefined,
          acquisitionSourceDetail:
            input.acquisitionSourceDetail !== undefined
              ? input.acquisitionSourceDetail
              : undefined,
          acquisitionPriceEtb:
            input.acquisitionPriceEtb !== undefined
              ? input.acquisitionPriceEtb !== null
                ? new Prisma.Decimal(input.acquisitionPriceEtb)
                : null
              : undefined,
          initialWeightKg:
            input.initialWeightKg !== undefined
              ? input.initialWeightKg !== null
                ? new Prisma.Decimal(input.initialWeightKg)
                : null
              : undefined,
          status: input.status ? (input.status as GoatStatus) : undefined,
          penName: input.penName !== undefined ? input.penName : undefined,
          motherId: input.motherId !== undefined ? nextMotherId : undefined,
          fatherId: input.fatherId !== undefined ? nextFatherId : undefined,
          soldAt,
          deceasedAt,
          notes: input.notes !== undefined ? input.notes : undefined,
        },
        include: {
          mother: { select: { id: true, tagNumber: true, name: true } },
          father: { select: { id: true, tagNumber: true, name: true } },
          fosterMother: { select: { id: true, tagNumber: true, name: true } },
          weightRecords: {
            orderBy: { measuredAt: 'desc' },
            take: 1,
            select: { weightKg: true },
          },
        },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_UPDATED',
          entityType: 'Goat',
          entityId: updated.id,
          metadata: {
            tagNumber: updated.tagNumber,
            updatedFields: Object.keys(input).filter(
              (k) => input[k as keyof UpdateGoatInput] !== undefined
            ),
          },
        },
      });

      return mapGoatRowToSummary(updated);
    });
  },

  async uploadGoatPhoto(id, input, userId) {
    ensureGoatsDbReady();

    return prisma.$transaction(async (tx) => {
      const goat = await tx.goat.findUnique({
        where: { id },
        select: { id: true, tagNumber: true, primaryPhotoUrl: true },
      });
      if (!goat) {
        throw notFound(`Goat (${id}) not found`);
      }

      let photoUrl = input.photoUrl ?? '';
      let storageKey: string | null = null;
      if (input.dataUrl) {
        const saved = await saveGoatPhotoDataUrl(goat.tagNumber, input.dataUrl);
        photoUrl = saved.photoUrl;
        storageKey = saved.storageKey;
      } else if (!photoUrl.startsWith('/') && !photoUrl.startsWith('https://') && !photoUrl.startsWith('http://')) {
        throw badRequest('Photo URL must be an http(s) or relative path');
      }

      const shouldSetPrimary = input.isPrimary || !goat.primaryPhotoUrl;
      if (shouldSetPrimary) {
        await tx.goatPhoto.updateMany({
          where: { goatId: goat.id, isPrimary: true },
          data: { isPrimary: false },
        });
        await tx.goat.update({
          where: { id: goat.id },
          data: { primaryPhotoUrl: photoUrl },
        });
      }

      const created = await tx.goatPhoto.create({
        data: {
          goatId: goat.id,
          photoUrl,
          storageKey,
          caption: input.caption,
          isPrimary: shouldSetPrimary,
          takenAt: input.takenAt,
          uploadedById: userId,
        },
        include: { uploadedBy: { select: { fullName: true } } },
      });

      return {
        id: created.id,
        photoUrl: created.photoUrl,
        caption: created.caption,
        isPrimary: created.isPrimary,
        takenAt: toIsoDate(created.takenAt),
        createdAt: created.createdAt.toISOString(),
        uploadedByName: created.uploadedBy?.fullName ?? null,
      };
    });
  },

  async replaceGoatPhoto(id, photoId, input, userId) {
    ensureGoatsDbReady();

    let previousStorageKey: string | null = null;
    const result = await prisma.$transaction(async (tx) => {
      const existingPhoto = await tx.goatPhoto.findFirst({
        where: { id: photoId, goatId: id },
        include: { goat: { select: { id: true, tagNumber: true } } },
      });
      if (!existingPhoto) {
        throw notFound('Photograph not found for this goat');
      }

      previousStorageKey = existingPhoto.storageKey;

      let nextPhotoUrl = input.photoUrl ?? '';
      let nextStorageKey: string | null = null;
      if (input.dataUrl) {
        const saved = await saveGoatPhotoDataUrl(
          existingPhoto.goat.tagNumber,
          input.dataUrl
        );
        nextPhotoUrl = saved.photoUrl;
        nextStorageKey = saved.storageKey;
      } else if (
        !nextPhotoUrl.startsWith('/') &&
        !nextPhotoUrl.startsWith('https://') &&
        !nextPhotoUrl.startsWith('http://')
      ) {
        throw badRequest('Photo URL must be an http(s) or relative path');
      }

      const willBePrimary = input.isPrimary ?? existingPhoto.isPrimary;
      if (willBePrimary) {
        await tx.goatPhoto.updateMany({
          where: { goatId: id, isPrimary: true, id: { not: photoId } },
          data: { isPrimary: false },
        });
        await tx.goat.update({
          where: { id },
          data: { primaryPhotoUrl: nextPhotoUrl },
        });
      }

      const updated = await tx.goatPhoto.update({
        where: { id: photoId },
        data: {
          photoUrl: nextPhotoUrl,
          storageKey: nextStorageKey,
          caption: input.caption !== undefined ? input.caption : existingPhoto.caption,
          isPrimary: willBePrimary,
          takenAt: input.takenAt ?? existingPhoto.takenAt,
        },
        include: { uploadedBy: { select: { fullName: true } } },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_PHOTO_REPLACED',
          entityType: 'GoatPhoto',
          entityId: updated.id,
          metadata: { goatId: id },
        },
      });

      return {
        id: updated.id,
        photoUrl: updated.photoUrl,
        caption: updated.caption,
        isPrimary: updated.isPrimary,
        takenAt: toIsoDate(updated.takenAt),
        createdAt: updated.createdAt.toISOString(),
        uploadedByName: updated.uploadedBy?.fullName ?? null,
      };
    });

    await deleteStoredGoatPhoto(previousStorageKey);
    return result;
  },

  async deleteGoatPhoto(id, photoId, userId) {
    ensureGoatsDbReady();

    let storageKeyToRemove: string | null = null;
    await prisma.$transaction(async (tx) => {
      const photo = await tx.goatPhoto.findFirst({
        where: { id: photoId, goatId: id },
      });
      if (!photo) {
        throw notFound('Photograph not found for this goat');
      }
      storageKeyToRemove = photo.storageKey;

      await tx.goatPhoto.delete({ where: { id: photo.id } });

      if (photo.isPrimary) {
        const nextFallback = await tx.goatPhoto.findFirst({
          where: { goatId: id },
          orderBy: { createdAt: 'desc' },
        });
        if (nextFallback) {
          await tx.goatPhoto.update({
            where: { id: nextFallback.id },
            data: { isPrimary: true },
          });
          await tx.goat.update({
            where: { id },
            data: { primaryPhotoUrl: nextFallback.photoUrl },
          });
        } else {
          await tx.goat.update({
            where: { id },
            data: { primaryPhotoUrl: null },
          });
        }
      }

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_PHOTO_DELETED',
          entityType: 'GoatPhoto',
          entityId: photo.id,
          metadata: { goatId: id },
        },
      });
    });

    await deleteStoredGoatPhoto(storageKeyToRemove);
  },

  async setPrimaryPhoto(id, photoId, userId) {
    ensureGoatsDbReady();

    await prisma.$transaction(async (tx) => {
      const photo = await tx.goatPhoto.findFirst({
        where: { id: photoId, goatId: id },
      });
      if (!photo) {
        throw notFound('Photograph not found for this goat');
      }

      await tx.goatPhoto.updateMany({
        where: { goatId: id, isPrimary: true },
        data: { isPrimary: false },
      });

      await tx.goatPhoto.update({
        where: { id: photo.id },
        data: { isPrimary: true },
      });

      await tx.goat.update({
        where: { id },
        data: { primaryPhotoUrl: photo.photoUrl },
      });

      await tx.auditLog.create({
        data: {
          userId,
          action: 'GOAT_PRIMARY_PHOTO_UPDATED',
          entityType: 'Goat',
          entityId: id,
          metadata: { photoId: photo.id },
        },
      });
    });
  },
};
