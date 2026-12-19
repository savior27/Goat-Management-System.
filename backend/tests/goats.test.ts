import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import test from 'node:test';
import type { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { hasPermission } from '../src/config/rbac.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import { createGoatsRouter } from '../src/modules/goats/goats.routes.js';
import {
  calculateAgeSummary,
  extractGoatIdNumber,
  formatSequentialGoatId,
  formatSequentialKidId,
  type GoatServiceDeps,
} from '../src/modules/goats/goats.service.js';
import type {
  GoatParentRefDto,
  GoatProfileDto,
  GoatSummaryDto,
} from '../src/modules/goats/goats.types.js';
import { badRequest, conflict, notFound } from '../src/utils/appError.js';
import {
  deleteStoredGoatPhoto,
  getUploadsRoot,
  readStoredUpload,
  saveGoatPhotoDataUrl,
} from '../src/utils/uploads.js';

interface StoredGoat extends GoatSummaryDto {
  acquisitionSourceDetail: string | null;
  soldAt: string | null;
  deceasedAt: string | null;
  notes: string | null;
  photos: GoatProfileDto['photos'];
  weights: GoatProfileDto['weightHistory'];
  transactions: NonNullable<GoatProfileDto['financialHistory']>['transactions'];
}

function createInMemoryGoatsService(): GoatServiceDeps {
  const goats = new Map<string, StoredGoat>();
  const birthKidsByParent = new Map<
    string,
    GoatProfileDto['family']['birthKids']
  >();
  let sequence = 0;
  let kidSequence = 0;

  const toParentRef = (g: StoredGoat): GoatParentRefDto => ({
    id: g.id,
    tagNumber: g.tagNumber,
    name: g.name,
    sex: g.sex,
    breed: g.breed,
    status: g.status,
    primaryPhotoUrl: g.primaryPhotoUrl,
  });

  const toSummary = (g: StoredGoat): GoatSummaryDto => ({
    id: g.id,
    tagNumber: g.tagNumber,
    name: g.name,
    primaryPhotoUrl: g.primaryPhotoUrl,
    sex: g.sex,
    breed: g.breed,
    dateOfBirth: g.dateOfBirth,
    isBirthDateEstimated: g.isBirthDateEstimated,
    ageDisplay: g.ageDisplay,
    ageMonths: g.ageMonths,
    acquisitionDate: g.acquisitionDate,
    acquisitionSource: g.acquisitionSource,
    acquisitionSourceDetail: g.acquisitionSourceDetail,
    acquisitionPriceEtb: g.acquisitionPriceEtb,
    initialWeightKg: g.initialWeightKg,
    currentWeightKg: g.currentWeightKg,
    status: g.status,
    penName: g.penName,
    motherId: g.motherId,
    motherTagNumber: g.motherTagNumber,
    motherName: g.motherName,
    fatherId: g.fatherId,
    fatherTagNumber: g.fatherTagNumber,
    fatherName: g.fatherName,
    fosterMotherId: g.fosterMotherId,
    fosterMotherTagNumber: g.fosterMotherTagNumber,
    fosterMotherName: g.fosterMotherName,
    notes: g.notes,
    createdAt: g.createdAt,
    updatedAt: g.updatedAt,
  });

  const assertNoCycle = (
    goatId: string | null,
    motherId: string | null,
    fatherId: string | null
  ) => {
    if (goatId && (motherId === goatId || fatherId === goatId)) {
      throw badRequest('A goat cannot be its own mother or father');
    }
    if (motherId && fatherId && motherId === fatherId) {
      throw badRequest('Mother ID and Father ID cannot reference the same goat');
    }
    if (motherId) {
      const m = goats.get(motherId);
      if (!m) throw notFound('Mother goat does not exist');
      if (m.sex !== 'FEMALE' && m.sex !== 'UNKNOWN') {
        throw badRequest('Selected mother has incompatible sex');
      }
    }
    if (fatherId) {
      const f = goats.get(fatherId);
      if (!f) throw notFound('Father goat does not exist');
      if (f.sex !== 'MALE' && f.sex !== 'UNKNOWN') {
        throw badRequest('Selected father has incompatible sex');
      }
    }

    if (goatId && (motherId || fatherId)) {
      const queue = [motherId, fatherId].filter((x): x is string => Boolean(x));
      const visited = new Set<string>();
      while (queue.length > 0) {
        const curId = queue.shift()!;
        if (curId === goatId) {
          throw conflict('Circular family relationship detected');
        }
        if (visited.has(curId)) continue;
        visited.add(curId);
        const cur = goats.get(curId);
        if (cur?.motherId) queue.push(cur.motherId);
        if (cur?.fatherId) queue.push(cur.fatherId);
      }
    }
  };

  const filterAndSort = (query: Parameters<GoatServiceDeps['listGoats']>[0]) => {
    const q = query.search?.trim().toLowerCase() || '';
    const rows = Array.from(goats.values()).filter((g) => {
      if (query.status !== 'ALL') {
        if (g.status !== query.status) return false;
      } else if (!query.includeArchived) {
        if (['SOLD', 'DECEASED', 'CULLED', 'MISSING'].includes(g.status)) {
          return false;
        }
      }
      if (query.sex !== 'ALL' && g.sex !== query.sex) return false;
      if (query.breed && query.breed !== 'ALL' && g.breed !== query.breed) {
        return false;
      }
      if (query.penName && query.penName !== 'ALL' && g.penName !== query.penName) {
        return false;
      }
      if (q) {
        const hit =
          g.tagNumber.toLowerCase().includes(q) ||
          (g.name ?? '').toLowerCase().includes(q) ||
          g.breed.toLowerCase().includes(q) ||
          (g.penName ?? '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });

    rows.sort((a, b) => {
      let cmp = 0;
      if (query.sortBy === 'tagNumber') {
        cmp = a.tagNumber.localeCompare(b.tagNumber);
      } else if (query.sortBy === 'name') {
        cmp = (a.name ?? '').localeCompare(b.name ?? '');
      } else if (query.sortBy === 'currentWeight') {
        cmp = (a.currentWeightKg ?? -1) - (b.currentWeightKg ?? -1);
      } else if (query.sortBy === 'breed') {
        cmp = a.breed.localeCompare(b.breed);
      } else if (query.sortBy === 'status') {
        cmp = a.status.localeCompare(b.status);
      } else {
        cmp = a.createdAt.localeCompare(b.createdAt);
      }
      return query.sortOrder === 'asc' ? cmp : -cmp;
    });

    return rows;
  };

  return {
    ensureReady() {},

    async getNextTagPreview() {
      return formatSequentialGoatId(sequence + 1);
    },

    async getNextKidTagPreview() {
      return formatSequentialKidId(kidSequence + 1);
    },

    async listGoats(query) {
      const matched = filterAndSort(query);
      const total = matched.length;
      const totalPages = Math.max(1, Math.ceil(total / query.pageSize));
      const safePage = Math.min(query.page, totalPages);
      const start = (safePage - 1) * query.pageSize;
      const items = matched.slice(start, start + query.pageSize).map(toSummary);

      return {
        items,
        pagination: {
          page: safePage,
          pageSize: query.pageSize,
          total,
          totalPages,
        },
        facets: {
          breeds: Array.from(new Set(Array.from(goats.values()).map((g) => g.breed))).sort(),
          pens: Array.from(
            new Set(
              Array.from(goats.values())
                .map((g) => g.penName)
                .filter((p): p is string => Boolean(p))
            )
          ).sort(),
        },
      };
    },

    async exportCsv(query) {
      const rows = filterAndSort(query);
      const header = 'Goat ID,Name,Sex,Breed,Status';
      const body = rows.map(
        (g) => `${g.tagNumber},${g.name ?? ''},${g.sex},${g.breed},${g.status}`
      );
      return `\uFEFF${[header, ...body].join('\r\n')}`;
    },

    async getParentOptions(excludeId) {
      const all = Array.from(goats.values()).filter((g) => g.id !== excludeId);
      return {
        does: all
          .filter((g) => g.sex === 'FEMALE' || g.sex === 'UNKNOWN')
          .map(toParentRef),
        bucks: all
          .filter((g) => g.sex === 'MALE' || g.sex === 'UNKNOWN')
          .map(toParentRef),
      };
    },

    async registerGoat(input, _userId) {
      sequence += 1;
      const tagNumber = formatSequentialGoatId(sequence);
      assertNoCycle(null, input.motherId ?? null, input.fatherId ?? null);

      const mother = input.motherId ? goats.get(input.motherId) ?? null : null;
      const father = input.fatherId ? goats.get(input.fatherId) ?? null : null;
      const age = calculateAgeSummary(input.dateOfBirth ?? null);
      const nowIso = new Date().toISOString();
      const id = `goat-${randomUUID()}`;

      const record: StoredGoat = {
        id,
        tagNumber,
        name: input.name ?? null,
        primaryPhotoUrl: input.primaryPhotoDataUrl ? `/uploads/${tagNumber}.jpg` : null,
        sex: input.sex,
        breed: input.breed,
        dateOfBirth: input.dateOfBirth
          ? input.dateOfBirth.toISOString().slice(0, 10)
          : null,
        isBirthDateEstimated: input.isBirthDateEstimated,
        ageDisplay: age.ageDisplay,
        ageMonths: age.ageMonths,
        acquisitionDate: input.acquisitionDate
          ? input.acquisitionDate.toISOString().slice(0, 10)
          : null,
        acquisitionSource: input.acquisitionSource,
        acquisitionSourceDetail: input.acquisitionSourceDetail ?? null,
        acquisitionPriceEtb: input.acquisitionPriceEtb ?? null,
        initialWeightKg: input.initialWeightKg ?? null,
        currentWeightKg: input.initialWeightKg ?? null,
        status: input.status,
        penName: input.penName ?? null,
        motherId: mother?.id ?? null,
        motherTagNumber: mother?.tagNumber ?? null,
        motherName: mother?.name ?? null,
        fatherId: father?.id ?? null,
        fatherTagNumber: father?.tagNumber ?? null,
        fatherName: father?.name ?? null,
        fosterMotherId: null,
        fosterMotherTagNumber: null,
        fosterMotherName: null,
        soldAt: null,
        deceasedAt: null,
        notes: input.notes ?? null,
        createdAt: nowIso,
        updatedAt: nowIso,
        photos: input.primaryPhotoDataUrl
          ? [
              {
                id: `ph-${randomUUID()}`,
                photoUrl: `/uploads/${tagNumber}.jpg`,
                caption: 'Primary registration photograph',
                isPrimary: true,
                takenAt: null,
                createdAt: nowIso,
                uploadedByName: 'Test Staff',
              },
            ]
          : [],
        weights:
          input.initialWeightKg !== null && input.initialWeightKg > 0
            ? [
                {
                  id: `wt-${randomUUID()}`,
                  measuredAt: (input.acquisitionDate ?? new Date())
                    .toISOString()
                    .slice(0, 10),
                  weightKg: input.initialWeightKg,
                  bodyConditionScore: null,
                  measurementMethod: 'DIGITAL_SCALE',
                  changeKg: null,
                  adgGramsPerDay: null,
                  recordedByName: 'Test Staff',
                  notes: 'Initial weight on registration',
                },
              ]
            : [],
        transactions:
          input.acquisitionPriceEtb !== null && input.acquisitionPriceEtb > 0
            ? [
                {
                  id: `tx-${randomUUID()}`,
                  transactionDate: (input.acquisitionDate ?? new Date())
                    .toISOString()
                    .slice(0, 10),
                  type: 'EXPENSE',
                  category: 'GOAT_PURCHASE',
                  classification: 'INVESTMENT',
                  amountEtb: input.acquisitionPriceEtb,
                  paymentMethod: 'CASH',
                  referenceNumber: null,
                  counterparty: input.acquisitionSourceDetail ?? null,
                  description: `Acquisition cost for ${tagNumber}`,
                  recordedByName: 'Test Staff',
                  receiptUrl: null,
                  receiptFileName: null,
                  notes: null,
                },
              ]
            : [],
      };

      goats.set(id, record);
      return toSummary(record);
    },

    async registerNewbornKid(input) {
      const mother = goats.get(input.motherId);
      if (!mother) throw notFound('Biological mother goat not found');
      if (mother.sex !== 'FEMALE') {
        throw badRequest(
          `Biological mother (${mother.tagNumber}) must be a registered FEMALE goat`
        );
      }

      const father = input.fatherId ? goats.get(input.fatherId) ?? null : null;
      if (input.fatherId && !father) {
        throw notFound('Father goat not found');
      }
      if (father && father.sex !== 'MALE' && father.sex !== 'UNKNOWN') {
        throw badRequest('Selected father must be a registered MALE goat');
      }
      if (father && father.id === mother.id) {
        throw badRequest('Mother and Father cannot be the same goat');
      }

      const fosterMother = input.fosterMotherId
        ? goats.get(input.fosterMotherId) ?? null
        : null;
      if (input.fosterMotherId && !fosterMother) {
        throw notFound('Foster / nursing mother goat not found');
      }
      if (fosterMother && fosterMother.sex !== 'FEMALE') {
        throw badRequest('Foster / nursing mother must be a registered FEMALE goat');
      }

      const birthRecordId = `br-${randomUUID()}`;
      const birthDateIso = input.birthDate.toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      const createdKids: Array<{
        kidRecordId: string;
        kidTagNumber: string;
        birthStatus: string;
        goat: GoatSummaryDto | null;
      }> = [];

      for (const kidInput of input.kids) {
        kidSequence += 1;
        const kidTagNumber = formatSequentialKidId(kidSequence);
        const kidRecordId = `kr-${randomUUID()}`;
        let createdSummary: GoatSummaryDto | null = null;
        let primaryPhotoUrl: string | null = null;

        if (kidInput.birthStatus === 'ALIVE') {
          const id = `goat-${randomUUID()}`;
          primaryPhotoUrl = kidInput.photoDataUrl
            ? `/uploads/${kidTagNumber}.jpg`
            : null;
          const age = calculateAgeSummary(input.birthDate);
          const storedKid: StoredGoat = {
            id,
            tagNumber: kidTagNumber,
            name: kidInput.name ?? null,
            primaryPhotoUrl,
            sex: kidInput.sex,
            breed: kidInput.breed ?? mother.breed,
            dateOfBirth: birthDateIso,
            isBirthDateEstimated: false,
            ageDisplay: age.ageDisplay,
            ageMonths: age.ageMonths,
            acquisitionDate: birthDateIso,
            acquisitionSource: 'BORN_ON_FARM',
            acquisitionSourceDetail: null,
            acquisitionPriceEtb: null,
            initialWeightKg: kidInput.birthWeightKg ?? null,
            currentWeightKg: kidInput.birthWeightKg ?? null,
            status: 'ACTIVE',
            penName: input.penName ?? mother.penName ?? null,
            motherId: mother.id,
            motherTagNumber: mother.tagNumber,
            motherName: mother.name,
            fatherId: father?.id ?? null,
            fatherTagNumber: father?.tagNumber ?? null,
            fatherName: father?.name ?? null,
            fosterMotherId: fosterMother?.id ?? null,
            fosterMotherTagNumber: fosterMother?.tagNumber ?? null,
            fosterMotherName: fosterMother?.name ?? null,
            soldAt: null,
            deceasedAt: null,
            notes: kidInput.notes ?? null,
            createdAt: nowIso,
            updatedAt: nowIso,
            photos: primaryPhotoUrl
              ? [
                  {
                    id: `ph-${randomUUID()}`,
                    photoUrl: primaryPhotoUrl,
                    caption: 'Newborn registration photo',
                    isPrimary: true,
                    takenAt: birthDateIso,
                    createdAt: nowIso,
                    uploadedByName: 'Test Staff',
                  },
                ]
              : [],
            weights: [],
            transactions: [],
          };
          goats.set(id, storedKid);
          createdSummary = toSummary(storedKid);
        }

        const existingBirthKids = birthKidsByParent.get(mother.id) ?? [];
        existingBirthKids.unshift({
          id: kidRecordId,
          kidTagNumber,
          kidGoatId: createdSummary?.id ?? null,
          name: kidInput.name ?? null,
          sex: kidInput.sex,
          birthDate: birthDateIso,
          birthWeightKg: kidInput.birthWeightKg ?? null,
          birthStatus: kidInput.birthStatus,
          currentStatus: createdSummary?.status ?? null,
          primaryPhotoUrl,
        });
        birthKidsByParent.set(mother.id, existingBirthKids);

        createdKids.push({
          kidRecordId,
          kidTagNumber,
          birthStatus: kidInput.birthStatus,
          goat: createdSummary,
        });
      }

      return {
        birthRecordId,
        motherId: mother.id,
        kids: createdKids,
      };
    },

    async assignFosterMother(id, fosterMotherId) {
      const goat = goats.get(id);
      if (!goat) throw notFound('Goat not found');

      if (!fosterMotherId) {
        goat.fosterMotherId = null;
        goat.fosterMotherTagNumber = null;
        goat.fosterMotherName = null;
        goat.updatedAt = new Date().toISOString();
        return toSummary(goat);
      }

      if (fosterMotherId === id) {
        throw badRequest('A goat cannot be its own foster mother');
      }
      const foster = goats.get(fosterMotherId);
      if (!foster) throw notFound('Foster / nursing mother goat not found');
      if (foster.sex !== 'FEMALE') {
        throw badRequest(
          'Foster / nursing mother must be a registered FEMALE goat'
        );
      }

      // Biological motherId strictly preserved!
      goat.fosterMotherId = foster.id;
      goat.fosterMotherTagNumber = foster.tagNumber;
      goat.fosterMotherName = foster.name;
      goat.updatedAt = new Date().toISOString();
      return toSummary(goat);
    },

    async getGoatProfile(id, role) {
      const goat = goats.get(id);
      if (!goat) throw notFound('Goat not found');

      const canViewFinance = hasPermission(role, 'finance:read');
      const canEdit = hasPermission(role, 'herd:write');

      const offspring = Array.from(goats.values())
        .filter((g) => g.motherId === goat.id || g.fatherId === goat.id)
        .map((g) => ({
          ...toParentRef(g),
          dateOfBirth: g.dateOfBirth,
          relationRole:
            g.motherId === goat.id
              ? ('MATERNAL' as const)
              : ('PATERNAL' as const),
        }));

      const totalExpense = goat.transactions.reduce(
        (acc, t) => acc + (t.type === 'EXPENSE' ? t.amountEtb : 0),
        0
      );

      const motherNode = goat.motherId ? goats.get(goat.motherId) ?? null : null;
      const fatherNode = goat.fatherId ? goats.get(goat.fatherId) ?? null : null;
      const fosterNode = goat.fosterMotherId
        ? goats.get(goat.fosterMotherId) ?? null
        : null;

      return {
        goat: {
          ...toSummary(goat),
          acquisitionSourceDetail: goat.acquisitionSourceDetail,
          soldAt: goat.soldAt,
          deceasedAt: goat.deceasedAt,
          notes: goat.notes,
        },
        photos: goat.photos,
        family: {
          mother: motherNode ? toParentRef(motherNode) : null,
          father: fatherNode ? toParentRef(fatherNode) : null,
          fosterMother: fosterNode ? toParentRef(fosterNode) : null,
          grandparents: {
            maternalGrandmother:
              motherNode?.motherId && goats.has(motherNode.motherId)
                ? toParentRef(goats.get(motherNode.motherId)!)
                : null,
            maternalGrandfather:
              motherNode?.fatherId && goats.has(motherNode.fatherId)
                ? toParentRef(goats.get(motherNode.fatherId)!)
                : null,
            paternalGrandmother:
              fatherNode?.motherId && goats.has(fatherNode.motherId)
                ? toParentRef(goats.get(fatherNode.motherId)!)
                : null,
            paternalGrandfather:
              fatherNode?.fatherId && goats.has(fatherNode.fatherId)
                ? toParentRef(goats.get(fatherNode.fatherId)!)
                : null,
          },
          offspring,
          birthKids: birthKidsByParent.get(goat.id) ?? [],
          fosteredKids: Array.from(goats.values())
            .filter((g) => g.fosterMotherId === goat.id)
            .map((g) => ({
              ...toParentRef(g),
              dateOfBirth: g.dateOfBirth,
              biologicalMotherTagNumber: g.motherTagNumber,
            })),
          siblings: [],
          originBirth: null,
        },
        breedingHistory: [],
        pregnancyHistory: [],
        birthHistory: { asParent: [], ownBirth: null },
        healthHistory: { clinicalCases: [], treatments: [], dewormings: [] },
        vaccinationHistory: [],
        weightHistory: goat.weights,
        financialHistory: canViewFinance
          ? {
              currency: 'ETB',
              acquisitionPriceEtb: goat.acquisitionPriceEtb,
              totalIncomeEtb: 0,
              totalExpenseEtb: totalExpense,
              netEtb: -totalExpense,
              transactions: goat.transactions,
            }
          : null,
        permissions: { canEdit, canViewFinance },
      };
    },

    async updateGoat(id, input, _userId) {
      const existing = goats.get(id);
      if (!existing) throw notFound('Goat not found');

      const nextMotherId =
        input.motherId !== undefined ? input.motherId : existing.motherId;
      const nextFatherId =
        input.fatherId !== undefined ? input.fatherId : existing.fatherId;
      assertNoCycle(existing.id, nextMotherId, nextFatherId);

      const mother = nextMotherId ? goats.get(nextMotherId) ?? null : null;
      const father = nextFatherId ? goats.get(nextFatherId) ?? null : null;

      if (input.name !== undefined) existing.name = input.name;
      if (input.sex !== undefined) existing.sex = input.sex;
      if (input.breed !== undefined) existing.breed = input.breed;
      if (input.status !== undefined) existing.status = input.status;
      if (input.penName !== undefined) existing.penName = input.penName;
      if (input.notes !== undefined) existing.notes = input.notes;
      if (input.acquisitionPriceEtb !== undefined) {
        existing.acquisitionPriceEtb = input.acquisitionPriceEtb;
      }
      existing.motherId = mother?.id ?? null;
      existing.motherTagNumber = mother?.tagNumber ?? null;
      existing.motherName = mother?.name ?? null;
      existing.fatherId = father?.id ?? null;
      existing.fatherTagNumber = father?.tagNumber ?? null;
      existing.fatherName = father?.name ?? null;
      existing.updatedAt = new Date().toISOString();

      return toSummary(existing);
    },

    async uploadGoatPhoto(id, input) {
      const existing = goats.get(id);
      if (!existing) throw notFound('Goat not found');
      const photoUrl = input.photoUrl ?? `/uploads/${existing.tagNumber}/extra.jpg`;
      if (input.isPrimary || !existing.primaryPhotoUrl) {
        existing.photos.forEach((p) => (p.isPrimary = false));
        existing.primaryPhotoUrl = photoUrl;
      }
      const photo = {
        id: `ph-${randomUUID()}`,
        photoUrl,
        caption: input.caption ?? null,
        isPrimary: input.isPrimary || existing.photos.length === 0,
        takenAt: null,
        createdAt: new Date().toISOString(),
        uploadedByName: 'Test Staff',
      };
      existing.photos.unshift(photo);
      return photo;
    },

    async setPrimaryPhoto(id, photoId) {
      const existing = goats.get(id);
      if (!existing) throw notFound('Goat not found');
      const target = existing.photos.find((p) => p.id === photoId);
      if (!target) throw notFound('Photo not found');
      existing.photos.forEach((p) => (p.isPrimary = p.id === photoId));
      existing.primaryPhotoUrl = target.photoUrl;
    },

    async replaceGoatPhoto(id, photoId, input) {
      const existing = goats.get(id);
      if (!existing) throw notFound('Goat not found');
      const target = existing.photos.find((p) => p.id === photoId);
      if (!target) throw notFound('Photo not found');
      const nextUrl =
        input.photoUrl ?? `/uploads/${existing.tagNumber}/replaced-${photoId}.jpg`;
      target.photoUrl = nextUrl;
      if (input.caption !== undefined) {
        target.caption = input.caption;
      }
      if (input.isPrimary) {
        existing.photos.forEach((p) => (p.isPrimary = p.id === photoId));
      }
      if (target.isPrimary) {
        existing.primaryPhotoUrl = nextUrl;
      }
      return target;
    },

    async deleteGoatPhoto(id, photoId) {
      const existing = goats.get(id);
      if (!existing) throw notFound('Goat not found');
      const idx = existing.photos.findIndex((p) => p.id === photoId);
      if (idx === -1) throw notFound('Photo not found');
      const [removed] = existing.photos.splice(idx, 1);
      if (removed.isPrimary) {
        const next = existing.photos[0];
        if (next) {
          next.isPrimary = true;
          existing.primaryPhotoUrl = next.photoUrl;
        } else {
          existing.primaryPhotoUrl = null;
        }
      }
    },
  };
}

async function startGoatsTestServer() {
  const service = createInMemoryGoatsService();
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
  router.use('/goats', createGoatsRouter(service, verifier));
  const app = createApp(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;

  return {
    baseUrl: `http://127.0.0.1:${addr.port}/api/v1`,
    makeToken: (role: UserRole) =>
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
      ),
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

test('ID formatter, sequence parser, and age calculation handle edge cases cleanly', () => {
  assert.equal(formatSequentialGoatId(1), 'GOAT-0001');
  assert.equal(formatSequentialGoatId(42), 'GOAT-0042');
  assert.equal(formatSequentialGoatId(10500), 'GOAT-10500');

  assert.equal(extractGoatIdNumber('GOAT-0003'), 3);
  assert.equal(extractGoatIdNumber('goat-0120'), 120);
  assert.equal(extractGoatIdNumber('AGF-2024-0001'), null);

  assert.equal(calculateAgeSummary(null).ageDisplay, 'Unknown');
  const asOf = new Date('2026-12-17T00:00:00.000Z');
  assert.equal(
    calculateAgeSummary(new Date('2026-12-02T00:00:00.000Z'), asOf).ageDisplay,
    '15d'
  );
  assert.equal(
    calculateAgeSummary(new Date('2025-09-12T00:00:00.000Z'), asOf).ageDisplay,
    '1y 3m'
  );
});

test('photo upload helper validates image magic bytes and rejects spoofed payloads', async () => {
  // Minimal valid 1x1 transparent PNG
  const validPngBase64 =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const saved = await saveGoatPhotoDataUrl(
    'TEST-GOAT-9999',
    `data:image/png;base64,${validPngBase64}`
  );
  assert.ok(saved.photoUrl.startsWith('/uploads/goats/TEST-GOAT-9999/'));

  await assert.rejects(() =>
    saveGoatPhotoDataUrl(
      'TEST-GOAT-9999',
      'data:image/png;base64,Tm90QVBOR0ZpbGU='
    )
  );

  // Clean up test upload folder
  await rm(path.join(getUploadsRoot(), 'goats', 'TEST-GOAT-9999'), {
    recursive: true,
    force: true,
  });
});

test('goat registration, sequential ID generation, search, pagination, CSV export, profile tabs, and lineage editing', async () => {
  const srv = await startGoatsTestServer();
  const mgrToken = srv.makeToken('MANAGER');
  const vetToken = srv.makeToken('VETERINARIAN');
  const workerToken = srv.makeToken('ATTENDANT');

  try {
    // 1. Preview next auto-generated ID
    const preview1 = await fetch(`${srv.baseUrl}/goats/next-id`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    assert.equal(preview1.status, 200);
    assert.equal(((await preview1.json()) as { nextTagNumber: string }).nextTagNumber, 'GOAT-0001');

    // Veterinarian cannot register a new goat (403), Manager & Farm Worker can
    const vetAttempt = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({ sex: 'FEMALE', breed: 'Hararghe Highland' }),
    });
    assert.equal(vetAttempt.status, 403);

    // 2. Register Mother (GOAT-0001) & Father (GOAT-0002)
    const motherRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Biftu',
        sex: 'FEMALE',
        breed: 'Hararghe Highland',
        dateOfBirth: '2023-05-01',
        acquisitionSource: 'PURCHASED',
        acquisitionPriceEtb: 7200,
        initialWeightKg: 31.5,
        status: 'ACTIVE',
        penName: 'Breeding Pen A',
      }),
    });
    assert.equal(motherRes.status, 201);
    const mother = ((await motherRes.json()) as { goat: GoatSummaryDto }).goat;
    assert.equal(mother.tagNumber, 'GOAT-0001');

    const fatherRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${workerToken}`,
      },
      body: JSON.stringify({
        name: 'Abdi',
        sex: 'MALE',
        breed: 'Boer Cross',
        dateOfBirth: '2023-03-10',
        initialWeightKg: 48.0,
        status: 'ACTIVE',
        penName: 'Breeding Pen A',
      }),
    });
    assert.equal(fatherRes.status, 201);
    const father = ((await fatherRes.json()) as { goat: GoatSummaryDto }).goat;
    assert.equal(father.tagNumber, 'GOAT-0002');

    // 3. Register Kid (GOAT-0003) linked to Mother & Father
    const kidRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Tulu',
        sex: 'MALE',
        breed: 'Boer × Hararghe Cross',
        dateOfBirth: '2026-09-12',
        acquisitionSource: 'BORN_ON_FARM',
        initialWeightKg: 3.4,
        motherId: mother.id,
        fatherId: father.id,
        penName: 'Growing Pen C',
      }),
    });
    assert.equal(kidRes.status, 201);
    const kid = ((await kidRes.json()) as { goat: GoatSummaryDto }).goat;
    assert.equal(kid.tagNumber, 'GOAT-0003');
    assert.equal(kid.motherTagNumber, 'GOAT-0001');
    assert.equal(kid.fatherTagNumber, 'GOAT-0002');

    // Next ID preview never reuses existing IDs
    const preview4 = await fetch(`${srv.baseUrl}/goats/next-id`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    assert.equal(((await preview4.json()) as { nextTagNumber: string }).nextTagNumber, 'GOAT-0004');

    // 4. Search, filter, sort & paginate
    const searchRes = await fetch(
      `${srv.baseUrl}/goats?search=Biftu&status=ACTIVE&sex=FEMALE`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    assert.equal(searchRes.status, 200);
    const searchBody = (await searchRes.json()) as {
      items: GoatSummaryDto[];
      pagination: { total: number };
    };
    assert.equal(searchBody.pagination.total, 1);
    assert.equal(searchBody.items[0].tagNumber, 'GOAT-0001');

    const pagedRes = await fetch(
      `${srv.baseUrl}/goats?sortBy=tagNumber&sortOrder=asc&page=2&pageSize=2`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    const pagedBody = (await pagedRes.json()) as {
      items: GoatSummaryDto[];
      pagination: { page: number; totalPages: number; total: number };
    };
    assert.equal(pagedBody.pagination.total, 3);
    assert.equal(pagedBody.pagination.totalPages, 2);
    assert.equal(pagedBody.items.length, 1);
    assert.equal(pagedBody.items[0].tagNumber, 'GOAT-0003');

    // 5. CSV export
    const csvRes = await fetch(`${srv.baseUrl}/goats/export?search=GOAT-0001`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes('Goat ID,Name'));
    assert.ok(csvText.includes('GOAT-0001,Biftu'));

    // 6. Full 10-tab profile retrieval + RBAC financial restriction
    const mgrProfileRes = await fetch(`${srv.baseUrl}/goats/${mother.id}`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    assert.equal(mgrProfileRes.status, 200);
    const mgrProfile = (await mgrProfileRes.json()) as GoatProfileDto;
    assert.equal(mgrProfile.family.offspring.length, 1);
    assert.equal(mgrProfile.family.offspring[0].tagNumber, 'GOAT-0003');
    assert.equal(mgrProfile.weightHistory.length, 1);
    assert.ok(mgrProfile.financialHistory);
    assert.equal(mgrProfile.financialHistory.totalExpenseEtb, 7200);

    const vetProfileRes = await fetch(`${srv.baseUrl}/goats/${mother.id}`, {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    const vetProfile = (await vetProfileRes.json()) as GoatProfileDto;
    assert.equal(vetProfile.permissions.canViewFinance, false);
    assert.equal(vetProfile.financialHistory, null);

    // 7. Editing goat info preserves immutable tagNumber & prevents circular lineage
    const editRes = await fetch(`${srv.baseUrl}/goats/${mother.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Biftu Updated',
        status: 'PREGNANT',
        penName: 'Maternity Pen B',
        tagNumber: 'SHOULD-BE-IGNORED',
      }),
    });
    assert.equal(editRes.status, 200);
    const editedMother = ((await editRes.json()) as { goat: GoatSummaryDto }).goat;
    assert.equal(editedMother.tagNumber, 'GOAT-0001'); // Immutable!
    assert.equal(editedMother.name, 'Biftu Updated');
    assert.equal(editedMother.status, 'PREGNANT');

    // Attempt circular pedigree: set mother's fatherId to her own son (kid)!
    const cycleAttempt = await fetch(`${srv.baseUrl}/goats/${mother.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({ fatherId: kid.id }),
    });
    assert.equal(cycleAttempt.status, 409);

    // Self-parenting rejected
    const selfParent = await fetch(`${srv.baseUrl}/goats/${mother.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({ motherId: mother.id }),
    });
    assert.equal(selfParent.status, 400);
  } finally {
    await srv.close();
  }
});

