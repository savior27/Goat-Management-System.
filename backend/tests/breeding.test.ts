import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import { createBreedingRouter } from '../src/modules/breeding/breeding.routes.js';
import type {
  BreedingRecordDto,
  BreedingServiceDeps,
} from '../src/modules/breeding/breeding.service.js';
import {
  evaluateBreedingSafety,
  type PedigreeNode,
} from '../src/modules/breeding/inbreeding.js';
import { AppError } from '../src/utils/appError.js';

test('inbreeding detector identifies father-daughter, mother-son, full siblings, half siblings, grandparents, cousins, and ignores unrelated pairings', () => {
  const nodes: PedigreeNode[] = [
    { id: 'gf', tagNumber: 'GOAT-0001', name: 'Abeba Sire', sex: 'MALE', motherId: null, fatherId: null },
    { id: 'gm', tagNumber: 'GOAT-0002', name: 'Biftu Dam', sex: 'FEMALE', motherId: null, fatherId: null },
    { id: 'outSire', tagNumber: 'GOAT-0003', name: 'Harar Buck', sex: 'MALE', motherId: null, fatherId: null },
    { id: 'outDam', tagNumber: 'GOAT-0004', name: 'Tullu Doe', sex: 'FEMALE', motherId: null, fatherId: null },

    // Full siblings: daughter1 & son1 share both gm + gf
    { id: 'daughter1', tagNumber: 'GOAT-0005', name: 'Chaltu', sex: 'FEMALE', motherId: 'gm', fatherId: 'gf' },
    { id: 'son1', tagNumber: 'GOAT-0006', name: 'Bona', sex: 'MALE', motherId: 'gm', fatherId: 'gf' },

    // Half sibling doe: shares father gf with son1
    { id: 'halfSister', tagNumber: 'GOAT-0007', name: 'Sifan', sex: 'FEMALE', motherId: 'outDam', fatherId: 'gf' },

    // Granddaughter via daughter1 + outSire
    { id: 'grandDaughter', tagNumber: 'GOAT-0008', name: 'KID-0001', sex: 'FEMALE', motherId: 'daughter1', fatherId: 'outSire' },

    // Cousin male via son1 + outDam (gf & gm are grandparents, matching grandDaughter's maternal grandparents!)
    { id: 'cousinMale', tagNumber: 'GOAT-0009', name: 'KID-0002', sex: 'MALE', motherId: 'outDam', fatherId: 'son1' },

    // Completely unrelated female & male
    { id: 'extDoe', tagNumber: 'GOAT-0010', name: 'Kelema', sex: 'FEMALE', motherId: null, fatherId: null },
  ];

  // 1. Father x Daughter
  const fatherDaughter = evaluateBreedingSafety('daughter1', 'gf', nodes);
  assert.equal(fatherDaughter.safe, false);
  assert.equal(fatherDaughter.riskLevel, 'CRITICAL');
  assert.ok(fatherDaughter.warnings.some((w) => w.code === 'FATHER_DAUGHTER'));

  // 2. Mother x Son
  const motherSon = evaluateBreedingSafety('gm', 'son1', nodes);
  assert.equal(motherSon.safe, false);
  assert.equal(motherSon.riskLevel, 'CRITICAL');
  assert.ok(motherSon.warnings.some((w) => w.code === 'MOTHER_SON'));

  // 3. Full Siblings
  const fullSibs = evaluateBreedingSafety('daughter1', 'son1', nodes);
  assert.equal(fullSibs.safe, false);
  assert.equal(fullSibs.riskLevel, 'CRITICAL');
  assert.ok(fullSibs.warnings.some((w) => w.code === 'FULL_SIBLINGS'));

  // 4. Half Siblings
  const halfSibs = evaluateBreedingSafety('halfSister', 'son1', nodes);
  assert.equal(halfSibs.safe, false);
  assert.equal(halfSibs.riskLevel, 'HIGH');
  assert.ok(halfSibs.warnings.some((w) => w.code === 'HALF_SIBLINGS'));

  // 5. Grandfather x Granddaughter
  const gpGd = evaluateBreedingSafety('grandDaughter', 'gf', nodes);
  assert.equal(gpGd.safe, false);
  assert.ok(gpGd.warnings.some((w) => w.code === 'GRANDPARENT_GRANDCHILD'));

  // 6. First Cousins (share gm & gf at distance 2)
  const cousins = evaluateBreedingSafety('grandDaughter', 'cousinMale', nodes);
  assert.equal(cousins.safe, false);
  assert.ok(cousins.warnings.some((w) => w.code === 'FIRST_COUSINS'));

  // 7. Completely unrelated animals
  const safePairing = evaluateBreedingSafety('extDoe', 'outSire', nodes);
  assert.equal(safePairing.safe, true);
  assert.equal(safePairing.riskLevel, 'NONE');
  assert.equal(safePairing.warnings.length, 0);
  assert.equal(safePairing.inbreedingCoefficientPct, 0);
});

