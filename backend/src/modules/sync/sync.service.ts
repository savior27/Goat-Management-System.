import {
  Prisma,
  SyncOperationStatus,
  UserRole,
} from '@prisma/client';
import { prisma } from '../../config/prisma.js';
import { hasPermission, type Permission } from '../../config/rbac.js';
import { AppError, badRequest, forbidden, notFound } from '../../utils/appError.js';
import {
  recordBirthSchema,
  updateBirthPostDeliverySchema,
  updateNewbornKidSchema,
} from '../births/births.schema.js';
import {
  prismaBirthsService,
  type BirthServiceDeps,
} from '../births/births.service.js';
import {
  createGoatSchema,
  updateGoatSchema,
} from '../goats/goats.schema.js';
import {
  prismaGoatsService,
  type GoatServiceDeps,
} from '../goats/goats.service.js';
import {
  createFeedingSchema,
  createWeightSchema,
} from '../nutrition/nutrition.schema.js';
import {
  prismaNutritionService,
  type NutritionServiceDeps,
} from '../nutrition/nutrition.service.js';
import {
  createDewormingSchema,
  createHealthExamSchema,
  createTreatmentSchema,
  createVaccinationSchema,
  updateHealthExamSchema,
  updateTreatmentSchema,
} from '../veterinary/veterinary.schema.js';
import {
  prismaVeterinaryService,
  type VeterinaryServiceDeps,
} from '../veterinary/veterinary.service.js';
import type { SyncOperation, SyncPushInput } from './sync.schema.js';

export interface SyncAppliedResult {
  status: 'APPLIED' | 'ALREADY_APPLIED';
  deduplicated: boolean;
  clientEventId: string;
  operation: SyncOperation;
  entityId: string;
  tagNumber?: string | null;
  kidTags?: Array<{ goatId: string | null; kidRecordId: string; tagNumber: string }>;
  record: unknown;
  syncedAt: string;
}

export interface SyncConflictInfo {
  conflictType: 'VERSION_MISMATCH' | 'MISSING_TARGET' | 'DOMAIN_CONFLICT';
  operation: SyncOperation;
  targetEntityId?: string | null;
  expectedUpdatedAt?: string | null;
  serverUpdatedAt?: string | null;
  serverSnapshot?: unknown;
  localPayload: Record<string, unknown>;
}

export interface SyncQueueLogRecord {
  id: string;
  clientEventId: string;
  deviceId: string;
  moduleName: string;
  entityType: string;
  action: string;
  payload: unknown;
  status: SyncOperationStatus;
  errorMessage: string | null;
  createdAt: Date;
  syncedAt: Date | null;
}

export interface SyncStoreDeps {
  findLogByClientEventId: (clientEventId: string) => Promise<SyncQueueLogRecord | null>;
  upsertLog: (data: {
    clientEventId: string;
    deviceId: string;
    moduleName: string;
    entityType: string;
    action: string;
    payload: Prisma.InputJsonValue;
    status: SyncOperationStatus;
    errorMessage?: string | null;
    syncedAt?: Date | null;
  }) => Promise<SyncQueueLogRecord>;
  listRecentLogs: (limit: number) => Promise<SyncQueueLogRecord[]>;
  getTargetSnapshot: (
    operation: SyncOperation,
    targetEntityId: string
  ) => Promise<{ updatedAt: string; snapshot: unknown } | null>;
}

export interface SyncServiceDeps {
  applyMutation: (
    input: SyncPushInput,
    userId: string,
    userRole: UserRole
  ) => Promise<SyncAppliedResult>;
  getSyncStatus: (limit?: number) => Promise<{
    logs: Array<{
      id: string;
      clientEventId: string;
      deviceId: string;
      moduleName: string;
      entityType: string;
      action: string;
      status: SyncOperationStatus;
      errorMessage: string | null;
      createdAt: string;
      syncedAt: string | null;
    }>;
    counts: Record<SyncOperationStatus, number>;
  }>;
  getOfflinePack: (userRole: UserRole) => Promise<Record<string, unknown>>;
}

interface OperationMeta {
  permission: Permission;
  entityType: string;
  action: 'CREATE' | 'UPDATE';
}

