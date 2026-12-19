import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Database,
  HardDrive,
  KeyRound,
  LogOut,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import type {
  AuthUser,
  Language,
  StaffSessionItem,
  UserRole,
} from '../../types/common';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { FormInput, FormSelect } from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';

export function SettingsPage() {
  const { language, setLanguage, t } = useI18n();
  const { user, session, hasPermission, signOutAll } = useAuth();
  const {
    syncQueue,
    pendingCount,
    conflictCount,
    syncedHistoryCount,
    apiHealth,
    apiReachable,
    isSyncing,
    syncNow,
    syncOfflinePackNow,
    clearCompletedHistory,
    setSyncDrawerOpen,
    refreshHealth,
  } = useNetwork();

  const [farmName, setFarmName] = useState('Agaro Highland Goat Farm');
  const [location, setLocation] = useState('Agaro, Jimma Zone, Oromia');
  const [prefLang, setPrefLang] = useState<Language>(language);
  const [formError, setFormError] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState(false);

  const [sessions, setSessions] = useState<StaffSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [staffUsers, setStaffUsers] = useState<AuthUser[]>([]);
  const [staffError, setStaffError] = useState<string | null>(null);

  const [newFullName, setNewFullName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('ATTENDANT');
  const [creatingStaff, setCreatingStaff] = useState(false);

  const canReadUsers = hasPermission('users:read');
  const canManageUsers = hasPermission('users:manage');

  useEffect(() => {
    void offlineDb.getPreferences().then((prefs) => {
      setFarmName(prefs.farmName);
      setLocation(prefs.location);
      setPrefLang(prefs.language);
    });
  }, []);

  const loadSecurityData = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const sRes = await apiRequest<{ sessions: StaffSessionItem[] }>(
        '/auth/sessions'
      );
      setSessions(sRes.sessions);
    } catch {
      setSessions([]);
    } finally {
      setSessionsLoading(false);
    }

    if (canReadUsers) {
      try {
        const uRes = await apiRequest<{ users: AuthUser[] }>('/auth/users');
        setStaffUsers(uRes.users);
      } catch {
        setStaffUsers([]);
      }
    }
  }, [canReadUsers]);

  useEffect(() => {
    void loadSecurityData();
  }, [loadSecurityData]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavedBanner(false);

    if (farmName.trim().length < 3) {
      setFormError(t.settings.validationRequired);
      return;
    }

    setFormError(null);
    await offlineDb.savePreferences({
      farmName: farmName.trim(),
      location: location.trim(),
      language: prefLang,
    });
    setLanguage(prefLang);
    setSavedBanner(true);
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await apiRequest(`/auth/sessions/${sessionId}`, { method: 'DELETE' });
      await loadSecurityData();
    } catch {
      // Ignore transient errors
    }
  };

  const handleCreateStaff = async (e: FormEvent) => {
    e.preventDefault();
    setStaffError(null);
    setCreatingStaff(true);
    try {
      await apiRequest('/auth/users', {
        method: 'POST',
        body: {
          fullName: newFullName.trim(),
          email: newEmail.trim(),
          phone: newPhone.trim() || undefined,
          password: newPassword,
          role: newRole,
          preferredLang: language === 'am' ? 'AM' : 'EN',
        },
      });
      setNewFullName('');
      setNewEmail('');
      setNewPhone('');
      setNewPassword('');
      setNewRole('ATTENDANT');
      await loadSecurityData();
    } catch (err) {
      setStaffError(
        err instanceof ApiError ? err.message : 'Unable to create staff account'
      );
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleToggleUserStatus = async (target: AuthUser) => {
    setStaffError(null);
    try {
      await apiRequest(`/auth/users/${target.id}/status`, {
        method: 'PATCH',
        body: { isActive: !target.isActive },
      });
      await loadSecurityData();
    } catch (err) {
      setStaffError(
        err instanceof ApiError ? err.message : 'Unable to update staff status'
      );
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.modules.settings.title}
        subtitle={t.modules.settings.subtitle}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Local Farm Profile & Language Form */}
        <Card>
          <CardHeader title={t.settings.farmProfileTitle} />

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <FormInput
              id="farm-name"
              label={t.settings.farmNameLabel}
              value={farmName}
              onChange={(e) => setFarmName(e.target.value)}
              error={formError ?? undefined}
              required
            />

            <FormInput
              id="farm-location"
              label={t.settings.locationLabel}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              required
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <FormSelect
                id="pref-language"
                label={t.settings.languagePrefLabel}
                value={prefLang}
                onChange={(e) => setPrefLang(e.target.value as Language)}
              >
                <option value="en">English (EN)</option>
                <option value="am">አማርኛ (AM)</option>
              </FormSelect>

              <FormInput
                id="currency"
                label={t.settings.currencyLabel}
                value="ETB (Birr)"
                disabled
              />

              <FormInput
                id="weight-unit"
                label={t.settings.weightUnitLabel}
                value="Kilograms (kg)"
                disabled
              />
            </div>

            {savedBanner && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[#B7DFC3] bg-[#E6F4EA] px-3.5 py-2.5 text-xs font-medium text-[#1B4332]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.settings.savedSuccess}</span>
              </div>
            )}

            <div className="pt-1">
              <Button type="submit" variant="primary">
                {t.settings.savePreferences}
              </Button>
            </div>
          </form>
        </Card>

        {/* Offline IndexedDB Sync Queue & API Diagnostics */}
        <Card>
          <CardHeader title={t.settings.offlineStorageTitle} />

          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#54625A]">
                  <Database className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>{t.settings.apiStatusLabel}</span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#132A1F]">
                  {apiReachable ? t.dashboard.reachable : t.dashboard.unreachable}
                </p>
                <p className="mt-0.5 text-xs text-[#64746A]">
                  {apiHealth?.database.message ?? t.dashboard.unconfigured}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#54625A]">
                  <HardDrive className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>{t.settings.queuedItemsLabel}</span>
                </div>
                <p className="mt-1.5 text-2xl font-bold text-[#132A1F]">
                  {pendingCount}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <Button
                variant="primary"
                size="sm"
                disabled={pendingCount === 0 || isSyncing || !apiReachable}
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => void syncNow()}
              >
                {isSyncing ? 'Syncing...' : `Sync Now (${pendingCount})`}
              </Button>

              <Button
                variant="outline"
                size="sm"
                disabled={!apiReachable}
                onClick={() => void syncOfflinePackNow()}
              >
                Cache Offline Pack
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={() => setSyncDrawerOpen(true)}
              >
                Open Sync Center
                {conflictCount > 0 ? ` (${conflictCount} conflict)` : ''}
              </Button>

              {syncedHistoryCount > 0 && (
                <Button
                  variant="ghost"
                  size="sm"
                  leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                  onClick={() => void clearCompletedHistory()}
                >
                  Clear Synced History
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => void refreshHealth()}
              >
                {t.dashboard.recheckHealth}
              </Button>
            </div>

            {syncQueue.length > 0 && (
              <ul className="max-h-52 space-y-2 overflow-y-auto rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3">
                {syncQueue.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#E2E6DC] bg-white px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#132A1F]">
                        {item.payloadSummary}
                      </p>
                      <p className="text-[11px] text-[#64746A]">
                        {item.module} • {new Date(item.createdAt).toLocaleString()}
                      </p>
                    </div>
                    <StatusBadge
                      status={
                        item.status === 'synced'
                          ? 'synced'
                          : item.status === 'conflict' || item.status === 'failed'
                            ? 'overdue'
                            : 'pending_sync'
                      }
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      {/* Session Management */}
      <Card>
        <CardHeader
          title={t.settings.sessionsTitle}
          subtitle={t.settings.sessionsSubtitle}
          action={
            <Button
              variant="outline"
              size="sm"
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              onClick={() => void signOutAll()}
            >
              {t.settings.logoutAllDevices}
            </Button>
          }
        />

        {sessionsLoading ? (
          <p className="text-xs text-[#64746A]">{t.common.loading}</p>
        ) : (
          <div className="space-y-2">
            {sessions.map((item) => {
              const isCurrent = session?.id === item.id;
              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <KeyRound
                        className="h-3.5 w-3.5 text-[#2D6A4F]"
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-[#132A1F]">
                        {item.userAgent || 'AGFMS Client Session'}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-bold text-[#1B4332]">
                          {t.settings.currentSessionBadge}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          item.status === 'ACTIVE'
                            ? 'bg-[#E6F4EA] text-[#1B4332]'
                            : 'bg-[#F3F4F6] text-[#4B5563]'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#64746A]">
                      IP: {item.ipAddress || 'local'} • Last used:{' '}
                      {new Date(item.lastUsedAt).toLocaleString()} • Expires:{' '}
                      {new Date(item.expiresAt).toLocaleString()}
                    </p>
                  </div>

                  {item.status === 'ACTIVE' && !isCurrent && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => void handleRevokeSession(item.id)}
                    >
                      {t.settings.revokeSession}
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* Role-Protected Staff Directory & Admin User Creation */}
      {canReadUsers && (
        <Card>
          <CardHeader
            title={t.settings.staffDirectoryTitle}
            subtitle={t.settings.staffDirectorySubtitle}
          />

          <div className="space-y-6">
            {staffError && (
              <div
                role="alert"
                className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#991B1B]"
              >
                {staffError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {staffUsers.map((staff) => (
                <div
                  key={staff.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Shield
                        className="h-3.5 w-3.5 shrink-0 text-[#2D6A4F]"
                        aria-hidden="true"
                      />
                      <span className="truncate text-sm font-semibold text-[#132A1F]">
                        {staff.fullName}
                      </span>
                    </div>
                    <p className="truncate text-xs text-[#54625A]">
                      {staff.email} •{' '}
                      <strong className="text-[#1B4332]">
                        {t.roles[staff.role]}
                      </strong>
                    </p>
                  </div>

                  {canManageUsers && user?.id !== staff.id && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleToggleUserStatus(staff)}
                    >
                      {staff.isActive
                        ? t.settings.deactivateUser
                        : t.settings.activateUser}
                    </Button>
                  )}
                </div>
              ))}
            </div>

            {canManageUsers && (
              <form
                onSubmit={(e) => void handleCreateStaff(e)}
                className="space-y-4 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4"
              >
                <div className="flex items-center gap-2 text-sm font-semibold text-[#132A1F]">
                  <UserPlus className="h-4 w-4 text-[#2D6A4F]" aria-hidden="true" />
                  <span>{t.settings.addStaffTitle}</span>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <FormInput
                    id="new-staff-name"
                    label={t.settings.fullNameLabel}
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    required
                  />
                  <FormInput
                    id="new-staff-email"
                    type="email"
                    label={t.auth.emailLabel}
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    required
                  />
                  <FormInput
                    id="new-staff-phone"
                    label={t.settings.phoneLabel}
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                  />
                  <FormInput
                    id="new-staff-password"
                    type="password"
                    label={t.auth.passwordLabel}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                  <FormSelect
                    id="new-staff-role"
                    label={t.settings.roleLabel}
                    value={newRole}
                    onChange={(e) => setNewRole(e.target.value as UserRole)}
                  >
                    <option value="ADMIN">{t.roles.ADMIN}</option>
                    <option value="MANAGER">{t.roles.MANAGER}</option>
                    <option value="VETERINARIAN">{t.roles.VETERINARIAN}</option>
                    <option value="ATTENDANT">{t.roles.ATTENDANT}</option>
                  </FormSelect>
                </div>

                <Button type="submit" variant="primary" size="sm" loading={creatingStaff}>
                  {t.settings.createStaffButton}
                </Button>
              </form>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
