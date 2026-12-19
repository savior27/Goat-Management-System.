import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';
import { env } from '../config/env.js';
import { hasAllPermissions, type Permission } from '../config/rbac.js';
import { defaultAuthService } from '../modules/auth/auth.service.js';
import { forbidden, unauthorized } from '../utils/appError.js';

export interface AuthenticatedPayload {
  sub: string;
  email: string;
  role: UserRole;
  sid: string;
  jti: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedPayload;
    }
  }
}

export interface SessionVerifier {
  verifyActiveSession(tokenId: string): Promise<{
    id: string;
    user: { id: string; email: string; role: UserRole; isActive: boolean };
  }>;
}

/**
 * Creates middleware verifying Bearer JWT signature, expiry, and active non-revoked server session.
 */
export function createAuthenticateMiddleware(
  sessionVerifier: SessionVerifier = defaultAuthService
) {
  return async (
    req: Request,
    _res: Response,
    next: NextFunction
  ): Promise<void> => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      next(unauthorized('Missing or invalid authorization header'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(unauthorized('Empty authentication token'));
      return;
    }

    let decoded: AuthenticatedPayload;
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as AuthenticatedPayload;
      if (!decoded?.sub || !decoded?.role || !decoded?.jti || !decoded?.sid) {
        next(unauthorized('Malformed authentication token'));
        return;
      }
    } catch {
      next(unauthorized('Invalid or expired authentication token'));
      return;
    }

    try {
      const session = await sessionVerifier.verifyActiveSession(decoded.jti);
      if (session.user.id !== decoded.sub || session.id !== decoded.sid) {
        next(unauthorized('Token does not match active session'));
        return;
      }

      req.user = {
        sub: session.user.id,
        email: session.user.email,
        role: session.user.role,
        sid: session.id,
        jti: decoded.jti,
      };
      next();
    } catch (err) {
      next(err);
    }
  };
}

export const authenticate = createAuthenticateMiddleware();

/**
 * Restricts route access to one of the specified farm staff roles.
 */
export function authorize(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(forbidden('Your role does not permit this operation'));
      return;
    }

    next();
  };
}

/**
 * Restricts route access to roles possessing all specified RBAC permissions.
 */
export function requirePermission(...requiredPermissions: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized());
      return;
    }

    if (!hasAllPermissions(req.user.role, requiredPermissions)) {
      next(
        forbidden(
          `Role ${req.user.role} lacks required permission (${requiredPermissions.join(', ')})`
        )
      );
      return;
    }

    next();
  };
}
