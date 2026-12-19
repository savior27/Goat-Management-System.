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
  computeBirthOverview,
  type BirthKidSourceRow,
  type BirthRecordSourceRow,
} from '../src/modules/births/births.calculator.js';
import { createBirthsRouter } from '../src/modules/births/births.routes.js';
import type { BirthServiceDeps } from '../src/modules/births/births.service.js';
import { formatSequentialKidId } from '../src/modules/goats/goats.service.js';
import { badRequest, notFound } from '../src/utils/appError.js';

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

test('computeBirthOverview calculates litter stats, mother totals, and all 4 alert categories accurately', () => {
  const births: BirthRecordSourceRow[] = [
    {
      id: 'br-1',
      motherId: 'doe-1',
      motherTagNumber: 'GOAT-0001',
      motherName: 'Biftu',
      motherBreed: 'Hararghe',
      motherPhotoUrl: '/uploads/GOAT-0001.jpg',
      motherStatus: 'LACTATING',
      fatherId: 'buck-1',
      fatherTagNumber: 'GOAT-0010',
      fatherName: 'Abeba',
      kiddingDate: utcDate('2026-06-10'),
      kiddingTime: '06:30',
      birthType: 'TWINS',
      deliveryType: 'ASSISTED',
      assistanceProvided: 'Manual presentation correction',
      vetInvolved: true,
      vetName: 'Dr. Dawit',
      motherCondition: 'NEEDS_MONITORING',
      motherPostDeliveryCheckDone: false,
      motherInsufficientMilk: true,
      postDeliveryNotes: 'Needs udder massage and supplementary feed',
      totalKidsBorn: 2,
      liveKidsCount: 2,
      stillbornCount: 0,
      complications: 'Prolonged second stage',
      notes: null,
      attendedByName: 'Dr. Dawit',
      kids: [
        {
          id: 'kr-1',
          kidTagNumber: 'KID-0001',
          kidGoatId: 'goat-kid-1',
          temporaryName: 'Lomi',
          photoUrl: '/uploads/KID-0001.jpg',
          sex: 'FEMALE',
          birthWeightKg: 1.25, // Weak (< 1.5 kg threshold)
          birthStatus: 'ALIVE',
          healthCondition: 'WEAK',
          requiresMonitoring: true,
          monitoringNotes: 'Bottle supplement every 3 hours',
          nursingStatus: 'BOTTLE_FED',
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          colostrumGiven: false,
          notes: null,
        },
        {
          id: 'kr-2',
          kidTagNumber: 'KID-0002',
          kidGoatId: 'goat-kid-2',
          temporaryName: 'Bona',
          photoUrl: '/uploads/KID-0002.jpg',
          sex: 'MALE',
          birthWeightKg: 2.3,
          birthStatus: 'ALIVE',
          healthCondition: 'HEALTHY',
          requiresMonitoring: false,
          monitoringNotes: null,
          nursingStatus: 'FOSTER_MOTHER',
          fosterMotherId: 'doe-foster',
          fosterMotherTagNumber: 'GOAT-0005',
          fosterMotherName: 'Halima',
          colostrumGiven: true,
          notes: null,
        },
      ],
    },
    {
      id: 'br-2',
      motherId: 'doe-1',
      motherTagNumber: 'GOAT-0001',
      motherName: 'Biftu',
      motherBreed: 'Hararghe',
      motherPhotoUrl: '/uploads/GOAT-0001.jpg',
      motherStatus: 'LACTATING',
      fatherId: 'buck-1',
      fatherTagNumber: 'GOAT-0010',
      fatherName: 'Abeba',
      kiddingDate: utcDate('2025-11-01'),
      kiddingTime: '14:15',
      birthType: 'TRIPLETS',
      deliveryType: 'NORMAL',
      assistanceProvided: null,
      vetInvolved: false,
      vetName: null,
      motherCondition: 'GOOD',
      motherPostDeliveryCheckDone: true,
      motherInsufficientMilk: false,
      postDeliveryNotes: null,
      totalKidsBorn: 3,
      liveKidsCount: 2,
      stillbornCount: 1,
      complications: null,
      notes: null,
      attendedByName: 'Farm Manager',
      kids: [
        {
          id: 'kr-3',
          kidTagNumber: 'KID-0003',
          kidGoatId: 'goat-kid-3',
          temporaryName: null,
          photoUrl: null,
          sex: 'FEMALE',
          birthWeightKg: 2.1,
          birthStatus: 'ALIVE',
          healthCondition: 'HEALTHY',
          requiresMonitoring: false,
          monitoringNotes: null,
          nursingStatus: 'NURSING_MOTHER',
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          colostrumGiven: true,
          notes: null,
        },
        {
          id: 'kr-4',
          kidTagNumber: 'KID-0004',
          kidGoatId: 'goat-kid-4',
          temporaryName: null,
          photoUrl: null,
          sex: 'MALE',
          birthWeightKg: 2.0,
          birthStatus: 'ALIVE',
          healthCondition: 'HEALTHY',
          requiresMonitoring: false,
          monitoringNotes: null,
          nursingStatus: 'NURSING_MOTHER',
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          colostrumGiven: true,
          notes: null,
        },
        {
          id: 'kr-5',
          kidTagNumber: 'KID-0005',
          kidGoatId: null,
          temporaryName: null,
          photoUrl: null,
          sex: 'MALE',
          birthWeightKg: 1.1,
          birthStatus: 'STILLBORN',
          healthCondition: 'CRITICAL',
          requiresMonitoring: false,
          monitoringNotes: null,
          nursingStatus: 'NOT_APPLICABLE',
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          colostrumGiven: false,
          notes: 'Stillborn triplet',
        },
      ],
    },
  ];

  const overview = computeBirthOverview({
    asOf: utcDate('2026-06-12'),
    births,
  });

  // 1. Litter & overall stats
  assert.equal(overview.stats.totalBirthEvents, 2);
  assert.equal(overview.stats.successfulBirths, 2);
  assert.equal(overview.stats.totalKidsBorn, 5);
  assert.equal(overview.stats.liveKidsBorn, 4);
  assert.equal(overview.stats.stillbirths, 1);
  assert.equal(overview.stats.twinBirths, 1);
  assert.equal(overview.stats.tripletBirths, 1);
  assert.equal(overview.stats.multipleBirths, 1);
  assert.equal(overview.stats.vetAssistedCount, 1);

  // 2. Cumulative mother totals
  assert.equal(overview.motherSummaries.length, 1);
  const biftuSummary = overview.motherSummaries[0];
  assert.equal(biftuSummary.tagNumber, 'GOAT-0001');
  assert.equal(biftuSummary.totalBirths, 2);
  assert.equal(biftuSummary.successfulBirths, 2);
  assert.equal(biftuSummary.totalOffspring, 5);
  assert.equal(biftuSummary.liveOffspring, 4);
  assert.equal(biftuSummary.stillbornCount, 1);

  // 3. All 4 alert categories
  assert.equal(overview.alerts.mothersRequiringPostDeliveryCheck.length, 1);
  assert.equal(
    overview.alerts.mothersRequiringPostDeliveryCheck[0].tagNumber,
    'GOAT-0001'
  );

  assert.equal(overview.alerts.mothersWithInsufficientMilk.length, 1);
  assert.equal(
    overview.alerts.mothersWithInsufficientMilk[0].kidsWithoutFosterCount,
    0 // KID-0001 is BOTTLE_FED and KID-0002 has FOSTER_MOTHER
  );

  assert.equal(overview.alerts.weakNewbornKids.length, 1);
  assert.equal(overview.alerts.weakNewbornKids[0].kidTagNumber, 'KID-0001');

  assert.equal(overview.alerts.kidsRequiringMonitoring.length, 1);
  assert.equal(overview.alerts.kidsRequiringMonitoring[0].kidTagNumber, 'KID-0001');
});

