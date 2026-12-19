import { z } from 'zod';

export const SYNC_OPERATIONS = [
  'GOAT_CREATE',
  'GOAT_UPDATE',
  'BIRTH_CREATE',
  'BIRTH_POST_DELIVERY_UPDATE',
  'BIRTH_KID_UPDATE',
  'HEALTH_EXAM_CREATE',
  'HEALTH_EXAM_UPDATE',
  'TREATMENT_CREATE',
  'TREATMENT_UPDATE',
  'VACCINATION_CREATE',
  'DEWORMING_CREATE',
  'FEEDING_CREATE',
  'WEIGHT_CREATE',
] as const;

export const SYNC_MODULES = [
  'goats',
  'births',
  'health',
  'feeding',
  'weight',
] as const;

export const syncPushSchema = z.object({
  clientEventId: z
    .string()
    .trim()
    .min(6, 'clientEventId is required')
    .max(120),
  deviceId: z.string().trim().min(3, 'deviceId is required').max(120),
  moduleName: z.enum(SYNC_MODULES),
  operation: z.enum(SYNC_OPERATIONS),
  targetEntityId: z.string().trim().min(1).max(120).optional().nullable(),
  localTempId: z.string().trim().min(1).max(120).optional().nullable(),
  expectedUpdatedAt: z.string().trim().min(1).max(60).optional().nullable(),
  forceOverwrite: z.boolean().default(false),
  payload: z.record(z.string(), z.unknown()),
});

export type SyncOperation = (typeof SYNC_OPERATIONS)[number];
export type SyncModule = (typeof SYNC_MODULES)[number];
export type SyncPushInput = z.infer<typeof syncPushSchema>;
