import { randomUUID } from 'node:crypto';
import type { Language, UserRole } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { env, isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import {
  getPermissionsForRole,
  ROLE_DISPLAY_NAMES,
  type Permission,
} from '../../config/rbac.js';
import {
  AppError,
  badRequest,
  conflict,
  forbidden,
  notFound,
  unauthorized,
} from '../../utils/appError.js';
import { hashPassword, verifyPassword } from '../../utils/crypto.js';
import type { CreateUserInput, LoginInput } from './auth.schema.js';

export interface AuthUserRecord {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
  role: UserRole;
  preferredLang: Language;
  isActive: boolean;
  lastLoginAt?: Date | null;
  createdAt?: Date;
}

export interface SessionRecord {
  id: string;
  userId: string;
  tokenId: string;
  userAgent: string | null;
  ipAddress: string | null;
  expiresAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface PublicStaffProfile {
  id: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  roleLabel: string;
  preferredLang: 'en' | 'am';
  isActive?: boolean;
  permissions: Permission[];
  createdAt?: Date;
  lastLoginAt?: Date | null;
}

export interface AuthRepository {
  ensureReady(): void;
  findUserByEmail(email: string): Promise<AuthUserRecord | null>;
  findUserById(id: string): Promise<Omit<AuthUserRecord, 'passwordHash'> | null>;
  listUsers(): Promise<Array<Omit<AuthUserRecord, 'passwordHash'>>>;
  createUser(data: {
    fullName: string;
    email: string;
    phone?: string;
    passwordHash: string;
    role: UserRole;
    preferredLang: Language;
  }): Promise<Omit<AuthUserRecord, 'passwordHash'>>;
  updateUserLastLogin(userId: string, at: Date): Promise<void>;
  setUserActiveStatus(
    userId: string,
    isActive: boolean
  ): Promise<Omit<AuthUserRecord, 'passwordHash'>>;
  createSession(data: {
    userId: string;
    tokenId: string;
    userAgent: string | null;
    ipAddress: string | null;
    expiresAt: Date;
  }): Promise<SessionRecord>;
  findSessionByTokenId(
    tokenId: string
  ): Promise<(SessionRecord & { user: { id: string; email: string; role: UserRole; isActive: boolean } }) | null>;
  findSessionById(sessionId: string): Promise<SessionRecord | null>;
  listUserSessions(userId: string): Promise<SessionRecord[]>;
  touchSession(sessionId: string, at: Date): Promise<void>;
  revokeSession(sessionId: string, at: Date): Promise<void>;
  revokeAllUserSessions(userId: string, at: Date): Promise<number>;
  recordAudit(data: {
    userId: string | null;
    action: string;
    entityType: string;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }): Promise<void>;
}

const prismaAuthRepository: AuthRepository = {
  ensureReady() {
    if (!isDatabaseConfigured()) {
      throw new AppError(
        'PostgreSQL credentials are not yet configured in backend/.env',
        503,
        'DATABASE_UNCONFIGURED'
      );
    }
  },
  async findUserByEmail(email) {
    return prisma.user.findUnique({ where: { email } });
  },
  async findUserById(id) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        preferredLang: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  },
  async listUsers() {
    return prisma.user.findMany({
      orderBy: [{ role: 'asc' }, { fullName: 'asc' }],
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        preferredLang: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  },
  async createUser(data) {
    return prisma.user.create({
      data,
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        preferredLang: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  },
  async updateUserLastLogin(userId, at) {
    await prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: at },
    });
  },
  async setUserActiveStatus(userId, isActive) {
    return prisma.user.update({
      where: { id: userId },
      data: { isActive },
      select: {
        id: true,
        fullName: true,
        email: true,
        phone: true,
        role: true,
        preferredLang: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  },
  async createSession(data) {
    return prisma.userSession.create({ data });
  },
  async findSessionByTokenId(tokenId) {
    return prisma.userSession.findUnique({
      where: { tokenId },
      include: {
        user: {
          select: { id: true, email: true, role: true, isActive: true },
        },
      },
    });
  },
  async findSessionById(sessionId) {
    return prisma.userSession.findUnique({ where: { id: sessionId } });
  },
  async listUserSessions(userId) {
    return prisma.userSession.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
  },
  async touchSession(sessionId, at) {
    await prisma.userSession.update({
      where: { id: sessionId },
      data: { lastUsedAt: at },
    });
  },
  async revokeSession(sessionId, at) {
    await prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: at },
    });
  },
  async revokeAllUserSessions(userId, at) {
    const res = await prisma.userSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: at },
    });
    return res.count;
  },
  async recordAudit(data) {
    await prisma.auditLog.create({
      data: {
        userId: data.userId,
        action: data.action,
        entityType: data.entityType,
        entityId: data.entityId,
        metadata: data.metadata ? (data.metadata as object) : undefined,
      },
    });
  },
};