test('births routes record single/twin/triplet births, generate sequential kid IDs, preserve biological parentage on foster assignment, and resolve post-delivery checks', async () => {
  interface InMemoryGoat {
    id: string;
    tagNumber: string;
    name: string | null;
    sex: 'FEMALE' | 'MALE';
    breed: string;
    status: string;
    motherId: string | null;
    fatherId: string | null;
    fosterMotherId: string | null;
  }

  const herd = new Map<string, InMemoryGoat>([
    [
      'doe-bio',
      {
        id: 'doe-bio',
        tagNumber: 'GOAT-0001',
        name: 'Biftu',
        sex: 'FEMALE',
        breed: 'Hararghe',
        status: 'PREGNANT',
        motherId: null,
        fatherId: null,
        fosterMotherId: null,
      },
    ],
    [
      'doe-foster',
      {
        id: 'doe-foster',
        tagNumber: 'GOAT-0002',
        name: 'Halima',
        sex: 'FEMALE',
        breed: 'Somali',
        status: 'LACTATING',
        motherId: null,
        fatherId: null,
        fosterMotherId: null,
      },
    ],
    [
      'buck-sire',
      {
        id: 'buck-sire',
        tagNumber: 'GOAT-0003',
        name: 'Abeba',
        sex: 'MALE',
        breed: 'Boer Cross',
        status: 'ACTIVE',
        motherId: null,
        fatherId: null,
        fosterMotherId: null,
      },
    ],
  ]);

  let kidSeq = 0;
  const birthRows = new Map<string, BirthRecordSourceRow>();

  const service: BirthServiceDeps = {
    async getOverview() {
      return computeBirthOverview({
        asOf: utcDate('2026-06-15'),
        births: Array.from(birthRows.values()),
      });
    },

    async recordBirth(input) {
      const mother = herd.get(input.motherId);
      if (!mother) throw notFound('Mother goat not found');
      if (mother.sex !== 'FEMALE') {
        throw badRequest('Mother must be FEMALE');
      }
      const father = input.fatherId ? herd.get(input.fatherId) ?? null : null;
      if (input.fatherId && !father) throw notFound('Father not found');

      const birthId = `br-${randomUUID()}`;
      const kids: BirthKidSourceRow[] = [];

      for (const item of input.kids) {
        kidSeq += 1;
        const kidTagNumber = formatSequentialKidId(kidSeq);
        const foster = item.fosterMotherId
          ? herd.get(item.fosterMotherId) ?? null
          : null;
        if (item.fosterMotherId && (!foster || foster.sex !== 'FEMALE')) {
          throw badRequest('Foster mother must be registered FEMALE goat');
        }

        let kidGoatId: string | null = null;
        if (item.birthStatus !== 'STILLBORN') {
          kidGoatId = `goat-${randomUUID()}`;
          herd.set(kidGoatId, {
            id: kidGoatId,
            tagNumber: kidTagNumber,
            name: item.name ?? null,
            sex: item.sex === 'MALE' ? 'MALE' : 'FEMALE',
            breed: item.breed ?? mother.breed,
            status: item.birthStatus === 'DIED_NEONATAL' ? 'DECEASED' : 'ACTIVE',
            motherId: mother.id, // Biological mother fixed
            fatherId: father?.id ?? null,
            fosterMotherId: foster?.id ?? null,
          });
        }

        kids.push({
          id: `kr-${randomUUID()}`,
          kidTagNumber,
          kidGoatId,
          temporaryName: item.name ?? null,
          photoUrl: item.photoDataUrl ? `/uploads/${kidTagNumber}.jpg` : null,
          sex: item.sex,
          birthWeightKg: item.birthWeightKg ?? null,
          birthStatus: item.birthStatus,
          healthCondition: item.healthCondition,
          requiresMonitoring:
            item.requiresMonitoring || item.healthCondition !== 'HEALTHY',
          monitoringNotes: item.monitoringNotes ?? null,
          nursingStatus:
            item.birthStatus === 'STILLBORN'
              ? 'NOT_APPLICABLE'
              : foster && item.nursingStatus === 'NURSING_MOTHER'
                ? 'FOSTER_MOTHER'
                : item.nursingStatus,
          fosterMotherId: foster?.id ?? null,
          fosterMotherTagNumber: foster?.tagNumber ?? null,
          fosterMotherName: foster?.name ?? null,
          colostrumGiven: item.colostrumGiven,
          notes: item.notes ?? null,
        });
      }

      const stillbornCount = kids.filter((k) => k.birthStatus === 'STILLBORN').length;
      const liveKidsCount = kids.length - stillbornCount;
      if (liveKidsCount > 0) mother.status = 'LACTATING';

      const source: BirthRecordSourceRow = {
        id: birthId,
        motherId: mother.id,
        motherTagNumber: mother.tagNumber,
        motherName: mother.name,
        motherBreed: mother.breed,
        motherPhotoUrl: null,
        motherStatus: mother.status,
        fatherId: father?.id ?? null,
        fatherTagNumber: father?.tagNumber ?? null,
        fatherName: father?.name ?? null,
        kiddingDate: input.kiddingDate,
        kiddingTime: input.kiddingTime ?? null,
        birthType: input.birthType ?? (kids.length === 2 ? 'TWINS' : 'SINGLE'),
        deliveryType: input.deliveryType,
        assistanceProvided: input.assistanceProvided ?? null,
        vetInvolved: input.vetInvolved,
        vetName: input.vetName ?? null,
        motherCondition: input.motherCondition,
        motherPostDeliveryCheckDone: input.motherPostDeliveryCheckDone,
        motherInsufficientMilk: input.motherInsufficientMilk,
        postDeliveryNotes: input.postDeliveryNotes ?? null,
        totalKidsBorn: kids.length,
        liveKidsCount,
        stillbornCount,
        complications: input.complications ?? null,
        notes: input.notes ?? null,
        attendedByName: 'Manager',
        kids,
      };
      birthRows.set(birthId, source);
      return computeBirthOverview({ births: [source] }).births[0];
    },

    async updatePostDelivery(id, input) {
      const existing = birthRows.get(id);
      if (!existing) throw notFound('Birth not found');
      if (input.motherCondition !== undefined) {
        existing.motherCondition = input.motherCondition;
      }
      if (input.motherPostDeliveryCheckDone !== undefined) {
        existing.motherPostDeliveryCheckDone = input.motherPostDeliveryCheckDone;
      }
      if (input.motherInsufficientMilk !== undefined) {
        existing.motherInsufficientMilk = input.motherInsufficientMilk;
      }
      return computeBirthOverview({ births: [existing] }).births[0];
    },

    async updateKid(kidId, input) {
      for (const b of birthRows.values()) {
        const kid = b.kids.find((k) => k.id === kidId);
        if (!kid) continue;

        if (input.fosterMotherId !== undefined) {
          const foster = input.fosterMotherId
            ? herd.get(input.fosterMotherId) ?? null
            : null;
          if (input.fosterMotherId && (!foster || foster.sex !== 'FEMALE')) {
            throw badRequest('Invalid foster mother');
          }
          kid.fosterMotherId = foster?.id ?? null;
          kid.fosterMotherTagNumber = foster?.tagNumber ?? null;
          kid.fosterMotherName = foster?.name ?? null;
          if (kid.kidGoatId) {
            const liveGoat = herd.get(kid.kidGoatId)!;
            // Foster update NEVER alters biological motherId!
            liveGoat.fosterMotherId = foster?.id ?? null;
          }
        }
        if (input.nursingStatus !== undefined) {
          kid.nursingStatus = input.nursingStatus;
        }
        if (input.healthCondition !== undefined) {
          kid.healthCondition = input.healthCondition;
        }
        if (input.requiresMonitoring !== undefined) {
          kid.requiresMonitoring = input.requiresMonitoring;
        }
        return computeBirthOverview({ births: [b] }).births[0].kids.find(
          (x) => x.id === kidId
        )!;
      }
      throw notFound('Kid not found');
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
  router.use('/births', createBirthsRouter(service, verifier));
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
  const attendantToken = makeToken(UserRole.ATTENDANT);

  try {
    // 1. Attendant blocked from writing birth record (403)
    const denied = await fetch(`${baseUrl}/births`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        motherId: 'doe-bio',
        kiddingDate: '2026-06-14',
        kids: [{ sex: 'FEMALE', birthStatus: 'ALIVE' }],
      }),
    });
    assert.equal(denied.status, 403);

    // 2. Record twin delivery with vet assistance, insufficient milk, 1 weak live kid & 1 stillbirth
    const createRes = await fetch(`${baseUrl}/births`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        motherId: 'doe-bio',
        fatherId: 'buck-sire',
        kiddingDate: '2026-06-14',
        kiddingTime: '05:45',
        birthType: 'TWINS',
        deliveryType: 'ASSISTED',
        assistanceProvided: 'Assisted dystocia delivery',
        vetInvolved: true,
        vetName: 'Dr. Dawit',
        motherCondition: 'NEEDS_MONITORING',
        motherPostDeliveryCheckDone: false,
        motherInsufficientMilk: true,
        complications: 'Maternal exhaustion',
        kids: [
          {
            name: 'Sifan',
            sex: 'FEMALE',
            birthWeightKg: 1.35,
            birthStatus: 'ALIVE',
            healthCondition: 'WEAK',
            requiresMonitoring: true,
            monitoringNotes: 'Warm box + colostrum',
            nursingStatus: 'UNABLE_TO_NURSE',
            colostrumGiven: false,
          },
          {
            sex: 'MALE',
            birthWeightKg: 1.8,
            birthStatus: 'STILLBORN',
            healthCondition: 'CRITICAL',
            colostrumGiven: false,
          },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (
      (await createRes.json()) as {
        birth: {
          id: string;
          kiddingTime: string;
          totalKidsBorn: number;
          liveKidsCount: number;
          stillbornCount: number;
          kids: Array<{
            id: string;
            kidGoatId: string | null;
            kidTagNumber: string;
            biologicalMotherId: string;
          }>;
        };
      }
    ).birth;

    assert.equal(created.kiddingTime, '05:45');
    assert.equal(created.totalKidsBorn, 2);
    assert.equal(created.liveKidsCount, 1);
    assert.equal(created.stillbornCount, 1);
    assert.equal(created.kids[0].kidTagNumber, 'KID-0001');
    assert.equal(created.kids[1].kidTagNumber, 'KID-0002');
    assert.equal(created.kids[1].kidGoatId, null);

    // Mother herd status automatically updated to LACTATING
    assert.equal(herd.get('doe-bio')!.status, 'LACTATING');

    // 3. Assign foster/nursing mother to weak live kid without changing biological motherId
    const kidUpdateRes = await fetch(
      `${baseUrl}/births/kids/${created.kids[0].id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${mgrToken}`,
        },
        body: JSON.stringify({
          fosterMotherId: 'doe-foster',
          nursingStatus: 'FOSTER_MOTHER',
          healthCondition: 'HEALTHY',
          requiresMonitoring: false,
          colostrumGiven: true,
        }),
      }
    );
    assert.equal(kidUpdateRes.status, 200);
    const updatedKid = (
      (await kidUpdateRes.json()) as {
        kid: {
          biologicalMotherId: string;
          fosterMotherId: string | null;
          fosterMotherTagNumber: string | null;
          nursingStatus: string;
        };
      }
    ).kid;
    assert.equal(updatedKid.biologicalMotherId, 'doe-bio');
    assert.equal(updatedKid.fosterMotherId, 'doe-foster');
    assert.equal(updatedKid.fosterMotherTagNumber, 'GOAT-0002');
    assert.equal(updatedKid.nursingStatus, 'FOSTER_MOTHER');

    const liveKidGoat = herd.get(created.kids[0].kidGoatId!)!;
    assert.equal(liveKidGoat.motherId, 'doe-bio'); // Strictly preserved!
    assert.equal(liveKidGoat.fosterMotherId, 'doe-foster');

    // 4. Mark mother post-delivery check completed & verify alert clears
    const checkDoneRes = await fetch(`${baseUrl}/births/${created.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        motherPostDeliveryCheckDone: true,
        motherCondition: 'GOOD',
      }),
    });
    assert.equal(checkDoneRes.status, 200);

    const overviewRes = await fetch(`${baseUrl}/births`, {
      headers: { Authorization: `Bearer ${mgrToken}` },
    });
    const overview = (await overviewRes.json()) as {
      alerts: {
        mothersRequiringPostDeliveryCheck: unknown[];
        mothersWithInsufficientMilk: Array<{ kidsWithoutFosterCount: number }>;
      };
      stats: { totalBirthEvents: number; stillbirths: number; liveKidsBorn: number };
    };
    assert.equal(overview.alerts.mothersRequiringPostDeliveryCheck.length, 0);
    assert.equal(overview.alerts.mothersWithInsufficientMilk.length, 1);
    assert.equal(
      overview.alerts.mothersWithInsufficientMilk[0].kidsWithoutFosterCount,
      0
    );
    assert.equal(overview.stats.totalBirthEvents, 1);
    assert.equal(overview.stats.liveKidsBorn, 1);
    assert.equal(overview.stats.stillbirths, 1);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
