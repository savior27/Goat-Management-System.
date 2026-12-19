import type { UserRole } from '@prisma/client';

export type Permission =
  | 'dashboard:read'
  | 'finance:read'
  | 'finance:write'
  | 'reports:read'
  | 'herd:read'
  | 'herd:write'
  | 'breeding:read'
  | 'breeding:write'
  | 'health:read'
  | 'health:write'
  | 'health:prescribe'
  | 'health:schedule'
  | 'feeding:write'
  | 'weight:write'
  | 'deaths:write'
  | 'notifications:resolve'
  | 'settings:read'
  | 'settings:write'
  | 'users:read'
  | 'users:manage'
  | 'sessions:manage_all';

export const ROLE_DISPLAY_NAMES: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  MANAGER: 'Farm Manager',
  VETERINARIAN: 'Veterinarian',
  ATTENDANT: 'Farm Worker',
};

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
    'health:prescribe',
    'health:schedule',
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
    'health:prescribe',
    'health:schedule',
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

export function getPermissionsForRole(role: UserRole): Permission[] {
  return [...ROLE_PERMISSIONS[role]];
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function hasAllPermissions(
  role: UserRole,
  required: readonly Permission[]
): boolean {
  return required.every((perm) => hasPermission(role, perm));
}
