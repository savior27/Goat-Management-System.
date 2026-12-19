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
  createPregnancySchema,
  pregnancyIdParamSchema,
  updatePregnancySchema,
} from './pregnancy.schema.js';
import {
  prismaPregnancyService,
  type PregnancyServiceDeps,
} from './pregnancy.service.js';

export function createPregnancyRouter(
  pregnancyService: PregnancyServiceDeps = prismaPregnancyService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('breeding:read'),
    asyncHandler(async (_req, res) => {
      const overview = await pregnancyService.getOverview();
      res.status(200).json(overview);
    })
  );

  router.post(
    '/',
    requirePermission('breeding:write'),
    validateRequest({ body: createPregnancySchema }),
    asyncHandler(async (req, res) => {
      const examination = await pregnancyService.createExamination(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ examination });
    })
  );

  router.patch(
    '/:id',
    requirePermission('breeding:write'),
    validateRequest({
      params: pregnancyIdParamSchema,
      body: updatePregnancySchema,
    }),
    asyncHandler(async (req, res) => {
      const examination = await pregnancyService.updateExamination(
        String(req.params.id),
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json({ examination });
    })
  );

  return router;
}

export const pregnancyRouter = createPregnancyRouter();