const OPERATION_META: Record<SyncOperation, OperationMeta> = {
  GOAT_CREATE: { permission: 'herd:write', entityType: 'Goat', action: 'CREATE' },
  GOAT_UPDATE: { permission: 'herd:write', entityType: 'Goat', action: 'UPDATE' },
  BIRTH_CREATE: {
    permission: 'breeding:write',
    entityType: 'BirthRecord',
    action: 'CREATE',
  },
  BIRTH_POST_DELIVERY_UPDATE: {
    permission: 'breeding:write',
    entityType: 'BirthRecord',
    action: 'UPDATE',
  },
  BIRTH_KID_UPDATE: {
    permission: 'breeding:write',
    entityType: 'KidRecord',
    action: 'UPDATE',
  },
  HEALTH_EXAM_CREATE: {
    permission: 'health:write',
    entityType: 'HealthRecord',
    action: 'CREATE',
  },
  HEALTH_EXAM_UPDATE: {
    permission: 'health:write',
    entityType: 'HealthRecord',
    action: 'UPDATE',
  },
  TREATMENT_CREATE: {
    permission: 'health:write',
    entityType: 'TreatmentRecord',
    action: 'CREATE',
  },
  TREATMENT_UPDATE: {
    permission: 'health:write',
    entityType: 'TreatmentRecord',
    action: 'UPDATE',
  },
  VACCINATION_CREATE: {
    permission: 'health:write',
    entityType: 'VaccinationRecord',
    action: 'CREATE',
  },
  DEWORMING_CREATE: {
    permission: 'health:write',
    entityType: 'DewormingRecord',
    action: 'CREATE',
  },
  FEEDING_CREATE: {
    permission: 'feeding:write',
    entityType: 'FeedingRecord',
    action: 'CREATE',
  },
  WEIGHT_CREATE: {
    permission: 'weight:write',
    entityType: 'WeightRecord',
    action: 'CREATE',
  },
};

const prismaSyncStore: SyncStoreDeps = {
  async findLogByClientEventId(clientEventId) {
    return prisma.syncQueueLog.findUnique({ where: { clientEventId } });
  },

  async upsertLog(data) {
    return prisma.syncQueueLog.upsert({
      where: { clientEventId: data.clientEventId },
      update: {
        deviceId: data.deviceId,
        moduleName: data.moduleName,
        entityType: data.entityType,
        action: data.action,
        payload: data.payload,
        status: data.status,
        errorMessage: data.errorMessage ?? null,
        syncedAt: data.syncedAt ?? null,
      },
      create: {
        clientEventId: data.clientEventId,
        deviceId: data.deviceId,
        moduleName: data.moduleName,
        entityType: data.entityType,
        action: data.action,
        payload: data.payload,
        status: data.status,
        errorMessage: data.errorMessage ?? null,
        syncedAt: data.syncedAt ?? null,
      },
    });
  },

  async listRecentLogs(limit) {
    return prisma.syncQueueLog.findMany({
      orderBy: [{ createdAt: 'desc' }],
      take: limit,
    });
  },

  async getTargetSnapshot(operation, targetEntityId) {
    switch (operation) {
      case 'GOAT_UPDATE': {
        const row = await prisma.goat.findUnique({
          where: { id: targetEntityId },
          select: {
            id: true,
            tagNumber: true,
            name: true,
            sex: true,
            breed: true,
            status: true,
            penName: true,
            notes: true,
            updatedAt: true,
          },
        });
        return row
          ? { updatedAt: row.updatedAt.toISOString(), snapshot: row }
          : null;
      }
      case 'BIRTH_POST_DELIVERY_UPDATE': {
        const row = await prisma.birthRecord.findUnique({
          where: { id: targetEntityId },
          select: {
            id: true,
            motherCondition: true,
            motherPostDeliveryCheckDone: true,
            motherInsufficientMilk: true,
            postDeliveryNotes: true,
            updatedAt: true,
          },
        });
        return row
          ? { updatedAt: row.updatedAt.toISOString(), snapshot: row }
          : null;
      }
      case 'BIRTH_KID_UPDATE': {
        const row = await prisma.kidRecord.findUnique({
          where: { id: targetEntityId },
          select: {
            id: true,
            kidTagNumber: true,
            healthCondition: true,
            requiresMonitoring: true,
            monitoringNotes: true,
            nursingStatus: true,
            fosterMotherId: true,
            updatedAt: true,
          },
        });
        return row
          ? { updatedAt: row.updatedAt.toISOString(), snapshot: row }
          : null;
      }
      case 'HEALTH_EXAM_UPDATE': {
        const row = await prisma.healthRecord.findUnique({
          where: { id: targetEntityId },
          select: {
            id: true,
            status: true,
            severity: true,
            followUpCompleted: true,
            treatmentOutcome: true,
            updatedAt: true,
          },
        });
        return row
          ? { updatedAt: row.updatedAt.toISOString(), snapshot: row }
          : null;
      }
      case 'TREATMENT_UPDATE': {
        const row = await prisma.treatmentRecord.findUnique({
          where: { id: targetEntityId },
          select: {
            id: true,
            outcome: true,
            followUpDate: true,
            notes: true,
            updatedAt: true,
          },
        });
        return row
          ? { updatedAt: row.updatedAt.toISOString(), snapshot: row }
          : null;
      }
      default:
        return null;
    }
  },
};

