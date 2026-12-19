import type { AuthUser, Permission, UserRole } from '../types/common';

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  ADMIN: [
    'dashboard:read',
    'finance:read',
    'finance:write',
    'reports:read',
    'herd:read',
    'herd:write',
    'breeding:read',
    'breeding:write',
    'health:read',
    'health:write',
    'feeding:write',
    'weight:write',
    'deaths:write',
    'notifications:resolve',
    'settings:read',
    'settings:write',
    'users:read',
    'users:manage',
    'sessions:manage_all',
  ],
  MANAGER: [
    'dashboard:read',
    'finance:read',
    'finance:write',
    'reports:read',
    'herd:read',
    'herd:write',
    'breeding:read',
    'breeding:write',
    'health:read',
    'health:write',
    'feeding:write',
    'weight:write',
    'deaths:write',
    'notifications:resolve',
    'settings:read',
    'settings:write',
    'users:read',
  ],
  VETERINARIAN: [
    'dashboard:read',
    'reports:read',
    'herd:read',
    'breeding:read',
    'breeding:write',
    'health:read',
    'health:write',
    'weight:write',
    'deaths:write',
    'notifications:resolve',
    'settings:read',
  ],
  ATTENDANT: [
    'dashboard:read',
    'herd:read',
    'herd:write',
    'breeding:read',
    'health:read',
    'feeding:write',
    'weight:write',
    'settings:read',
  ],
} as const;

export function userHasPermission(
  user: AuthUser | null,
  permission: Permission
): boolean {
  if (!user) return false;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(permission);
  }
  return ROLE_PERMISSIONS[user.role].includes(permission);
}