test('breeding routes block unsafe inbreeding unless explicitly acknowledged with justification, and foster mother never causes false inbreeding alarm', async () => {
  const nodes: PedigreeNode[] = [
    { id: 'doe-1', tagNumber: 'GOAT-0001', name: 'Biftu', sex: 'FEMALE', motherId: null, fatherId: null },
    { id: 'buck-1', tagNumber: 'GOAT-0002', name: 'Abeba', sex: 'MALE', motherId: null, fatherId: null },
    { id: 'daughter', tagNumber: 'KID-0001', name: 'Lomi', sex: 'FEMALE', motherId: 'doe-1', fatherId: 'buck-1' },
    // Unrelated buck whose nurse/foster mother was doe-1, but biological parents are null (foster link is separate from PedigreeNode biological parents)
    { id: 'fosterSon', tagNumber: 'KID-0002', name: 'Tola', sex: 'MALE', motherId: null, fatherId: null },
  ];
  const map = new Map(nodes.map((n) => [n.id, n]));
  const storedRecords: BreedingRecordDto[] = [];

  const service: BreedingServiceDeps = {
    async checkSafety(doeId, sireId) {
      return evaluateBreedingSafety(doeId, sireId, nodes);
    },
    async listBreedings() {
      return storedRecords;
    },
    async createBreeding(input) {
      const safety = input.sireId
        ? evaluateBreedingSafety(input.doeId, input.sireId, nodes)
        : null;

      if (safety && !safety.safe) {
        if (
          !input.acknowledgeInbreedingRisk ||
          !input.riskOverrideReason ||
          input.riskOverrideReason.length < 5
        ) {
          throw new AppError(
            `Potential inbreeding detected (${safety.riskLevel}). Confirm warning acknowledgment and reason.`,
            409,
            'INBREEDING_WARNING',
            safety
          );
        }
      }

      const doe = map.get(input.doeId)!;
      const sire = input.sireId ? map.get(input.sireId)! : null;
      const record: BreedingRecordDto = {
        id: `br-${randomUUID()}`,
        doe: { id: doe.id, tagNumber: doe.tagNumber, name: doe.name, breed: 'Hararghe' },
        sire: sire
          ? { id: sire.id, tagNumber: sire.tagNumber, name: sire.name, breed: 'Hararghe' }
          : null,
        sireExternalInfo: input.sireExternalInfo ?? null,
        breedingMethod: input.breedingMethod,
        breedingDate: input.breedingDate.toISOString().slice(0, 10),
        expectedCheckDate: '2026-04-01',
        expectedDueDate: '2026-07-30',
        outcome: 'PENDING',
        inbreedingRiskLevel: safety?.riskLevel ?? 'NONE',
        inbreedingWarningSummary: safety?.warnings.map((w) => w.title).join('; ') || null,
        riskAcknowledged: Boolean(input.acknowledgeInbreedingRisk && safety && !safety.safe),
        riskOverrideReason: input.riskOverrideReason ?? null,
        recordedByName: 'Manager',
        notes: input.notes ?? null,
        createdAt: new Date().toISOString(),
      };
      storedRecords.unshift(record);
      return { record, safety };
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
  router.use('/breeding', createBreedingRouter(service, verifier));
  const app = createApp(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
  const token = jwt.sign(
    {
      sub: 'user-MANAGER',
      email: 'manager@agaro.et',
      role: 'MANAGER',
      sid: 'sess-MANAGER',
      jti: 'MANAGER',
    },
    env.JWT_SECRET,
    { expiresIn: '1h' }
  );

  try {
    // 1. Check safety endpoint for Father (buck-1) x Daughter (daughter)
    const checkRes = await fetch(`${baseUrl}/breeding/safety-check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ doeId: 'daughter', sireId: 'buck-1' }),
    });
    assert.equal(checkRes.status, 200);
    const checkJson = (await checkRes.json()) as {
      safe: boolean;
      riskLevel: string;
      warnings: Array<{ code: string }>;
    };
    assert.equal(checkJson.safe, false);
    assert.equal(checkJson.riskLevel, 'CRITICAL');
    assert.equal(checkJson.warnings[0].code, 'FATHER_DAUGHTER');

    // 2. Attempting to silently save unsafe father-daughter mating returns 409 Conflict
    const silentUnsafeRes = await fetch(`${baseUrl}/breeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        doeId: 'daughter',
        sireId: 'buck-1',
        breedingMethod: 'NATURAL',
        breedingDate: '2026-03-01',
      }),
    });
    assert.equal(silentUnsafeRes.status, 409);

    // 3. Explicit acknowledgment with reason succeeds with audit trail stored
    const overrideRes = await fetch(`${baseUrl}/breeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        doeId: 'daughter',
        sireId: 'buck-1',
        breedingMethod: 'NATURAL',
        breedingDate: '2026-03-01',
        acknowledgeInbreedingRisk: true,
        riskOverrideReason: 'Verified pedigree entry error to be corrected after vet exam',
      }),
    });
    assert.equal(overrideRes.status, 201);
    const overrideBody = (await overrideRes.json()) as { record: BreedingRecordDto };
    assert.equal(overrideBody.record.riskAcknowledged, true);
    assert.equal(overrideBody.record.inbreedingRiskLevel, 'CRITICAL');

    // 4. Daughter x genetically unrelated fostered buck passes cleanly
    const fosterSafeRes = await fetch(`${baseUrl}/breeding`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        doeId: 'daughter',
        sireId: 'fosterSon',
        breedingMethod: 'NATURAL',
        breedingDate: '2026-03-02',
      }),
    });
    assert.equal(fosterSafeRes.status, 201);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
