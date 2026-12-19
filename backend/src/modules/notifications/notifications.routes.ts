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
  listNotificationsQuerySchema,
  resolveNotificationSchema,
  updateNotificationPreferencesSchema,
} from './notifications.schema.js';
import {
  prismaNotificationsService,
  type NotificationsServiceDeps,
} from './notifications.service.js';

export function createNotificationsRouter(
  notificationsService: NotificationsServiceDeps = prismaNotificationsService,
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  const router = Router();
  const authenticate = createAuthenticateMiddleware(sessionVerifier);

  router.use(authenticate);

  router.get(
    '/',
    requirePermission('dashboard:read'),
    validateRequest({ query: listNotificationsQuerySchema }),
    asyncHandler(async (req, res) => {
      const parsed = listNotificationsQuerySchema.parse(req.query);
      const center = await notificationsService.getNotificationCenter(
        req.user!.sub,
        req.user!.role,
        parsed
      );
      res.status(200).json(center);
    })
  );

  router.get(
    '/preferences',
    requirePermission('dashboard:read'),
    asyncHandler(async (req, res) => {
      const preferences = await notificationsService.getPreferences(
        req.user!.sub
      );
      res.status(200).json({ preferences });
    })
  );

  router.put(
    '/preferences',
    requirePermission('dashboard:read'),
    validateRequest({ body: updateNotificationPreferencesSchema }),
    asyncHandler(async (req, res) => {
      const preferences = await notificationsService.updatePreferences(
        req.user!.sub,
        req.body
      );
      res.status(200).json({ preferences });
    })
  );

  router.post(
    '/read-all',
    requirePermission('dashboard:read'),
    asyncHandler(async (req, res) => {
      const result = await notificationsService.markAllAsRead(req.user!.sub);
      res.status(200).json(result);
    })
  );

  router.post(
    '/:id/read',
    requirePermission('dashboard:read'),
    asyncHandler(async (req, res) => {
      await notificationsService.markAsRead(
        String(req.params.id),
        req.user!.sub
      );
      res.status(200).json({ ok: true });
    })
  );

  router.post(
    '/:id/unread',
    requirePermission('dashboard:read'),
    asyncHandler(async (req, res) => {
      await notificationsService.markAsUnread(
        String(req.params.id),
        req.user!.sub
      );
      res.status(200).json({ ok: true });
    })
  );

  router.post(
    '/:id/resolve',
    requirePermission('notifications:resolve'),
    validateRequest({ body: resolveNotificationSchema }),
    asyncHandler(async (req, res) => {
      const notification = await notificationsService.resolveNotification(
        String(req.params.id),
        req.user!.sub,
        req.user!.role,
        req.body
      );
      res.status(200).json({ notification });
    })
  );

  router.post(
    '/:id/reopen',
    requirePermission('notifications:resolve'),
    asyncHandler(async (req, res) => {
      const notification = await notificationsService.reopenNotification(
        String(req.params.id),
        req.user!.sub,
        req.user!.role
      );
      res.status(200).json({ notification });
    })
  );

  return router;
}

export const notificationsRouter = createNotificationsRouter();
