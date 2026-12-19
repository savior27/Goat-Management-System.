import { Router } from 'express';
import {
  createAuthenticateMiddleware,
  requirePermission,
  type SessionVerifier,
} from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultAuthService } from '../auth/auth.service.js';
import { createFeedingSchema, createWeightSchema } from './nutrition.schema.js';
import {
  prismaNutritionService,
  type NutritionServiceDeps,
} from './nutrition.service.js';

export function createNutritionRouter(
  nutritionService: NutritionServiceDeps = prismaNutritionService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/feeding',
    requirePermission('herd:read'),
    asyncHandler(async (_req, res) => {
      const overview = await nutritionService.getFeedingOverview();
      res.status(200).json(overview);
    })
  );

  router.post(
    '/feeding',
    requirePermission('feeding:write'),
    validateRequest({ body: createFeedingSchema }),
    asyncHandler(async (req, res) => {
      const record = await nutritionService.recordFeeding(
        req.body,
        req.user!.sub
      );
      res.status(201).json({ record });
    })
  );

  router.get(
    '/weight',
    requirePermission('herd:read'),
    asyncHandler(async (_req, res) => {
      const overview = await nutritionService.getWeightOverview();
      res.status(200).json(overview);
    })
  );

  router.post(
    '/weight',
    requirePermission('weight:write'),
    validateRequest({ body: createWeightSchema }),
    asyncHandler(async (req, res) => {
      const record = await nutritionService.recordWeight(
        req.body,
        req.user!.sub
      );
      res.status(201).json({ record });
    })
  );

  return router;
}

export const nutritionRouter = createNutritionRouter();
