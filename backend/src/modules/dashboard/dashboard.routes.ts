import { Router } from 'express';
import {
  createAuthenticateMiddleware,
  requirePermission,
  type SessionVerifier,
} from '../../middleware/auth.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { defaultAuthService } from '../auth/auth.service.js';
import { defaultDashboardService } from './dashboard.service.js';

export function createDashboardRouter(
  dashboardService: ReturnType<typeof import('./dashboard.service.js').createDashboardService> = defaultDashboardService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.get(
    '/summary',
    authenticate,
    requirePermission('dashboard:read'),
    asyncHandler(async (req, res) => {
      const summary = await dashboardService.getSummary(req.user!.role);
      res.status(200).json(summary);
    })
  );

  router.get(
    '/finance',
    authenticate,
    requirePermission('finance:read'),
    asyncHandler(async (req, res) => {
      const finance = await dashboardService.getFinanceOnly(req.user!.role);
      res.status(200).json({ finance });
    })
  );

  return router;
}

export const dashboardRouter = createDashboardRouter();
