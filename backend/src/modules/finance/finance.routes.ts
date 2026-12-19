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
  attachReceiptSchema,
  createTransactionSchema,
  financeQuerySchema,
  updateGoatValuationSchema,
} from './finance.schema.js';
import {
  prismaFinanceService,
  type FinanceServiceDeps,
} from './finance.service.js';

export function createFinanceRouter(
  financeService: FinanceServiceDeps = prismaFinanceService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('finance:read'),
    validateRequest({ query: financeQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = financeQuerySchema.parse(req.query);
      const overview = await financeService.getOverview(parsed);
      res.status(200).json(overview);
    })
  );

  router.post(
    '/transactions',
    requirePermission('finance:write'),
    validateRequest({ body: createTransactionSchema }),
    asyncHandler(async (req, res) => {
      const result = await financeService.createTransaction(
        req.body,
        req.user!.sub
      );
      res.status(result.deduplicated ? 200 : 201).json(result);
    })
  );

  router.post(
    '/transactions/:id/receipt',
    requirePermission('finance:write'),
    validateRequest({ body: attachReceiptSchema }),
    asyncHandler(async (req, res) => {
      const transaction = await financeService.attachReceipt(
        String(req.params.id),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ transaction });
    })
  );

  router.patch(
    '/livestock-valuation/:goatId',
    requirePermission('finance:write'),
    validateRequest({ body: updateGoatValuationSchema }),
    asyncHandler(async (req, res) => {
      const valuation = await financeService.updateGoatValuation(
        String(req.params.goatId),
        req.body,
        req.user!.sub
      );
      res.status(200).json({ valuation });
    })
  );

  return router;
}

export const financeRouter = createFinanceRouter();
