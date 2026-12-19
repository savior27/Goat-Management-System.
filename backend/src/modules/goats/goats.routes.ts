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
  assignFosterMotherSchema,
  createGoatSchema,
  goatIdParamSchema,
  goatPhotoParamSchema,
  listGoatsQuerySchema,
  registerNewbornKidSchema,
  replaceGoatPhotoSchema,
  updateGoatSchema,
  uploadGoatPhotoSchema,
} from './goats.schema.js';
import { prismaGoatsService, type GoatServiceDeps } from './goats.service.js';

export function createGoatsRouter(
  goatsService: GoatServiceDeps = prismaGoatsService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/next-id',
    requirePermission('herd:read'),
    asyncHandler(async (_req, res) => {
      const nextTagNumber = await goatsService.getNextTagPreview();
      res.status(200).json({ nextTagNumber });
    })
  );

  router.get(
    '/next-kid-id',
    requirePermission('herd:read'),
    asyncHandler(async (_req, res) => {
      const nextKidTagNumber = await goatsService.getNextKidTagPreview();
      res.status(200).json({ nextKidTagNumber });
    })
  );

  router.post(
    '/register-kid',
    requirePermission('herd:write'),
    validateRequest({ body: registerNewbornKidSchema }),
    asyncHandler(async (req, res) => {
      const result = await goatsService.registerNewbornKid(
        req.body,
        req.user!.sub
      );
      res.status(201).json(result);
    })
  );

  router.get(
    '/parent-options',
    requirePermission('herd:read'),
    asyncHandler(async (req, res) => {
      const excludeId =
        typeof req.query.excludeId === 'string'
          ? req.query.excludeId
          : undefined;
      const options = await goatsService.getParentOptions(excludeId);
      res.status(200).json(options);
    })
  );

  router.get(
    '/export',
    requirePermission('herd:read'),
    validateRequest({ query: listGoatsQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = listGoatsQuerySchema.parse(req.query);
      const csv = await goatsService.exportCsv(parsed);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="agfms-goats-${new Date().toISOString().slice(0, 10)}.csv"`
      );
      res.status(200).send(csv);
    })
  );

  router.get(
    '/',
    requirePermission('herd:read'),
    validateRequest({ query: listGoatsQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = listGoatsQuerySchema.parse(req.query);
      const data = await goatsService.listGoats(parsed);
      res.status(200).json(data);
    })
  );

  router.post(
    '/',
    requirePermission('herd:write'),
    validateRequest({ body: createGoatSchema }),
    asyncHandler(async (req, res) => {
      const created = await goatsService.registerGoat(req.body, req.user!.sub);
      res.status(201).json({ goat: created });
    })
  );

  router.get(
    '/:id',
    requirePermission('herd:read'),
    validateRequest({ params: goatIdParamSchema }),
    asyncHandler(async (req, res) => {
      const profile = await goatsService.getGoatProfile(
        String(req.params.id),
        req.user!.role
      );
      res.status(200).json(profile);
    })
  );

  router.patch(
    '/:id',
    requirePermission('herd:write'),
    validateRequest({
      params: goatIdParamSchema,
      body: updateGoatSchema,
    }),
    asyncHandler(async (req, res) => {
      const updated = await goatsService.updateGoat(
        String(req.params.id),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ goat: updated });
    })
  );

  router.post(
    '/:id/photos',
    requirePermission('herd:write'),
    validateRequest({
      params: goatIdParamSchema,
      body: uploadGoatPhotoSchema,
    }),
    asyncHandler(async (req, res) => {
      const photo = await goatsService.uploadGoatPhoto(
        String(req.params.id),
        req.body,
        req.user!.sub
      );
      res.status(201).json({ photo });
    })
  );

  router.patch(
    '/:id/foster-mother',
    requirePermission('herd:write'),
    validateRequest({
      params: goatIdParamSchema,
      body: assignFosterMotherSchema,
    }),
    asyncHandler(async (req, res) => {
      const goat = await goatsService.assignFosterMother(
        String(req.params.id),
        req.body.fosterMotherId ?? null,
        req.user!.sub
      );
      res.status(200).json({ goat });
    })
  );

  router.patch(
    '/:id/photos/:photoId/primary',
    requirePermission('herd:write'),
    validateRequest({ params: goatPhotoParamSchema }),
    asyncHandler(async (req, res) => {
      await goatsService.setPrimaryPhoto(
        String(req.params.id),
        String(req.params.photoId),
        req.user!.sub
      );
      res.status(200).json({ updated: true });
    })
  );

  router.put(
    '/:id/photos/:photoId',
    requirePermission('herd:write'),
    validateRequest({
      params: goatPhotoParamSchema,
      body: replaceGoatPhotoSchema,
    }),
    asyncHandler(async (req, res) => {
      const photo = await goatsService.replaceGoatPhoto(
        String(req.params.id),
        String(req.params.photoId),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ photo });
    })
  );

  router.delete(
    '/:id/photos/:photoId',
    requirePermission('herd:write'),
    validateRequest({ params: goatPhotoParamSchema }),
    asyncHandler(async (req, res) => {
      await goatsService.deleteGoatPhoto(
        String(req.params.id),
        String(req.params.photoId),
        req.user!.sub
      );
      res.status(200).json({ deleted: true });
    })
  );

  return router;
}

export const goatsRouter = createGoatsRouter();
