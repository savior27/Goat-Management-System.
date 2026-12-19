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
  createDewormingSchema,
  createHealthExamSchema,
  createTreatmentSchema,
  createVaccinationSchema,
  createVetProtocolSchema,
  entityIdParamSchema,
  updateHealthExamSchema,
  updateTreatmentSchema,
  updateVetProtocolSchema,
} from './veterinary.schema.js';
import {
  prismaVeterinaryService,
  type VeterinaryServiceDeps,
} from './veterinary.service.js';

export function createVeterinaryRouter(
  veterinaryService: VeterinaryServiceDeps = prismaVeterinaryService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('health:read'),
    asyncHandler(async (_req, res) => {
      const overview = await veterinaryService.getOverview();
      res.status(200).json(overview);
    })
  );

  router.post(
    '/protocols',
    requirePermission('health:schedule'),
    validateRequest({ body: createVetProtocolSchema }),
    asyncHandler(async (req, res) => {
      const protocol = await veterinaryService.createProtocol(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ protocol });
    })
  );

  router.patch(
    '/protocols/:id',
    requirePermission('health:schedule'),
    validateRequest({
      params: entityIdParamSchema,
      body: updateVetProtocolSchema,
    }),
    asyncHandler(async (req, res) => {
      const protocol = await veterinaryService.updateProtocol(
        String(req.params.id),
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json({ protocol });
    })
  );

  router.post(
    '/exams',
    requirePermission('health:write'),
    validateRequest({ body: createHealthExamSchema }),
    asyncHandler(async (req, res) => {
      const examination = await veterinaryService.createHealthExam(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ examination });
    })
  );

  router.patch(
    '/exams/:id',
    requirePermission('health:write'),
    validateRequest({
      params: entityIdParamSchema,
      body: updateHealthExamSchema,
    }),
    asyncHandler(async (req, res) => {
      const examination = await veterinaryService.updateHealthExam(
        String(req.params.id),
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json({ examination });
    })
  );

  router.post(
    '/treatments',
    requirePermission('health:write'),
    validateRequest({ body: createTreatmentSchema }),
    asyncHandler(async (req, res) => {
      const treatment = await veterinaryService.createTreatment(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ treatment });
    })
  );

  router.patch(
    '/treatments/:id',
    requirePermission('health:write'),
    validateRequest({
      params: entityIdParamSchema,
      body: updateTreatmentSchema,
    }),
    asyncHandler(async (req, res) => {
      const treatment = await veterinaryService.updateTreatment(
        String(req.params.id),
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json({ treatment });
    })
  );

  router.post(
    '/vaccinations',
    requirePermission('health:write'),
    validateRequest({ body: createVaccinationSchema }),
    asyncHandler(async (req, res) => {
      const vaccination = await veterinaryService.createVaccination(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ vaccination });
    })
  );

  router.post(
    '/dewormings',
    requirePermission('health:write'),
    validateRequest({ body: createDewormingSchema }),
    asyncHandler(async (req, res) => {
      const deworming = await veterinaryService.createDeworming(
        req.body,
        req.user!.sub,
        req.user!.role
      );
      res.status(201).json({ deworming });
    })
  );

  return router;
}

export const veterinaryRouter = createVeterinaryRouter();
