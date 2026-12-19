import { Router } from 'express';
import {
  createAuthenticateMiddleware,
  requirePermission,
  type SessionVerifier,
} from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultAuthService } from '../auth/auth.service.js';
import { syncPushSchema } from './sync.schema.js';
import { prismaSyncService, type SyncServiceDeps } from './sync.service.js';

export function createSyncRouter(
  syncService: SyncServiceDeps = prismaSyncService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/status',
    requirePermission('dashboard:read'),
    asyncHandler(async (_req, res) => {
      const status = await syncService.getSyncStatus(50);
      res.status(200).json(status);
    })
  );

  router.get(
    '/offline-pack',
    requirePermission('herd:read'),
    asyncHandler(async (req, res) => {
      const pack = await syncService.getOfflinePack(req.user!.role);
      res.status(200).json(pack);
    })
  );

  router.post(
    '/push',
    validateRequest({ body: syncPushSchema }),
    asyncHandler(async (req, res) => {
      const result = await syncService.applyMutation(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json(result);
    })
  );

  return router;
}

export const syncRouter = createSyncRouter();