function sanitizeJsonValue(value: unknown): Prisma.InputJsonValue {
  return JSON.parse(JSON.stringify(value ?? null)) as Prisma.InputJsonValue;
}

function parseWithSchema<T>(
  schema: { safeParse: (input: unknown) => { success: boolean; data?: T; error?: { issues: unknown[] } } },
  rawPayload: unknown
): T {
  const parsed = schema.safeParse(rawPayload);
  if (!parsed.success) {
    throw badRequest('Offline mutation payload validation failed', parsed.error?.issues);
  }
  return parsed.data as T;
}

export function createSyncService(deps: {
  store: SyncStoreDeps;
  goatsService: Pick<
    GoatServiceDeps,
    | 'registerGoat'
    | 'updateGoat'
    | 'listGoats'
    | 'getGoatProfile'
    | 'getParentOptions'
    | 'getNextTagPreview'
    | 'getNextKidTagPreview'
  >;
  birthsService: BirthServiceDeps;
  veterinaryService: VeterinaryServiceDeps;
  nutritionService: NutritionServiceDeps;
}): SyncServiceDeps {
  const inFlightEvents = new Map<string, Promise<SyncAppliedResult>>();

  async function executeSingleSync(
    input: SyncPushInput,
    userId: string,
    userRole: UserRole
  ): Promise<SyncAppliedResult> {
    const meta = OPERATION_META[input.operation];
    if (!hasPermission(userRole, meta.permission)) {
      throw forbidden(
        `Role ${userRole} lacks required permission (${meta.permission}) for offline operation ${input.operation}`
      );
    }

    // 1. Idempotency check: if this clientEventId already succeeded previously,
    // return the stored canonical server result without re-executing writes.
    const existingLog = await deps.store.findLogByClientEventId(input.clientEventId);
    if (existingLog && existingLog.status === SyncOperationStatus.APPLIED) {
      const payloadObj = existingLog.payload as {
        _syncResult?: Omit<SyncAppliedResult, 'status' | 'deduplicated'>;
      } | null;

      if (payloadObj?._syncResult) {
        return {
          ...payloadObj._syncResult,
          status: 'ALREADY_APPLIED',
          deduplicated: true,
        };
      }
      return {
        status: 'ALREADY_APPLIED',
        deduplicated: true,
        clientEventId: input.clientEventId,
        operation: input.operation,
        entityId: input.targetEntityId ?? existingLog.id,
        record: null,
        syncedAt: (existingLog.syncedAt ?? existingLog.createdAt).toISOString(),
      };
    }

    // 2. Conflict check for updates referencing existing server records
    if (meta.action === 'UPDATE') {
      if (!input.targetEntityId) {
        throw badRequest(`targetEntityId is required for ${input.operation}`);
      }
      const targetSnapshot = await deps.store.getTargetSnapshot(
        input.operation,
        input.targetEntityId
      );
      if (!targetSnapshot) {
        const conflictInfo: SyncConflictInfo = {
          conflictType: 'MISSING_TARGET',
          operation: input.operation,
          targetEntityId: input.targetEntityId,
          expectedUpdatedAt: input.expectedUpdatedAt ?? null,
          serverUpdatedAt: null,
          serverSnapshot: null,
          localPayload: input.payload,
        };
        await deps.store.upsertLog({
          clientEventId: input.clientEventId,
          deviceId: input.deviceId,
          moduleName: input.moduleName,
          entityType: meta.entityType,
          action: meta.action,
          payload: sanitizeJsonValue({ request: input.payload, _conflict: conflictInfo }),
          status: SyncOperationStatus.CONFLICT,
          errorMessage: `Target ${meta.entityType} (${input.targetEntityId}) no longer exists on server.`,
        });
        throw new AppError(
          `Target ${meta.entityType} (${input.targetEntityId}) no longer exists on the server.`,
          409,
          'SYNC_CONFLICT',
          conflictInfo
        );
      }

      if (
        input.expectedUpdatedAt &&
        targetSnapshot.updatedAt !== input.expectedUpdatedAt &&
        !input.forceOverwrite
      ) {
        const conflictInfo: SyncConflictInfo = {
          conflictType: 'VERSION_MISMATCH',
          operation: input.operation,
          targetEntityId: input.targetEntityId,
          expectedUpdatedAt: input.expectedUpdatedAt,
          serverUpdatedAt: targetSnapshot.updatedAt,
          serverSnapshot: targetSnapshot.snapshot,
          localPayload: input.payload,
        };
        await deps.store.upsertLog({
          clientEventId: input.clientEventId,
          deviceId: input.deviceId,
          moduleName: input.moduleName,
          entityType: meta.entityType,
          action: meta.action,
          payload: sanitizeJsonValue({ request: input.payload, _conflict: conflictInfo }),
          status: SyncOperationStatus.CONFLICT,
          errorMessage:
            'This record was modified on the server while you were offline. Review and choose which version to keep.',
        });
        throw new AppError(
          'Sync conflict detected: this record changed on the server while you were offline.',
          409,
          'SYNC_CONFLICT',
          conflictInfo
        );
      }
    }

    // Record PENDING intent in PostgreSQL log
    await deps.store.upsertLog({
      clientEventId: input.clientEventId,
      deviceId: input.deviceId,
      moduleName: input.moduleName,
      entityType: meta.entityType,
      action: meta.action,
      payload: sanitizeJsonValue({ request: input.payload }),
      status: SyncOperationStatus.PENDING,
      errorMessage: null,
    });

    try {
      let entityId = '';
      let tagNumber: string | null = null;
      let kidTags:
        | Array<{ goatId: string | null; kidRecordId: string; tagNumber: string }>
        | undefined;
      let record: unknown;

      switch (input.operation) {
        case 'GOAT_CREATE': {
          const parsed = parseWithSchema(createGoatSchema, input.payload);
          const created = await deps.goatsService.registerGoat(parsed, userId);
          entityId = created.id;
          tagNumber = created.tagNumber;
          record = created;
          break;
        }
        case 'GOAT_UPDATE': {
          const parsed = parseWithSchema(updateGoatSchema, input.payload);
          const updated = await deps.goatsService.updateGoat(
            input.targetEntityId!,
            parsed,
            userId
          );
          entityId = updated.id;
          tagNumber = updated.tagNumber;
          record = updated;
          break;
        }
        case 'BIRTH_CREATE': {
          const parsed = parseWithSchema(recordBirthSchema, input.payload);
          const birth = await deps.birthsService.recordBirth(parsed, userId);
          entityId = birth.id;
          kidTags = birth.kids.map((k) => ({
            goatId: k.kidGoatId,
            kidRecordId: k.id,
            tagNumber: k.kidTagNumber,
          }));
          record = birth;
          break;
        }
        case 'BIRTH_POST_DELIVERY_UPDATE': {
          const parsed = parseWithSchema(
            updateBirthPostDeliverySchema,
            input.payload
          );
          const birth = await deps.birthsService.updatePostDelivery(
            input.targetEntityId!,
            parsed,
            userId
          );
          entityId = birth.id;
          record = birth;
          break;
        }
        case 'BIRTH_KID_UPDATE': {
          const parsed = parseWithSchema(updateNewbornKidSchema, input.payload);
          const kid = await deps.birthsService.updateKid(
            input.targetEntityId!,
            parsed,
            userId
          );
          entityId = kid.id;
          tagNumber = kid.kidTagNumber;
          record = kid;
          break;
        }
        case 'HEALTH_EXAM_CREATE': {
          const parsed = parseWithSchema(createHealthExamSchema, input.payload);
          const exam = await deps.veterinaryService.createHealthExam(
            parsed,
            userId,
            userRole
          );
          entityId = exam.id;
          tagNumber = exam.goatTagNumber;
          record = exam;
          break;
        }
        case 'HEALTH_EXAM_UPDATE': {
          const parsed = parseWithSchema(updateHealthExamSchema, input.payload);
          const exam = await deps.veterinaryService.updateHealthExam(
            input.targetEntityId!,
            parsed,
            userId,
            userRole
          );
          entityId = exam.id;
          tagNumber = exam.goatTagNumber;
          record = exam;
          break;
        }
        case 'TREATMENT_CREATE': {
          const parsed = parseWithSchema(createTreatmentSchema, input.payload);
          const treatment = await deps.veterinaryService.createTreatment(
            parsed,
            userId,
            userRole
          );
          entityId = treatment.id;
          tagNumber = treatment.goatTagNumber;
          record = treatment;
          break;
        }
        case 'TREATMENT_UPDATE': {
          const parsed = parseWithSchema(updateTreatmentSchema, input.payload);
          const treatment = await deps.veterinaryService.updateTreatment(
            input.targetEntityId!,
            parsed,
            userId,
            userRole
          );
          entityId = treatment.id;
          tagNumber = treatment.goatTagNumber;
          record = treatment;
          break;
        }
        case 'VACCINATION_CREATE': {
          const parsed = parseWithSchema(createVaccinationSchema, input.payload);
          const vac = await deps.veterinaryService.createVaccination(
            parsed,
            userId,
            userRole
          );
          entityId = vac.id;
          tagNumber = vac.goatTagNumber;
          record = vac;
          break;
        }
        case 'DEWORMING_CREATE': {
          const parsed = parseWithSchema(createDewormingSchema, input.payload);
          const dew = await deps.veterinaryService.createDeworming(
            parsed,
            userId,
            userRole
          );
          entityId = dew.id;
          tagNumber = dew.goatTagNumber;
          record = dew;
          break;
        }
        case 'FEEDING_CREATE': {
          const parsed = parseWithSchema(createFeedingSchema, input.payload);
          const feeding = await deps.nutritionService.recordFeeding(
            parsed,
            userId
          );
          entityId = feeding.id;
          tagNumber = feeding.goatTagNumber;
          record = feeding;
          break;
        }
        case 'WEIGHT_CREATE': {
          const parsed = parseWithSchema(createWeightSchema, input.payload);
          const weight = await deps.nutritionService.recordWeight(
            parsed,
            userId
          );
          entityId = weight.id;
          tagNumber = weight.tagNumber;
          record = weight;
          break;
        }
      }

      const now = new Date();
      const storedResult: Omit<SyncAppliedResult, 'status' | 'deduplicated'> = {
        clientEventId: input.clientEventId,
        operation: input.operation,
        entityId,
        tagNumber,
        kidTags,
        record,
        syncedAt: now.toISOString(),
      };

      await deps.store.upsertLog({
        clientEventId: input.clientEventId,
        deviceId: input.deviceId,
        moduleName: input.moduleName,
        entityType: meta.entityType,
        action: meta.action,
        payload: sanitizeJsonValue({
          requestSummary: {
            operation: input.operation,
            localTempId: input.localTempId ?? null,
            targetEntityId: input.targetEntityId ?? null,
          },
          _syncResult: storedResult,
        }),
        status: SyncOperationStatus.APPLIED,
        errorMessage: null,
        syncedAt: now,
      });

      return {
        ...storedResult,
        status: 'APPLIED',
        deduplicated: false,
      };
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Offline sync execution failed';
      const isConflict =
        err instanceof AppError &&
        (err.statusCode === 409 || err.statusCode === 404);

      if (isConflict) {
        const conflictInfo: SyncConflictInfo = {
          conflictType:
            err.statusCode === 404 ? 'MISSING_TARGET' : 'DOMAIN_CONFLICT',
          operation: input.operation,
          targetEntityId: input.targetEntityId ?? null,
          localPayload: input.payload,
        };
        await deps.store.upsertLog({
          clientEventId: input.clientEventId,
          deviceId: input.deviceId,
          moduleName: input.moduleName,
          entityType: meta.entityType,
          action: meta.action,
          payload: sanitizeJsonValue({
            request: input.payload,
            _conflict: conflictInfo,
          }),
          status: SyncOperationStatus.CONFLICT,
          errorMessage: message,
        });
        throw new AppError(message, 409, 'SYNC_CONFLICT', conflictInfo);
      }

      await deps.store.upsertLog({
        clientEventId: input.clientEventId,
        deviceId: input.deviceId,
        moduleName: input.moduleName,
        entityType: meta.entityType,
        action: meta.action,
        payload: sanitizeJsonValue({ request: input.payload }),
        status: SyncOperationStatus.FAILED,
        errorMessage: message,
      });
      throw err;
    }
  }

  return {
    async applyMutation(input, userId, userRole) {
      const existingPromise = inFlightEvents.get(input.clientEventId);
      if (existingPromise) {
        return existingPromise;
      }
      const promise = executeSingleSync(input, userId, userRole).finally(() => {
        inFlightEvents.delete(input.clientEventId);
      });
      inFlightEvents.set(input.clientEventId, promise);
      return promise;
    },

    async getSyncStatus(limit = 50) {
      const logs = await deps.store.listRecentLogs(limit);
      const counts: Record<SyncOperationStatus, number> = {
        PENDING: 0,
        APPLIED: 0,
        CONFLICT: 0,
        FAILED: 0,
      };
      for (const row of logs) {
        counts[row.status] += 1;
      }
      return {
        logs: logs.map((row) => ({
          id: row.id,
          clientEventId: row.clientEventId,
          deviceId: row.deviceId,
          moduleName: row.moduleName,
          entityType: row.entityType,
          action: row.action,
          status: row.status,
          errorMessage: row.errorMessage,
          createdAt: row.createdAt.toISOString(),
          syncedAt: row.syncedAt ? row.syncedAt.toISOString() : null,
        })),
        counts,
      };
    },

    async getOfflinePack(userRole) {
      const generatedAt = new Date().toISOString();
      const canReadHerd = hasPermission(userRole, 'herd:read');
      const canReadBreeding = hasPermission(userRole, 'breeding:read');
      const canReadHealth = hasPermission(userRole, 'health:read');

      if (!canReadHerd) {
        return { generatedAt };
      }

      const [goatsList, parentOptions, nextTagNumber, nextKidTagNumber] =
        await Promise.all([
          deps.goatsService.listGoats({
            status: 'ALL',
            sex: 'ALL',
            includeArchived: true,
            sortBy: 'tagNumber',
            sortOrder: 'asc',
            page: 1,
            pageSize: 100,
          }),
          deps.goatsService.getParentOptions(),
          deps.goatsService.getNextTagPreview(),
          deps.goatsService.getNextKidTagPreview(),
        ]);

      // Prefetch detailed goat profiles so previously synchronized goat profiles
      // work offline immediately even if not individually opened online beforehand.
      const profileTargets = goatsList.items.slice(0, 60);
      const profileEntries = await Promise.all(
        profileTargets.map(async (g) => {
          try {
            return await deps.goatsService.getGoatProfile(g.id, userRole);
          } catch {
            return null;
          }
        })
      );

      const [births, veterinary, feeding, weight] = await Promise.all([
        canReadBreeding ? deps.birthsService.getOverview().catch(() => null) : Promise.resolve(null),
        canReadHealth ? deps.veterinaryService.getOverview().catch(() => null) : Promise.resolve(null),
        deps.nutritionService.getFeedingOverview().catch(() => null),
        deps.nutritionService.getWeightOverview().catch(() => null),
      ]);

      return {
        generatedAt,
        nextTagNumber,
        nextKidTagNumber,
        goatsList,
        parentOptions,
        goatProfiles: profileEntries.filter(Boolean),
        births,
        veterinary,
        feeding,
        weight,
      };
    },
  };
}

export const prismaSyncService = createSyncService({
  store: prismaSyncStore,
  goatsService: prismaGoatsService,
  birthsService: prismaBirthsService,
  veterinaryService: prismaVeterinaryService,
  nutritionService: prismaNutritionService,
});
