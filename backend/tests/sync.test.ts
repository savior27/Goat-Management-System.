import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { SyncOperationStatus, UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../src/config/env.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import { errorHandler } from '../src/middleware/error.middleware.js';
import { createSyncRouter } from '../src/modules/sync/sync.routes.js';
import {
  createSyncService,
  type SyncQueueLogRecord,
  type SyncStoreDeps,
} from '../src/modules/sync/sync.service.js';

function makeVerifier(): SessionVerifier {
  return {
    async verifyActiveSession(tokenId: string) {
      const role = tokenId.replace(/^jti-/, '').toUpperCase() as UserRole;
      return {
        id: `sess-${role}`,
        user: {
          id: `user-${role.toLowerCase()}`,
          email: `${role.toLowerCase()}@agarogoatfarm.et`,
          role,
          isActive: true,
        },
      };
    },
  };
}

function makeToken(role: UserRole, sub = `user-${role.toLowerCase()}`): string {
  return jwt.sign(
    {
      sub,
      role,
      email: `${role.toLowerCase()}@agarogoatfarm.et`,
      jti: `jti-${role}`,
      sid: `sess-${role}`,
    },
    env.JWT_SECRET,
    { expiresIn: '1h' }
  );
}

test('offline sync engine prevents duplicate writes, preserves canonical IDs, detects conflicts, and enforces RBAC', async () => {
  const logs = new Map<string, SyncQueueLogRecord>();
  let goatCounter = 10;
  let goatWrites = 0;
  let birthWrites = 0;
  let weightWrites = 0;

  let storedGoatUpdatedAt = '2026-12-18T10:00:00.000Z';
  let storedGoatPen = 'Main Pen A';

  const store: SyncStoreDeps = {
    async findLogByClientEventId(clientEventId) {
      return logs.get(clientEventId) ?? null;
    },
    async upsertLog(data) {
      const existing = logs.get(data.clientEventId);
      const record: SyncQueueLogRecord = {
        id: existing?.id ?? `log-${logs.size + 1}`,
        clientEventId: data.clientEventId,
        deviceId: data.deviceId,
        moduleName: data.moduleName,
        entityType: data.entityType,
        action: data.action,
        payload: data.payload,
        status: data.status,
        errorMessage: data.errorMessage ?? null,
        createdAt: existing?.createdAt ?? new Date(),
        syncedAt: data.syncedAt ?? null,
      };
      logs.set(data.clientEventId, record);
      return record;
    },
    async listRecentLogs(limit) {
      return [...logs.values()].slice(0, limit);
    },
    async getTargetSnapshot(operation, targetEntityId) {
      if (operation === 'GOAT_UPDATE' && targetEntityId === 'seed-goat-1') {
        return {
          updatedAt: storedGoatUpdatedAt,
          snapshot: {
            id: 'seed-goat-1',
            tagNumber: 'GOAT-0001',
            penName: storedGoatPen,
            updatedAt: storedGoatUpdatedAt,
          },
        };
      }
      return null;
    },
  };

  const syncService = createSyncService({
    store,
    goatsService: {
      async getNextTagPreview() {
        return `GOAT-${String(goatCounter + 1).padStart(4, '0')}`;
      },
      async getNextKidTagPreview() {
        return 'KID-0003';
      },
      async listGoats() {
        return {
          items: [],
          pagination: { page: 1, pageSize: 50, total: 0, totalPages: 1 },
          facets: { breeds: [], pens: [] },
        };
      },
      async getGoatProfile() {
        throw new Error('Not expected in unit mock');
      },
      async getParentOptions() {
        return { does: [], bucks: [] };
      },
      async registerGoat(input) {
        goatWrites += 1;
        goatCounter += 1;
        const tag = `GOAT-${String(goatCounter).padStart(4, '0')}`;
        return {
          id: `goat-srv-${goatCounter}`,
          tagNumber: tag,
          name: input.name,
          primaryPhotoUrl: null,
          sex: input.sex,
          breed: input.breed,
          dateOfBirth: null,
          isBirthDateEstimated: false,
          ageDisplay: 'Unknown',
          ageMonths: null,
          acquisitionDate: null,
          acquisitionSource: input.acquisitionSource,
          acquisitionSourceDetail: null,
          acquisitionPriceEtb: input.acquisitionPriceEtb ?? null,
          initialWeightKg: input.initialWeightKg ?? null,
          currentWeightKg: input.initialWeightKg ?? null,
          status: input.status,
          penName: input.penName,
          motherId: input.motherId,
          motherTagNumber: null,
          motherName: null,
          fatherId: input.fatherId,
          fatherTagNumber: null,
          fatherName: null,
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          notes: input.notes,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
      },
      async updateGoat(id, input) {
        if (input.penName !== undefined) {
          storedGoatPen = input.penName ?? storedGoatPen;
        }
        storedGoatUpdatedAt = '2026-12-18T12:00:00.000Z';
        return {
          id,
          tagNumber: 'GOAT-0001',
          name: 'Abdi',
          primaryPhotoUrl: null,
          sex: 'MALE',
          breed: 'Boer',
          dateOfBirth: null,
          isBirthDateEstimated: false,
          ageDisplay: '2 yr',
          ageMonths: 24,
          acquisitionDate: null,
          acquisitionSource: 'PURCHASED',
          acquisitionSourceDetail: null,
          acquisitionPriceEtb: null,
          initialWeightKg: 40,
          currentWeightKg: 40,
          status: 'ACTIVE',
          penName: storedGoatPen,
          motherId: null,
          motherTagNumber: null,
          motherName: null,
          fatherId: null,
          fatherTagNumber: null,
          fatherName: null,
          fosterMotherId: null,
          fosterMotherTagNumber: null,
          fosterMotherName: null,
          notes: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: storedGoatUpdatedAt,
        };
      },
    },
    birthsService: {
      async getOverview() {
        throw new Error('unused');
      },
      async recordBirth() {
        birthWrites += 1;
        return {
          id: 'birth-srv-1',
          motherId: 'seed-goat-2',
          motherTagNumber: 'GOAT-0002',
          motherName: 'Biftu',
          motherBreed: 'Hararghe',
          motherPhotoUrl: null,
          fatherId: null,
          fatherTagNumber: null,
          fatherName: null,
          breedingRecordId: null,
          pregnancyRecordId: null,
          kiddingDate: '2026-12-18',
          kiddingTime: '08:30',
          birthType: 'SINGLE',
          deliveryType: 'NORMAL',
          assistanceProvided: null,
          vetInvolved: false,
          vetName: null,
          motherCondition: 'GOOD',
          motherPostDeliveryCheckDone: true,
          motherInsufficientMilk: false,
          postDeliveryNotes: null,
          totalKidsBorn: 1,
          liveKidsCount: 1,
          stillbornCount: 0,
          attendedByName: null,
          complications: null,
          notes: null,
          createdAt: new Date().toISOString(),
          kids: [
            {
              id: 'kid-rec-1',
              birthRecordId: 'birth-srv-1',
              kidGoatId: 'kid-goat-1',
              kidTagNumber: 'KID-0003',
              name: 'Offline Kid',
              sex: 'FEMALE',
              breed: 'Hararghe',
              primaryPhotoUrl: null,
              birthWeightKg: 2.8,
              birthStatus: 'ALIVE',
              healthCondition: 'HEALTHY',
              requiresMonitoring: false,
              monitoringNotes: null,
              nursingStatus: 'NURSING_MOTHER',
              fosterMotherId: null,
              fosterMotherTagNumber: null,
              fosterMotherName: null,
              colostrumGiven: true,
              goatStatus: 'ACTIVE',
              notes: null,
            },
          ],
        };
      },
      async updatePostDelivery() {
        throw new Error('unused');
      },
      async updateKid() {
        throw new Error('unused');
      },
    },
    veterinaryService: {
      async getOverview() {
        throw new Error('unused');
      },
      async createProtocol() {
        throw new Error('unused');
      },
      async updateProtocol() {
        throw new Error('unused');
      },
      async createHealthExam(input) {
        return {
          id: 'exam-srv-1',
          goatId: input.goatId,
          goatTagNumber: 'GOAT-0001',
          goatName: 'Abdi',
          goatBreed: 'Boer',
          goatStatus: 'ACTIVE',
          goatPhotoUrl: null,
          parentHealthRecordId: null,
          examinationType: 'INITIAL',
          recordedAt: '2026-12-18',
          symptomSummary: input.symptomSummary,
          diagnosis: null,
          severity: 'MODERATE',
          temperatureC: input.temperatureC ?? null,
          quarantineRequired: false,
          status: 'OPEN',
          treatmentOutcome: null,
          followUpDate: null,
          followUpCompleted: false,
          followUpNotes: null,
          isVetExam: false,
          examinerName: null,
          recordedByName: null,
          notes: null,
        };
      },
      async updateHealthExam() {
        throw new Error('unused');
      },
      async createTreatment() {
        throw new Error('unused');
      },
      async updateTreatment() {
        throw new Error('unused');
      },
      async createVaccination() {
        throw new Error('unused');
      },
      async createDeworming() {
        throw new Error('unused');
      },
    },
    nutritionService: {
      async getFeedingOverview() {
        throw new Error('unused');
      },
      async recordFeeding(input) {
        return {
          id: 'feed-srv-1',
          goatId: input.goatId ?? null,
          goatTagNumber: null,
          goatName: null,
          penGroup: input.penGroup ?? null,
          feedingDate: '2026-12-18',
          feedType: input.feedType,
          forageSource: null,
          concentrateType: null,
          quantity: input.quantity,
          unit: input.unit,
          quantityKg: input.quantity,
          unitCostEtb: null,
          totalCostEtb: null,
          recordedByName: null,
          notes: null,
        };
      },
      async getWeightOverview() {
        throw new Error('unused');
      },
      async recordWeight(input) {
        weightWrites += 1;
        return {
          id: 'weight-srv-1',
          goatId: input.goatId,
          tagNumber: 'GOAT-0011',
          goatName: 'Offline Doe',
          measuredAt: '2026-12-18',
          weightKg: input.weightKg,
          bodyConditionScore: null,
          measurementMethod: 'DIGITAL_SCALE',
          measurementSchedule: 'WEEKLY',
          notes: null,
        };
      },
    },
  });

  const app = express();
  app.use(express.json());
  app.use('/api/v1/sync', createSyncRouter(syncService, makeVerifier()));
  app.use(errorHandler);

  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}/api/v1/sync`;

  const managerToken = makeToken(UserRole.MANAGER);
  const attendantToken = makeToken(UserRole.ATTENDANT);

  try {
    // 1. Concurrent & repeat push with identical clientEventId must not duplicate GOAT_CREATE
    const createPayload = {
      clientEventId: 'evt-offline-goat-001',
      deviceId: 'device-field-1',
      moduleName: 'goats',
      operation: 'GOAT_CREATE',
      localTempId: 'offline-goat-temp-1',
      payload: {
        name: 'Offline Doe',
        sex: 'FEMALE',
        breed: 'Hararghe Highland',
        acquisitionSource: 'PURCHASED',
        status: 'ACTIVE',
      },
    };

    const [firstPush, concurrentReplay] = await Promise.all([
      fetch(`${baseUrl}/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${managerToken}`,
        },
        body: JSON.stringify(createPayload),
      }),
      fetch(`${baseUrl}/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${managerToken}`,
        },
        body: JSON.stringify(createPayload),
      }),
    ]);

    assert.equal(firstPush.status, 200);
    assert.equal(concurrentReplay.status, 200);
    const firstJson = (await firstPush.json()) as {
      status: string;
      entityId: string;
      tagNumber: string;
    };
    assert.equal(firstJson.tagNumber, 'GOAT-0011');
    assert.equal(goatWrites, 1);

    // 2. Subsequent interrupted-sync replay of same clientEventId returns ALREADY_APPLIED cleanly
    const secondRetry = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
      body: JSON.stringify(createPayload),
    });
    assert.equal(secondRetry.status, 200);
    const retryJson = (await secondRetry.json()) as {
      status: string;
      deduplicated: boolean;
      entityId: string;
      tagNumber: string;
    };
    assert.equal(retryJson.status, 'ALREADY_APPLIED');
    assert.equal(retryJson.deduplicated, true);
    assert.equal(retryJson.entityId, firstJson.entityId);
    assert.equal(retryJson.tagNumber, 'GOAT-0011');
    assert.equal(goatWrites, 1);

    // 3. Weight creation mapped to newly synced server ID succeeds cleanly
    const weightRes = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        clientEventId: 'evt-offline-weight-001',
        deviceId: 'device-field-1',
        moduleName: 'weight',
        operation: 'WEIGHT_CREATE',
        payload: {
          goatId: firstJson.entityId,
          measuredAt: '2026-12-18',
          weightKg: 31.4,
          measurementMethod: 'DIGITAL_SCALE',
          measurementSchedule: 'WEEKLY',
        },
      }),
    });
    assert.equal(weightRes.status, 200);
    assert.equal(weightWrites, 1);

    // 4. Stale version conflict detection -> returns 409 SYNC_CONFLICT with serverSnapshot + localPayload
    storedGoatUpdatedAt = '2026-12-18T11:30:00.000Z';
    const staleUpdate = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
      body: JSON.stringify({
        clientEventId: 'evt-offline-conflict-001',
        deviceId: 'device-field-1',
        moduleName: 'goats',
        operation: 'GOAT_UPDATE',
        targetEntityId: 'seed-goat-1',
        expectedUpdatedAt: '2026-12-18T10:00:00.000Z',
        payload: { penName: 'Offline Field Pen' },
      }),
    });
    assert.equal(staleUpdate.status, 409);
    const conflictJson = (await staleUpdate.json()) as {
      error: { code: string; details: { conflictType: string } };
    };
    assert.equal(conflictJson.error.code, 'SYNC_CONFLICT');
    assert.equal(conflictJson.error.details.conflictType, 'VERSION_MISMATCH');
    assert.equal(
      logs.get('evt-offline-conflict-001')?.status,
      SyncOperationStatus.CONFLICT
    );

    // 5. Force overwrite resolves conflict cleanly
    const forceRes = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
      body: JSON.stringify({
        clientEventId: 'evt-offline-conflict-001',
        deviceId: 'device-field-1',
        moduleName: 'goats',
        operation: 'GOAT_UPDATE',
        targetEntityId: 'seed-goat-1',
        expectedUpdatedAt: '2026-12-18T10:00:00.000Z',
        forceOverwrite: true,
        payload: { penName: 'Offline Field Pen' },
      }),
    });
    assert.equal(forceRes.status, 200);
    assert.equal(storedGoatPen, 'Offline Field Pen');
    assert.equal(
      logs.get('evt-offline-conflict-001')?.status,
      SyncOperationStatus.APPLIED
    );

    // 6. RBAC protection during sync: ATTENDANT cannot replay BIRTH_CREATE
    const forbiddenBirth = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${attendantToken}`,
      },
      body: JSON.stringify({
        clientEventId: 'evt-offline-birth-forbidden',
        deviceId: 'device-field-1',
        moduleName: 'births',
        operation: 'BIRTH_CREATE',
        payload: {
          motherId: 'seed-goat-2',
          kiddingDate: '2026-12-18',
          kids: [{ sex: 'FEMALE', birthStatus: 'ALIVE' }],
        },
      }),
    });
    assert.equal(forbiddenBirth.status, 403);
    assert.equal(birthWrites, 0);

    // 7. Birth replay as MANAGER preserves sequential KID-XXXX tag allocation
    const birthRes = await fetch(`${baseUrl}/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${managerToken}`,
      },
      body: JSON.stringify({
        clientEventId: 'evt-offline-birth-001',
        deviceId: 'device-field-1',
        moduleName: 'births',
        operation: 'BIRTH_CREATE',
        payload: {
          motherId: 'seed-goat-2',
          kiddingDate: '2026-12-18',
          kids: [{ sex: 'FEMALE', birthStatus: 'ALIVE', name: 'Offline Kid' }],
        },
      }),
    });
    assert.equal(birthRes.status, 200);
    const birthJson = (await birthRes.json()) as {
      kidTags: Array<{ tagNumber: string }>;
    };
    assert.equal(birthJson.kidTags[0].tagNumber, 'KID-0003');
    assert.equal(birthWrites, 1);

    // 8. Sync status reports counts cleanly
    const statusRes = await fetch(`${baseUrl}/status`, {
      headers: { Authorization: `Bearer ${managerToken}` },
    });
    assert.equal(statusRes.status, 200);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
