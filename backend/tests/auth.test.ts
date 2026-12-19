import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import type { Language, UserRole } from '@prisma/client';
import express from 'express';
import { createApp } from '../src/app.js';
import { createAuthRouter } from '../src/modules/auth/auth.routes.js';
import {
  createAuthService,
  type AuthRepository,
  type AuthUserRecord,
  type SessionRecord,
} from '../src/modules/auth/auth.service.js';
import { hashPassword, verifyPassword } from '../src/utils/crypto.js';

function createInMemoryAuthRepo(seedUsers: AuthUserRecord[]): AuthRepository {
  const users = new Map<string, AuthUserRecord>(
    seedUsers.map((u) => [u.id, { ...u }])
  );
  const sessions = new Map<string, SessionRecord>();

  return {
    ensureReady() {},
    async findUserByEmail(email) {
      for (const user of users.values()) {
        if (user.email === email) return { ...user };
      }
      return null;
    },
    async findUserById(id) {
      const user = users.get(id);
      if (!user) return null;
      const { passwordHash: _omit, ...pub } = user;
      return pub;
    },
    async listUsers() {
      return Array.from(users.values()).map(({ passwordHash: _omit, ...pub }) => pub);
    },
    async createUser(data) {
      const id = `user-${randomUUID()}`;
      const record: AuthUserRecord = {
        id,
        fullName: data.fullName,
        email: data.email,
        phone: data.phone ?? null,
        passwordHash: data.passwordHash,
        role: data.role,
        preferredLang: data.preferredLang,
        isActive: true,
        lastLoginAt: null,
        createdAt: new Date(),
      };
      users.set(id, record);
      const { passwordHash: _omit, ...pub } = record;
      return pub;
    },
    async updateUserLastLogin(userId, at) {
      const user = users.get(userId);
      if (user) user.lastLoginAt = at;
    },
    async setUserActiveStatus(userId, isActive) {
      const user = users.get(userId)!;
      user.isActive = isActive;
      const { passwordHash: _omit, ...pub } = user;
      return pub;
    },
    async createSession(data) {
      const session: SessionRecord = {
        id: `sess-${randomUUID()}`,
        userId: data.userId,
        tokenId: data.tokenId,
        userAgent: data.userAgent,
        ipAddress: data.ipAddress,
        expiresAt: data.expiresAt,
        lastUsedAt: new Date(),
        revokedAt: null,
        createdAt: new Date(),
      };
      sessions.set(session.id, session);
      return { ...session };
    },
    async findSessionByTokenId(tokenId) {
      for (const s of sessions.values()) {
        if (s.tokenId === tokenId) {
          const user = users.get(s.userId);
          if (!user) return null;
          return {
            ...s,
            user: {
              id: user.id,
              email: user.email,
              role: user.role,
              isActive: user.isActive,
            },
          };
        }
      }
      return null;
    },
    async findSessionById(sessionId) {
      const s = sessions.get(sessionId);
      return s ? { ...s } : null;
    },
    async listUserSessions(userId) {
      return Array.from(sessions.values())
        .filter((s) => s.userId === userId)
        .map((s) => ({ ...s }));
    },
    async touchSession(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s) s.lastUsedAt = at;
    },
    async revokeSession(sessionId, at) {
      const s = sessions.get(sessionId);
      if (s) s.revokedAt = at;
    },
    async revokeAllUserSessions(userId, at) {
      let count = 0;
      for (const s of sessions.values()) {
        if (s.userId === userId && !s.revokedAt) {
          s.revokedAt = at;
          count += 1;
        }
      }
      return count;
    },
    async recordAudit() {},
  };
}

async function startTestServer(authRepo: AuthRepository) {
  const authService = createAuthService(authRepo);
  const router = express.Router();
  router.use('/auth', createAuthRouter(authService));
  const app = createApp(router);

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  return {
    baseUrl,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((err) => (err ? reject(err) : resolve()))
      ),
  };
}

test('password hashing generates unique salts and verifies accurately', async () => {
  const hash1 = await hashPassword('AgaroStrongPass123!');
  const hash2 = await hashPassword('AgaroStrongPass123!');

  assert.notEqual(hash1, hash2);
  assert.equal(await verifyPassword('AgaroStrongPass123!', hash1), true);
  assert.equal(await verifyPassword('WrongPassword123!', hash1), false);
  assert.equal(await verifyPassword('AgaroStrongPass123!', 'malformed-hash'), false);
});

