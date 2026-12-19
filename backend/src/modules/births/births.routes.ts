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
  birthIdParamSchema,
  kidRecordIdParamSchema,
  recordBirthSchema,
  updateBirthPostDeliverySchema,
  updateNewbornKidSchema,
} from './births.schema.js';
import {
  prismaBirthsService,
  type BirthServiceDeps,
} from './births.service.js';

export function createBirthsRouter(
  birthsService: BirthServiceDeps = prismaBirthsService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('breeding:read'),
    asyncHandler(async (_req, res) => {
      const overview = await birthsService.getOverview();
      res.status(200).json(overview);
    })
  );

  router.post(
    '/',
    requirePermission('breeding:write'),
    validateRequest({ body: recordBirthSchema }),
    asyncHandler(async (req, res) => {
      const birth = await birthsService.recordBirth(req.body, req.user!.sub);
      res.status(201).json({ birth });
    })
  );

  router.patch(
    '/kids/:kidId',
    requirePermission('breeding:write'),
    validateRequest({
      params: kidRecordIdParamSchema,
      body: updateNewbornKidSchema,
    }),
    asyncHandler(async (req, res) => {
      const kid = await birthsService.updateKid(
        String(req.params.kidId),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ kid });
    })
  );

  router.patch(
    '/:id',
    requirePermission('breeding:write'),
    validateRequest({
      params: birthIdParamSchema,
      body: updateBirthPostDeliverySchema,
    }),
    asyncHandler(async (req, res) => {
      const birth = await birthsService.updatePostDelivery(
        String(req.params.id),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ birth });
    })
  );

  return router;
}

export const birthsRouter = createBirthsRouter();
