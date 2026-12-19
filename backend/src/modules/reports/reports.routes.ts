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
  exportReportsQuerySchema,
  reportsQuerySchema,
} from './reports.schema.js';
import {
  prismaReportsService,
  type ReportsServiceDeps,
} from './reports.service.js';

export function createReportsRouter(
  reportsService: ReportsServiceDeps = prismaReportsService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('reports:read'),
    validateRequest({ query: reportsQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = reportsQuerySchema.parse(req.query);
      const overview = await reportsService.getOverview(req.user!.role, parsed);
      res.status(200).json(overview);
    })
  );

  router.get(
    '/export',
    requirePermission('reports:read'),
    validateRequest({ query: exportReportsQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = exportReportsQuerySchema.parse(req.query);
      const exported = await reportsService.exportReport(req.user!.role, {
        format: parsed.format,
        reportKey: parsed.reportKey,
        filters: {
          startDate: parsed.startDate,
          endDate: parsed.endDate,
          goatId: parsed.goatId,
        },
      });
      res.setHeader('Content-Type', exported.contentType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${exported.fileName}"`
      );
      res.status(200).send(exported.buffer);
    })
  );

  return router;
}

export const reportsRouter = createReportsRouter();