export function parseDurationMs(expr: string): number {
  const trimmed = expr.trim();
  const directSeconds = Number(trimmed);
  if (Number.isFinite(directSeconds) && directSeconds > 0) {
    return directSeconds * 1000;
  }

  const match = /^(\d+)\s*(s|m|h|d)$/i.exec(trimmed);
  if (!match) {
    return 12 * 60 * 60 * 1000;
  }

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

function toPublicProfile(
  user: Omit<AuthUserRecord, 'passwordHash'>
): PublicStaffProfile {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    roleLabel: ROLE_DISPLAY_NAMES[user.role],
    preferredLang: user.preferredLang === 'AM' ? 'am' : 'en',
    isActive: user.isActive,
    permissions: getPermissionsForRole(user.role),
    createdAt: user.createdAt,
    lastLoginAt: user.lastLoginAt,
  };
}

export function createAuthService(repo: AuthRepository = prismaAuthRepository) {
  return {
    async loginStaff(
      input: LoginInput,
      meta: { userAgent?: string | null; ipAddress?: string | null } = {}
    ) {
      repo.ensureReady();

      const user = await repo.findUserByEmail(input.email);
      if (!user || !user.isActive) {
        throw unauthorized('Invalid email or password');
      }

      const valid = await verifyPassword(input.password, user.passwordHash);
      if (!valid) {
        throw unauthorized('Invalid email or password');
      }

      const now = new Date();
      const ttlMs = parseDurationMs(env.JWT_EXPIRES_IN);
      const expiresAt = new Date(now.getTime() + ttlMs);
      const tokenId = randomUUID();

      const session = await repo.createSession({
        userId: user.id,
        tokenId,
        userAgent: meta.userAgent ?? null,
        ipAddress: meta.ipAddress ?? null,
        expiresAt,
      });

      await repo.updateUserLastLogin(user.id, now);
      await repo.recordAudit({
        userId: user.id,
        action: 'USER_LOGIN',
        entityType: 'UserSession',
        entityId: session.id,
        metadata: { role: user.role, ipAddress: meta.ipAddress ?? null },
      });

      const token = jwt.sign(
        {
          sub: user.id,
          email: user.email,
          role: user.role,
          sid: session.id,
          jti: tokenId,
        },
        env.JWT_SECRET,
        { expiresIn: Math.floor(ttlMs / 1000) }
      );

      return {
        token,
        session: {
          id: session.id,
          expiresAt: session.expiresAt.toISOString(),
        },
        user: toPublicProfile(user),
      };
    },

    async verifyActiveSession(tokenId: string) {
      repo.ensureReady();

      const session = await repo.findSessionByTokenId(tokenId);
      if (!session) {
        throw unauthorized('Session not found or expired');
      }
      if (session.revokedAt) {
        throw unauthorized('Session has been signed out');
      }
      if (session.expiresAt.getTime() <= Date.now()) {
        throw unauthorized('Session has expired');
      }
      if (!session.user.isActive) {
        throw unauthorized('Staff account is deactivated');
      }

      // Refresh lastUsedAt when older than 60 seconds to avoid unnecessary writes
      if (Date.now() - session.lastUsedAt.getTime() > 60_000) {
        await repo.touchSession(session.id, new Date());
      }

      return session;
    },

    async logoutSession(sessionId: string, userId: string) {
      repo.ensureReady();

      const session = await repo.findSessionById(sessionId);
      if (!session || session.userId !== userId) {
        throw notFound('Active session not found');
      }

      if (!session.revokedAt) {
        await repo.revokeSession(session.id, new Date());
        await repo.recordAudit({
          userId,
          action: 'USER_LOGOUT',
          entityType: 'UserSession',
          entityId: session.id,
        });
      }

      return { revoked: true };
    },

    async logoutAllSessions(userId: string) {
      repo.ensureReady();

      const count = await repo.revokeAllUserSessions(userId, new Date());
      await repo.recordAudit({
        userId,
        action: 'USER_LOGOUT_ALL',
        entityType: 'User',
        entityId: userId,
        metadata: { revokedCount: count },
      });
      return { revokedCount: count };
    },

    async getStaffProfile(userId: string, sessionId?: string) {
      repo.ensureReady();

      const user = await repo.findUserById(userId);
      if (!user || !user.isActive) {
        throw unauthorized('Staff account not active or not found');
      }

      const session = sessionId ? await repo.findSessionById(sessionId) : null;

      return {
        user: toPublicProfile(user),
        session: session
          ? {
              id: session.id,
              expiresAt: session.expiresAt.toISOString(),
              lastUsedAt: session.lastUsedAt.toISOString(),
            }
          : null,
      };
    },

    async listSessions(requestingUserId: string, requestingRole: UserRole, targetUserId?: string) {
      repo.ensureReady();

      const effectiveUserId =
        targetUserId && targetUserId !== requestingUserId
          ? (() => {
              if (requestingRole !== 'ADMIN') {
                throw forbidden('Only Administrators can inspect another user’s sessions');
              }
              return targetUserId;
            })()
          : requestingUserId;

      const rows = await repo.listUserSessions(effectiveUserId);
      const now = Date.now();

      return rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        userAgent: row.userAgent,
        ipAddress: row.ipAddress,
        createdAt: row.createdAt.toISOString(),
        lastUsedAt: row.lastUsedAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
        status: row.revokedAt
          ? 'REVOKED'
          : row.expiresAt.getTime() <= now
            ? 'EXPIRED'
            : 'ACTIVE',
      }));
    },

    async revokeSessionById(
      sessionId: string,
      requestingUserId: string,
      requestingRole: UserRole
    ) {
      repo.ensureReady();

      const session = await repo.findSessionById(sessionId);
      if (!session) {
        throw notFound('Session not found');
      }
      if (session.userId !== requestingUserId && requestingRole !== 'ADMIN') {
        throw forbidden('You can only revoke your own sessions');
      }
      if (!session.revokedAt) {
        await repo.revokeSession(session.id, new Date());
        await repo.recordAudit({
          userId: requestingUserId,
          action: 'SESSION_REVOKED',
          entityType: 'UserSession',
          entityId: session.id,
          metadata: { targetUserId: session.userId },
        });
      }

      return { revoked: true };
    },

    async listStaffUsers() {
      repo.ensureReady();
      const users = await repo.listUsers();
      return users.map(toPublicProfile);
    },

    async createStaffUser(input: CreateUserInput, actorUserId?: string) {
      repo.ensureReady();

      const existing = await repo.findUserByEmail(input.email);
      if (existing) {
        throw conflict('An account with this email already exists');
      }

      const passwordHash = await hashPassword(input.password);
      const created = await repo.createUser({
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        passwordHash,
        role: input.role,
        preferredLang: input.preferredLang,
      });

      await repo.recordAudit({
        userId: actorUserId ?? null,
        action: 'USER_CREATED',
        entityType: 'User',
        entityId: created.id,
        metadata: { email: created.email, role: created.role },
      });

      return toPublicProfile(created);
    },

    async setStaffActiveStatus(
      targetUserId: string,
      isActive: boolean,
      actorUserId: string
    ) {
      repo.ensureReady();

      if (targetUserId === actorUserId && !isActive) {
        throw badRequest('Administrators cannot deactivate their own active account');
      }

      const existing = await repo.findUserById(targetUserId);
      if (!existing) {
        throw notFound('Staff user not found');
      }

      const updated = await repo.setUserActiveStatus(targetUserId, isActive);
      if (!isActive) {
        await repo.revokeAllUserSessions(targetUserId, new Date());
      }

      await repo.recordAudit({
        userId: actorUserId,
        action: isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
        entityType: 'User',
        entityId: targetUserId,
      });

      return toPublicProfile(updated);
    },
  };
}

export const defaultAuthService = createAuthService();
export const loginStaff = defaultAuthService.loginStaff;
export const getStaffProfile = defaultAuthService.getStaffProfile;
export const createStaffUser = defaultAuthService.createStaffUser;