test('newborn kid auto-ID, two-way biological family links, foster mother separation, and photo replace/delete workflows', async () => {
  const srv = await startGoatsTestServer();
  const mgrToken = srv.makeToken('MANAGER');

  try {
    // Register mother (GOAT-0001), foster doe (GOAT-0002), and father (GOAT-0003)
    const bioMotherRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Amina',
        sex: 'FEMALE',
        breed: 'Hararghe Highland',
        status: 'ACTIVE',
      }),
    });
    const bioMother = ((await bioMotherRes.json()) as { goat: GoatSummaryDto }).goat;

    const fosterDoeRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Halima',
        sex: 'FEMALE',
        breed: 'Somali',
        status: 'LACTATING',
      }),
    });
    const fosterDoe = ((await fosterDoeRes.json()) as { goat: GoatSummaryDto }).goat;

    const fatherRes = await fetch(`${srv.baseUrl}/goats`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Daba',
        sex: 'MALE',
        breed: 'Boer Cross',
        status: 'ACTIVE',
      }),
    });
    const father = ((await fatherRes.json()) as { goat: GoatSummaryDto }).goat;

    // Next sequential KID tag preview
    const nextKidRes = await fetch(`${srv.baseUrl}/goats/next-kid-id`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    assert.equal(nextKidRes.status, 200);
    assert.equal(
      ((await nextKidRes.json()) as { nextKidTagNumber: string }).nextKidTagNumber,
      'KID-0001'
    );

    // Reject registering a newborn kid with a MALE animal selected as mother
    const badMotherRes = await fetch(`${srv.baseUrl}/goats/register-kid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        motherId: father.id,
        birthDate: '2026-04-01',
        birthType: 'SINGLE',
        kids: [{ sex: 'FEMALE', birthStatus: 'ALIVE', colostrumGiven: true }],
      }),
    });
    assert.equal(badMotherRes.status, 400);

    // Register twins (1 live kid KID-0001 + 1 stillborn record KID-0002)
    const twinBirthRes = await fetch(`${srv.baseUrl}/goats/register-kid`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        motherId: bioMother.id,
        fatherId: father.id,
        birthDate: '2026-04-01',
        birthType: 'TWINS',
        deliveryType: 'NORMAL',
        kids: [
          {
            name: 'Burka',
            sex: 'FEMALE',
            birthWeightKg: 2.6,
            birthStatus: 'ALIVE',
            colostrumGiven: true,
            photoDataUrl: '/uploads/twin-placeholder.jpg',
          },
          {
            sex: 'MALE',
            birthWeightKg: 1.9,
            birthStatus: 'STILLBORN',
            colostrumGiven: false,
          },
        ],
      }),
    });
    assert.equal(twinBirthRes.status, 201);
    const twinPayload = (await twinBirthRes.json()) as {
      birthRecordId: string;
      kids: Array<{
        kidTagNumber: string;
        birthStatus: string;
        goat: GoatSummaryDto | null;
      }>;
    };
    assert.equal(twinPayload.kids[0].kidTagNumber, 'KID-0001');
    assert.ok(twinPayload.kids[0].goat);
    assert.equal(twinPayload.kids[0].goat!.motherId, bioMother.id);
    assert.equal(twinPayload.kids[1].kidTagNumber, 'KID-0002');
    assert.equal(twinPayload.kids[1].goat, null); // Stillborn preserved without active herd row

    const liveKidId = twinPayload.kids[0].goat!.id;

    // Move live kid to foster/nursing mother & verify biological motherId is NEVER changed
    const fosterAssignRes = await fetch(
      `${srv.baseUrl}/goats/${liveKidId}/foster-mother`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({ fosterMotherId: fosterDoe.id }),
      }
    );
    assert.equal(fosterAssignRes.status, 200);
    const updatedKid = ((await fosterAssignRes.json()) as { goat: GoatSummaryDto })
      .goat;
    assert.equal(updatedKid.motherId, bioMother.id);
    assert.equal(updatedKid.fosterMotherId, fosterDoe.id);

    // Verify two-way profiles: Biological Mother shows both twins (live + stillborn)
    const bioMotherProfileRes = await fetch(
      `${srv.baseUrl}/goats/${bioMother.id}`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    const bioMotherProfile = (await bioMotherProfileRes.json()) as GoatProfileDto;
    assert.equal(bioMotherProfile.family.birthKids.length, 2);
    assert.equal(bioMotherProfile.family.offspring.length, 1);

    // Foster Doe shows live kid under fosteredKids, NOT biological offspring
    const fosterProfileRes = await fetch(
      `${srv.baseUrl}/goats/${fosterDoe.id}`,
      { headers: { Authorization: `Bearer ${mgrToken}` } }
    );
    const fosterProfile = (await fosterProfileRes.json()) as GoatProfileDto;
    assert.equal(fosterProfile.family.offspring.length, 0);
    assert.equal(fosterProfile.family.fosteredKids.length, 1);
    assert.equal(fosterProfile.family.fosteredKids[0].tagNumber, 'KID-0001');
    assert.equal(
      fosterProfile.family.fosteredKids[0].biologicalMotherTagNumber,
      bioMother.tagNumber
    );

    // Kid profile shows biological mother, biological father, AND separate foster mother
    const kidProfileRes = await fetch(`${srv.baseUrl}/goats/${liveKidId}`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    const kidProfile = (await kidProfileRes.json()) as GoatProfileDto;
    assert.equal(kidProfile.family.mother?.id, bioMother.id);
    assert.equal(kidProfile.family.father?.id, father.id);
    assert.equal(kidProfile.family.fosterMother?.id, fosterDoe.id);

    // Photo management: add second photo, replace primary photo, delete secondary photo
    const addPhotoRes = await fetch(
      `${srv.baseUrl}/goats/${bioMother.id}/photos`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({
          photoUrl: '/uploads/amina-1.jpg',
          caption: 'Initial profile view',
          isPrimary: true,
        }),
      }
    );
    assert.equal(addPhotoRes.status, 201);
    const firstPhoto = (
      (await addPhotoRes.json()) as { photo: GoatProfileDto['photos'][number] }
    ).photo;

    const replacePhotoRes = await fetch(
      `${srv.baseUrl}/goats/${bioMother.id}/photos/${firstPhoto.id}`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({
          photoUrl: '/uploads/amina-replaced.jpg',
          caption: 'Updated profile portrait',
        }),
      }
    );
    assert.equal(replacePhotoRes.status, 200);
    const replacedPhoto = (
      (await replacePhotoRes.json()) as {
        photo: GoatProfileDto['photos'][number];
      }
    ).photo;
    assert.equal(replacedPhoto.photoUrl, '/uploads/amina-replaced.jpg');
    assert.equal(replacedPhoto.caption, 'Updated profile portrait');

    const deletePhotoRes = await fetch(
      `${srv.baseUrl}/goats/${bioMother.id}/photos/${firstPhoto.id}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${mgrToken}` },
      }
    );
    assert.equal(deletePhotoRes.status, 200);

    const refreshedMother = (await (
      await fetch(`${srv.baseUrl}/goats/${bioMother.id}`, {
        headers: { Authorization: `Bearer ${mgrToken}` },
      })
    ).json()) as GoatProfileDto;
    assert.equal(refreshedMother.photos.length, 0);
    assert.equal(refreshedMother.goat.primaryPhotoUrl, null);
  } finally {
    await srv.close();
  }
});

test('stored goat photos can be read and safely deleted without allowing traversal', async () => {
  const pngHeader = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const dataUrl = `data:image/png;base64,${pngHeader.toString('base64')}`;
  const saved = await saveGoatPhotoDataUrl('GOAT-DELTEST', dataUrl);

  try {
    const stored = await readStoredUpload(saved.storageKey);
    assert.equal(stored?.contentType, 'image/png');
    assert.deepEqual(stored?.body, pngHeader);

    await deleteStoredGoatPhoto(saved.storageKey);
    assert.equal(await readStoredUpload(saved.storageKey), null);
    await deleteStoredGoatPhoto('../../outside.png');
    assert.equal(await readStoredUpload('../../outside.png'), null);
  } finally {
    await rm(path.join(getUploadsRoot(), 'goats', 'GOAT-DELTEST'), {
      recursive: true,
      force: true,
    });
  }
});