test('authentication lifecycle: login, protected /me, session tracking, logout revocation', async () => {
  const passwordHash = await hashPassword('AgaroPass2026!');
  const repo = createInMemoryAuthRepo([
    {
      id: 'u-admin',
      fullName: 'Kebede Admin',
      email: 'admin@agarogoatfarm.et',
      phone: null,
      passwordHash,
      role: 'ADMIN' as UserRole,
      preferredLang: 'EN' as Language,
      isActive: true,
    },
  ]);

  const srv = await startTestServer(repo);
  try {
    // Unauthenticated access rejected
    const unauthRes = await fetch(`${srv.baseUrl}/auth/me`);
    assert.equal(unauthRes.status, 401);

    // Invalid password rejected
    const badLogin = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@agarogoatfarm.et',
        password: 'WrongPassword!',
      }),
    });
    assert.equal(badLogin.status, 401);

    // Valid login succeeds and issues session + JWT
    const loginRes = await fetch(`${srv.baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@agarogoatfarm.et',
        password: 'AgaroPass2026!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginBody = (await loginRes.json()) as {
      token: string;
      session: { id: string };
      user: { role: string; roleLabel: string; permissions: string[] };
    };
    assert.ok(loginBody.token);
    assert.equal(loginBody.user.role, 'ADMIN');
    assert.equal(loginBody.user.roleLabel, 'Administrator');
    assert.ok(loginBody.user.permissions.includes('users:manage'));

    // Protected /me succeeds with token
    const meRes = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(meRes.status, 200);

    // Active sessions lists session
    const sessRes = await fetch(`${srv.baseUrl}/auth/sessions`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(sessRes.status, 200);
    const sessBody = (await sessRes.json()) as { sessions: Array<{ status: string }> };
    assert.equal(sessBody.sessions.length, 1);
    assert.equal(sessBody.sessions[0].status, 'ACTIVE');

    // Logout revokes the server session immediately
    const logoutRes = await fetch(`${srv.baseUrl}/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(logoutRes.status, 200);

    // Reusing the same JWT after logout is rejected with 401
    const afterLogoutMe = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.token}` },
    });
    assert.equal(afterLogoutMe.status, 401);
  } finally {
    await srv.close();
  }
});

test('role authorization across Administrator, Farm Manager, Veterinarian, and Farm Worker', async () => {
  const passwordHash = await hashPassword('RoleTestPass2026!');
  const roles: Array<{ id: string; email: string; role: UserRole }> = [
    { id: 'u-admin', email: 'admin@agaro.et', role: 'ADMIN' },
    { id: 'u-mgr', email: 'manager@agaro.et', role: 'MANAGER' },
    { id: 'u-vet', email: 'vet@agaro.et', role: 'VETERINARIAN' },
    { id: 'u-worker', email: 'worker@agaro.et', role: 'ATTENDANT' },
  ];

  const repo = createInMemoryAuthRepo(
    roles.map((r) => ({
      id: r.id,
      fullName: r.role,
      email: r.email,
      phone: null,
      passwordHash,
      role: r.role,
      preferredLang: 'EN' as Language,
      isActive: true,
    }))
  );

  const srv = await startTestServer(repo);
  try {
    const tokens: Record<string, string> = {};
    for (const r of roles) {
      const res = await fetch(`${srv.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: r.email, password: 'RoleTestPass2026!' }),
      });
      const data = (await res.json()) as { token: string };
      tokens[r.role] = data.token;
    }

    // GET /auth/users allowed for ADMIN & MANAGER, forbidden for VETERINARIAN & ATTENDANT
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/auth/users`, {
          headers: { Authorization: `Bearer ${tokens.ADMIN}` },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/auth/users`, {
          headers: { Authorization: `Bearer ${tokens.MANAGER}` },
        })
      ).status,
      200
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/auth/users`, {
          headers: { Authorization: `Bearer ${tokens.VETERINARIAN}` },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${srv.baseUrl}/auth/users`, {
          headers: { Authorization: `Bearer ${tokens.ATTENDANT}` },
        })
      ).status,
      403
    );

    // POST /auth/users allowed ONLY for ADMIN
    for (const nonAdmin of ['MANAGER', 'VETERINARIAN', 'ATTENDANT'] as const) {
      const res = await fetch(`${srv.baseUrl}/auth/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens[nonAdmin]}`,
        },
        body: JSON.stringify({
          fullName: 'New Worker',
          email: `new-${nonAdmin.toLowerCase()}@agaro.et`,
          password: 'Password123!',
          role: 'ATTENDANT',
        }),
      });
      assert.equal(res.status, 403);
    }

    const adminCreate = await fetch(`${srv.baseUrl}/auth/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tokens.ADMIN}`,
      },
      body: JSON.stringify({
        fullName: 'New Barn Worker',
        email: 'newworker@agaro.et',
        password: 'Password123!',
        role: 'ATTENDANT',
      }),
    });
    assert.equal(adminCreate.status, 201);

    // Deactivating worker revokes worker's active sessions immediately
    const deactivateRes = await fetch(
      `${srv.baseUrl}/auth/users/u-worker/status`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokens.ADMIN}`,
        },
        body: JSON.stringify({ isActive: false }),
      }
    );
    assert.equal(deactivateRes.status, 200);

    const workerAfterDeactivate = await fetch(`${srv.baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${tokens.ATTENDANT}` },
    });
    assert.equal(workerAfterDeactivate.status, 401);
  } finally {
    await srv.close();
  }
});
