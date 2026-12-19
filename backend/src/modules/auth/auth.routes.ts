import { Router } from 'express';
import {
  authorize,
  createAuthenticateMiddleware,
  requirePermission,
} from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import {
  createUserSchema,
  loginSchema,
  sessionIdParamSchema,
  updateUserStatusSchema,
  userIdParamSchema,
} from './auth.schema.js';
import { defaultAuthService } from './auth.service.js';

export function createAuthRouter(
  authService: ReturnType<typeof import('./auth.service.js').createAuthService> = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(authService);

  router.post(
    '/login',
    validateRequest({ body: loginSchema }),
    asyncHandler(async (req, res) => {
      const result = await authService.loginStaff(req.body, {
        userAgent: req.get('user-agent') ?? null,
        ipAddress: req.ip ?? null,
      });
      res.status(200).json(result);
    })
  );

  router.post(
    '/logout',
    authenticate,
    asyncHandler(async (req, res) => {
      const result = await authService.logoutSession(
        req.user!.sid,
        req.user!.sub
      );
      res.status(200).json(result);
    })
  );

  router.post(
    '/logout-all',
    authenticate,
    asyncHandler(async (req, res) => {
      const result = await authService.logoutAllSessions(req.user!.sub);
      res.status(200).json(result);
    })
  );

  router.get(
    '/me',
    authenticate,
    asyncHandler(async (req, res) => {
      const profile = await authService.getStaffProfile(
        req.user!.sub,
        req.user!.sid
      );
      res.status(200).json(profile);
    })
  );

  router.get(
    '/sessions',
    authenticate,
    asyncHandler(async (req, res) => {
      const targetUserId =
        typeof req.query.userId === 'string' ? req.query.userId : undefined;
      const sessions = await authService.listSessions(
        req.user!.sub,
        req.user!.role,
        targetUserId
      );
      res.status(200).json({ sessions });
    })
  );

  router.delete(
    '/sessions/:sessionId',
    authenticate,
    validateRequest({ params: sessionIdParamSchema }),
    asyncHandler(async (req, res) => {
      const result = await authService.revokeSessionById(
        String(req.params.sessionId),
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json(result);
    })
  );

  router.get(
    '/users',
    authenticate,
    requirePermission('users:read'),
    asyncHandler(async (_req, res) => {
      const users = await authService.listStaffUsers();
      res.status(200).json({ users });
    })
  );

  router.post(
    '/users',
    authenticate,
    authorize('ADMIN'),
    requirePermission('users:manage'),
    validateRequest({ body: createUserSchema }),
    asyncHandler(async (req, res) => {
      const user = await authService.createStaffUser(req.body, req.user!.sub);
      res.status(201).json({ user });
    })
  );

  router.patch(
    '/users/:userId/status',
    authenticate,
    authorize('ADMIN'),
    requirePermission('users:manage'),
    validateRequest({
      params: userIdParamSchema,
      body: updateUserStatusSchema,
    }),
    asyncHandler(async (req, res) => {
      const user = await authService.setStaffActiveStatus(
        String(req.params.userId),
        req.body.isActive,
        req.user!.sub
      );
      res.status(200).json({ user });
    })
  );

  return router;
}

export const authRouter = createAuthRouter();
