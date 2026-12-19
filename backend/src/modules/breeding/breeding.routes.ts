import { Router } from 'express';
import {
  createAuthenticateMiddleware,
  requirePermission,
  type SessionVerifier,
} from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultAuthService } from '../auth/auth.service.js';
import {
  createBreedingSchema,
  safetyCheckSchema,
} from './breeding.schema.js';
import {
  prismaBreedingService,
  type BreedingServiceDeps,
} from './breeding.service.js';

export function createBreedingRouter(
  breedingService: BreedingServiceDeps = prismaBreedingService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('breeding:read'),
    asyncHandler(async (_req, res) => {
      const records = await breedingService.listBreedings();
      res.status(200).json({ records });
    })
  );

  router.post(
    '/safety-check',
    requirePermission('breeding:read'),
    validateRequest({ body: safetyCheckSchema }),
    asyncHandler(async (req, res) => {
      const result = await breedingService.checkSafety(
        req.body.doeId,
        req.body.sireId
      );
      res.status(200).json(result);
    })
  );

  router.post(
    '/',
    requirePermission('breeding:write'),
    validateRequest({ body: createBreedingSchema }),
    asyncHandler(async (req, res) => {
      const result = await breedingService.createBreeding(
        req.body,
        req.user!.sub
      );
      res.status(201).json(result);
    })
  );

  return router;
}

export const breedingRouter = createBreedingRouter();
