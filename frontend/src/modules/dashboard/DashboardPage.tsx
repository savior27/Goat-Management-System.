import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  Baby,
  Bell,
  CheckCircle2,
  Database,
  DollarSign,
  HardDrive,
  HeartPulse,
  Lock,
  MailOpen,
  RefreshCw,
  Server,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Stethoscope,
  Syringe,
  Tag,
  TrendingDown,
  TrendingUp,
  Users,
  Wheat,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import type { DashboardSummaryResponse } from '../../types/common';
import type { NotificationCenterResponse } from '../../types/notifications';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { SearchFilterBar } from '../../components/ui/SearchFilterBar';
import { StatCard } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';

type AlertTabKey =
  | 'upcomingDeliveries'
  | 'overdueVaccinations'
  | 'sickAnimals'
  | 'pregnancyComplications'
  | 'missingHealthRecords';

function formatEtb(value: number): string {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)} ETB`;
}

export function DashboardPage() {
  const { t } = useI18n();
  const { user, signOut } = useAuth();
  const {
    apiHealth,
    apiReachable,
    checkingHealth,
    indexedDbReady,
    swState,
    refreshHealth,
  } = useNetwork();

  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null);
  const [notifCenter, setNotifCenter] =
    useState<NotificationCenterResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [activeAlertTab, setActiveAlertTab] =
    useState<AlertTabKey>('upcomingDeliveries');
  const [alertSearch, setAlertSearch] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);

    try {
      const [data, notifData] = await Promise.all([
        apiRequest<DashboardSummaryResponse>('/dashboard/summary'),
        apiRequest<NotificationCenterResponse>(
          '/notifications?status=ACTIVE'
        ).catch(() => null),
      ]);
      setSummary(data);
      if (notifData) setNotifCenter(notifData);
      setCachedAt(null);
      await offlineDb.saveDashboardSnapshot(user.id, data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOut();
        return;
      }

      const cached = await offlineDb.getDashboardSnapshot(user.id);
      if (cached) {
        setSummary(cached.summary);
        setCachedAt(cached.cachedAt);
      } else {
        setSummary(null);
      }

      if (err instanceof ApiError) {
        setLoadError(err.message);
      } else {
        setLoadError(t.dashboard.dbUnavailableDesc);
      }
    } finally {
      setLoading(false);
    }
  }, [user, signOut, t.dashboard.dbUnavailableDesc]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    const onSynced = () => {
      void loadDashboard();
    };
    window.addEventListener('agfms:sync-completed', onSynced);
    return () => window.removeEventListener('agfms:sync-completed', onSynced);
  }, [loadDashboard]);

  // Automatically focus the first alert tab that has active alerts
  useEffect(() => {
    if (!summary) return;
    const { totals } = summary.alerts;
    if (totals[activeAlertTab] > 0) return;

    const order: AlertTabKey[] = [
      'sickAnimals',
      'overdueVaccinations',
      'upcomingDeliveries',
      'pregnancyComplications',
      'missingHealthRecords',
    ];
    const firstWithItems = order.find((k) => totals[k] > 0);
    if (firstWithItems) {
      setActiveAlertTab(firstWithItems);
    }
  }, [summary, activeAlertTab]);

  const query = alertSearch.trim().toLowerCase();

  const filteredUpcoming = useMemo(
    () =>
      (summary?.alerts.upcomingDeliveries ?? []).filter(
        (a) =>
          !query ||
          a.tagNumber.toLowerCase().includes(query) ||
          (a.goatName ?? '').toLowerCase().includes(query) ||
          a.confirmationMethod.toLowerCase().includes(query)
      ),
    [summary, query]
  );

  const filteredOverdueVax = useMemo(
    () =>
      (summary?.alerts.overdueVaccinations ?? []).filter(
        (a) =>
          !query ||
          a.tagNumber.toLowerCase().includes(query) ||
          (a.goatName ?? '').toLowerCase().includes(query) ||
          a.vaccineName.toLowerCase().includes(query) ||
          a.diseaseTarget.toLowerCase().includes(query)
      ),
    [summary, query]
  );

  const filteredSick = useMemo(
    () =>
      (summary?.alerts.sickAnimals ?? []).filter(
        (a) =>
          !query ||
          a.tagNumber.toLowerCase().includes(query) ||
          (a.goatName ?? '').toLowerCase().includes(query) ||
          a.symptomSummary.toLowerCase().includes(query) ||
          (a.diagnosis ?? '').toLowerCase().includes(query)
      ),
    [summary, query]
  );

  const filteredComplications = useMemo(
    () =>
      (summary?.alerts.pregnancyComplications ?? []).filter(
        (a) =>
          !query ||
          a.tagNumber.toLowerCase().includes(query) ||
          (a.goatName ?? '').toLowerCase().includes(query) ||
          a.summary.toLowerCase().includes(query)
      ),
    [summary, query]
  );

  const filteredMissingHealth = useMemo(
    () =>
      (summary?.alerts.missingHealthRecords ?? []).filter(
        (a) =>
          !query ||
          a.tagNumber.toLowerCase().includes(query) ||
          (a.goatName ?? '').toLowerCase().includes(query) ||
          (a.penName ?? '').toLowerCase().includes(query)
      ),
    [summary, query]
  );

  const dbBadge = () => {
    if (!apiReachable || !apiHealth) {
      return {
        label: t.dashboard.unreachable,
        tone: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
      };
    }
    if (apiHealth.database.status === 'connected') {
      return {
        label: t.dashboard.connected,
        tone: 'bg-[#E6F4EA] text-[#1B4332] border-[#B7DFC3]',
      };
    }
    if (apiHealth.database.status === 'unconfigured') {
      return {
        label: t.dashboard.unconfigured,
        tone: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
      };
    }
    return {
      label: t.dashboard.unreachable,
      tone: 'bg-[#FEE2E2] text-[#991B1B] border-[#FECACA]',
    };
  };

  const dbStatus = dbBadge();

  return (
    <div className="space-y-6">
      {/* Executive Livestock Command Header */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#132A1F] via-[#1B4332] to-[#2D6A4F] p-6 text-white shadow-sm sm:p-7">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-wider text-[#D8F3DC]">
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#FDE68A]"
                  aria-hidden="true"
                />
                {t.dashboard.heroEyebrow}
              </span>
              {user && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE68A]/30 bg-[#FDE68A]/15 px-3 py-1 text-[11px] font-semibold text-[#FDE68A]">
                  {user.fullName} • {t.roles[user.role]}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t.dashboard.heroTitle}
            </h1>
            <p className="text-sm leading-relaxed text-[#D8E7DD]">
              {t.dashboard.heroSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              variant="secondary"
              size="md"
              loading={loading}
              onClick={() => {
                void refreshHealth();
                void loadDashboard();
              }}
              leftIcon={
                <RefreshCw
                  className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`}
                />
              }
            >
              {t.dashboard.refreshData}
            </Button>
            <Link to="/settings">
              <Button
                variant="outline"
                size="md"
                className="border-white/25 bg-white/10 text-white hover:bg-white/20"
              >
                {t.modules.settings.title}
              </Button>
            </Link>
          </div>
        </div>

        {summary && (
          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-white/15 pt-4 text-xs text-[#C7D7CC]">
            <span>
              {t.dashboard.lastSyncedLabel}:{' '}
              <strong className="text-white">
                {new Date(summary.generatedAt).toLocaleString()}
              </strong>
            </span>
            <span>
              {t.dashboard.sections.alerts}:{' '}
              <strong className="text-[#FDE68A]">
                {summary.alerts.totals.totalAlerts}
              </strong>
            </span>
          </div>
        )}
      </section>

      {/* Cached Offline Snapshot Banner */}
      {cachedAt && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-3 text-xs text-[#92400E]"
        >
          <HardDrive className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{t.dashboard.offlineSnapshotBanner}</p>
            <p className="mt-0.5">
              {t.dashboard.lastSyncedLabel}:{' '}
              {new Date(cachedAt).toLocaleString()}
            </p>
          </div>
        </div>
      )}

      {/* Honest Database Unconfigured / Error State (Zero Fake Data) */}
      {!loading && !summary && loadError && (
        <Card>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FEF3C7] text-[#B45309]">
              <Database className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-bold text-[#132A1F]">
                {t.dashboard.dbUnavailableTitle}
              </h2>
              <p className="text-sm text-[#54625A]">
                {t.dashboard.dbUnavailableDesc}
              </p>
              <p className="rounded-lg border border-[#E2E6DC] bg-[#FAFBF9] px-3 py-2 font-mono text-xs text-[#991B1B]">
                {loadError}
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Loading Skeleton */}
      {loading && !summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div
              key={i}
              className="h-28 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white p-4"
            />
          ))}
        </div>
      )}

      {/* Real Database Dashboard Sections */}
      {summary && (
        <>
          {/* 1. Herd Statistics */}
          <section className="space-y-3" aria-labelledby="herd-stats-heading">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  id="herd-stats-heading"
                  className="text-lg font-bold tracking-tight text-[#132A1F]"
                >
                  {t.dashboard.sections.herd}
                </h2>
                <p className="text-xs text-[#54625A]">
                  {t.dashboard.sections.herdSubtitle}
                </p>
              </div>
              <p className="text-xs text-[#64746A]">
                {t.dashboard.herdMetrics.historicalArchived}:{' '}
                <span className="font-semibold text-[#132A1F]">
                  {summary.herd.soldCount} / {summary.herd.deceasedCount}
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <StatCard
                label={t.dashboard.herdMetrics.totalGoats}
                value={summary.herd.totalGoats}
                meta={t.dashboard.herdMetrics.totalGoatsMeta}
                icon={<Tag className="h-5 w-5" />}
                accent="forest"
              />
              <StatCard
                label={t.dashboard.herdMetrics.pregnantGoats}
                value={summary.herd.pregnantGoats}
                meta={t.dashboard.herdMetrics.pregnantGoatsMeta}
                icon={<Sparkles className="h-5 w-5" />}
                accent="ochre"
              />
              <StatCard
                label={t.dashboard.herdMetrics.nursingMothers}
                value={summary.herd.nursingMothers}
                meta={t.dashboard.herdMetrics.nursingMothersMeta}
                icon={<HeartPulse className="h-5 w-5" />}
                accent="sky"
              />
              <StatCard
                label={t.dashboard.herdMetrics.adultFemales}
                value={summary.herd.adultFemales}
                meta={t.dashboard.herdMetrics.adultFemalesMeta}
                icon={<Users className="h-5 w-5" />}
                accent="forest"
              />
              <StatCard
                label={t.dashboard.herdMetrics.adultMales}
                value={summary.herd.adultMales}
                meta={t.dashboard.herdMetrics.adultMalesMeta}
                icon={<Users className="h-5 w-5" />}
                accent="neutral"
              />
              <StatCard
                label={t.dashboard.herdMetrics.femaleKids}
                value={summary.herd.femaleKids}
                meta={t.dashboard.herdMetrics.femaleKidsMeta}
                icon={<Baby className="h-5 w-5" />}
                accent="forest"
              />
              <StatCard
                label={t.dashboard.herdMetrics.maleKids}
                value={summary.herd.maleKids}
                meta={t.dashboard.herdMetrics.maleKidsMeta}
                icon={<Baby className="h-5 w-5" />}
                accent="sky"
              />
            </div>
          </section>

          {/* 2. Health & 3. Reproduction Statistics */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader
                title={t.dashboard.sections.health}
                subtitle={t.dashboard.sections.healthSubtitle}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#54625A]">
                      {t.dashboard.healthMetrics.sickGoats}
                    </span>
                    <Stethoscope
                      className="h-4 w-4 text-[#DC2626]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#132A1F]">
                    {summary.health.sickGoats}
                  </p>
                  {summary.health.quarantinedGoats > 0 && (
                    <p className="mt-1 text-xs font-medium text-[#991B1B]">
                      {summary.health.quarantinedGoats}{' '}
                      {t.dashboard.healthMetrics.quarantinedTag}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#54625A]">
                      {t.dashboard.healthMetrics.goatsUnderTreatment}
                    </span>
                    <Activity
                      className="h-4 w-4 text-[#D97706]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#132A1F]">
                    {summary.health.goatsUnderTreatment}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#54625A]">
                      {t.dashboard.healthMetrics.vaccinationsDue}
                    </span>
                    <Syringe
                      className="h-4 w-4 text-[#2D6A4F]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#132A1F]">
                    {summary.health.vaccinationsDue}
                  </p>
                  {summary.health.vaccinationsOverdue > 0 && (
                    <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                      {summary.health.vaccinationsOverdue}{' '}
                      {t.dashboard.healthMetrics.overdueTag}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#54625A]">
                      {t.dashboard.healthMetrics.dewormingDue}
                    </span>
                    <ShieldAlert
                      className="h-4 w-4 text-[#0284C7]"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-[#132A1F]">
                    {summary.health.dewormingsDue}
                  </p>
                  {summary.health.dewormingsOverdue > 0 && (
                    <p className="mt-1 text-xs font-semibold text-[#B91C1C]">
                      {summary.health.dewormingsOverdue}{' '}
                      {t.dashboard.healthMetrics.overdueTag}
                    </p>
                  )}
                </div>
              </div>
            </Card>

            <Card>
              <CardHeader
                title={t.dashboard.sections.reproduction}
                subtitle={t.dashboard.sections.reproductionSubtitle}
              />
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <span className="text-xs font-semibold text-[#54625A]">
                    {t.dashboard.reproMetrics.expectedDeliveries}
                  </span>
                  <p className="mt-2 text-2xl font-bold text-[#132A1F]">
                    {summary.reproduction.expectedDeliveries}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <span className="text-xs font-semibold text-[#54625A]">
                    {t.dashboard.reproMetrics.successfulBirths}
                  </span>
                  <p className="mt-2 text-2xl font-bold text-[#1B4332]">
                    {summary.reproduction.successfulBirths}
                  </p>
                  <p className="mt-1 text-xs text-[#64746A]">
                    {summary.reproduction.totalLiveKidsBorn}{' '}
                    {t.dashboard.reproMetrics.liveKidsNote}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <span className="text-xs font-semibold text-[#54625A]">
                    {t.dashboard.reproMetrics.stillbirths}
                  </span>
                  <p className="mt-2 text-2xl font-bold text-[#9A3412]">
                    {summary.reproduction.stillbirths}
                  </p>
                </div>

                <div className="rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-4">
                  <span className="text-xs font-semibold text-[#54625A]">
                    {t.dashboard.reproMetrics.pregnancyLosses}
                  </span>
                  <p className="mt-2 text-2xl font-bold text-[#991B1B]">
                    {summary.reproduction.pregnancyLosses}
                  </p>
                </div>
              </div>
            </Card>
          </div>

          {/* 4. Financial Statistics (RBAC-Protected) */}
          {summary.permissions.canViewFinance && summary.finance ? (
            <Card>
              <CardHeader
                title={t.dashboard.sections.finance}
                subtitle={t.dashboard.sections.financeSubtitle}
              />
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <StatCard
                  label={t.dashboard.financeMetrics.totalIncome}
                  value={formatEtb(summary.finance.totalIncome)}
                  icon={<TrendingUp className="h-5 w-5" />}
                  accent="forest"
                />
                <StatCard
                  label={t.dashboard.financeMetrics.totalExpenses}
                  value={formatEtb(summary.finance.totalExpenses)}
                  icon={<TrendingDown className="h-5 w-5" />}
                  accent="ochre"
                />
                <StatCard
                  label={t.dashboard.financeMetrics.veterinaryExpenses}
                  value={formatEtb(summary.finance.veterinaryExpenses)}
                  icon={<Syringe className="h-5 w-5" />}
                  accent="sky"
                />
                <StatCard
                  label={t.dashboard.financeMetrics.feedingExpenses}
                  value={formatEtb(summary.finance.feedingExpenses)}
                  icon={<Wheat className="h-5 w-5" />}
                  accent="neutral"
                />
                <div
                  className={`rounded-2xl border p-4 ${
                    summary.finance.netStatus === 'PROFIT'
                      ? 'border-[#B7DFC3] bg-[#EEF7F0]'
                      : summary.finance.netStatus === 'LOSS'
                        ? 'border-[#FECACA] bg-[#FEF2F2]'
                        : 'border-[#E2E6DC] bg-[#FAFBF9]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#54625A]">
                        {summary.finance.netStatus === 'PROFIT'
                          ? t.dashboard.financeMetrics.netProfit
                          : summary.finance.netStatus === 'LOSS'
                            ? t.dashboard.financeMetrics.netLoss
                            : t.dashboard.financeMetrics.netBreakEven}
                      </p>
                      <p
                        className={`mt-2 text-xl font-bold tracking-tight ${
                          summary.finance.netStatus === 'PROFIT'
                            ? 'text-[#1B4332]'
                            : summary.finance.netStatus === 'LOSS'
                              ? 'text-[#991B1B]'
                              : 'text-[#132A1F]'
                        }`}
                      >
                        {formatEtb(summary.finance.netProfitOrLoss)}
                      </p>
                    </div>
                    <DollarSign
                      className="h-5 w-5 text-[#2D6A4F]"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>
            </Card>
          ) : (
            <Card>
              <div className="flex items-center gap-3 text-sm text-[#54625A]">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F4F6] text-[#374151]">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-[#132A1F]">
                    {t.dashboard.sections.financeRestrictedTitle}
                  </p>
                  <p className="text-xs">
                    {t.dashboard.sections.financeRestrictedDesc}
                  </p>
                </div>
              </div>
            </Card>
          )}

          {/* 5. Priority Alerts Center */}
          <Card>
            <CardHeader
              title={t.dashboard.sections.alerts}
              subtitle={t.dashboard.sections.alertsSubtitle}
            />

            <div className="space-y-4">
              {/* Alert Category Tabs */}
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    'upcomingDeliveries',
                    'overdueVaccinations',
                    'sickAnimals',
                    'pregnancyComplications',
                    'missingHealthRecords',
                  ] as AlertTabKey[]
                ).map((key) => {
                  const count = summary.alerts.totals[key];
                  const active = activeAlertTab === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveAlertTab(key)}
                      className={`inline-flex min-h-[38px] items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE2D7] bg-[#FAFBF9] text-[#17211B] hover:bg-white'
                      }`}
                    >
                      <span>{t.dashboard.alertTabs[key]}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          active
                            ? 'bg-white/20 text-white'
                            : count > 0
                              ? 'bg-[#FEF3C7] text-[#92400E]'
                              : 'bg-[#E5E7EB] text-[#4B5563]'
                        }`}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <SearchFilterBar
                searchValue={alertSearch}
                onSearchChange={setAlertSearch}
                searchPlaceholder={t.dashboard.alertSearchPlaceholder}
                resetLabel={t.dashboard.resetFilters}
                onReset={() => setAlertSearch('')}
              />

              {/* Upcoming Deliveries */}
              {activeAlertTab === 'upcomingDeliveries' &&
                (filteredUpcoming.length === 0 ? (
                  <EmptyState
                    icon={<Baby className="h-5 w-5" />}
                    title={t.dashboard.alertEmpty}
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {filteredUpcoming.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                              {item.tagNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#132A1F]">
                              {item.goatName || item.tagNumber}
                            </span>
                            <StatusBadge status="pregnant" />
                          </div>
                          <p className="text-xs text-[#54625A]">
                            {item.expectedDate} • {item.confirmationMethod}
                            {item.fetusCount
                              ? ` • ${item.fetusCount} kids est.`
                              : ''}
                          </p>
                        </div>
                        <span
                          className={`self-start rounded-full px-2.5 py-1 text-xs font-semibold sm:self-center ${
                            item.daysUntil < 0
                              ? 'bg-[#FEE2E2] text-[#991B1B]'
                              : item.daysUntil <= 7
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#E6F4EA] text-[#1B4332]'
                          }`}
                        >
                          {item.daysUntil < 0
                            ? `${Math.abs(item.daysUntil)} ${t.dashboard.daysOverdueSuffix}`
                            : item.daysUntil === 0
                              ? t.dashboard.dueTodayLabel
                              : `${t.dashboard.daysUntilPrefix} ${item.daysUntil} ${t.dashboard.daysLabel}`}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}

              {/* Overdue Vaccinations */}
              {activeAlertTab === 'overdueVaccinations' &&
                (filteredOverdueVax.length === 0 ? (
                  <EmptyState
                    icon={<Syringe className="h-5 w-5" />}
                    title={t.dashboard.alertEmpty}
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {filteredOverdueVax.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                              {item.tagNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#132A1F]">
                              {item.goatName || item.tagNumber}
                            </span>
                            <StatusBadge status="overdue" />
                          </div>
                          <p className="text-xs text-[#54625A]">
                            {item.vaccineName} ({item.diseaseTarget}) • Due:{' '}
                            {item.nextDueDate}
                          </p>
                        </div>
                        <span className="self-start rounded-full bg-[#FEE2E2] px-2.5 py-1 text-xs font-semibold text-[#991B1B] sm:self-center">
                          {item.daysOverdue} {t.dashboard.daysOverdueSuffix}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}

              {/* Sick Animals */}
              {activeAlertTab === 'sickAnimals' &&
                (filteredSick.length === 0 ? (
                  <EmptyState
                    icon={<Stethoscope className="h-5 w-5" />}
                    title={t.dashboard.alertEmpty}
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {filteredSick.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#FED7AA] bg-[#FFF7ED]/70 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                              {item.tagNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#132A1F]">
                              {item.goatName || item.tagNumber}
                            </span>
                            <StatusBadge
                              status={
                                item.quarantineRequired
                                  ? 'quarantine'
                                  : 'treatment'
                              }
                            />
                          </div>
                          <p className="text-xs text-[#54625A]">
                            {item.diagnosis || item.symptomSummary}
                          </p>
                        </div>
                        <span className="self-start rounded-full border border-[#FED7AA] bg-white px-2.5 py-1 text-xs font-semibold text-[#9A3412] sm:self-center">
                          {item.severity} • {item.recordedAt}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}

              {/* Pregnancy Complications */}
              {activeAlertTab === 'pregnancyComplications' &&
                (filteredComplications.length === 0 ? (
                  <EmptyState
                    icon={<AlertTriangle className="h-5 w-5" />}
                    title={t.dashboard.alertEmpty}
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {filteredComplications.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-col gap-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                              {item.tagNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#132A1F]">
                              {item.goatName || item.tagNumber}
                            </span>
                          </div>
                          <p className="text-xs text-[#54625A]">
                            {item.summary}
                          </p>
                        </div>
                        <span className="self-start rounded-full border border-[#E2E6DC] bg-white px-2.5 py-1 text-xs font-medium text-[#54625A] sm:self-center">
                          {item.eventDate}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}

              {/* Missing Health Records */}
              {activeAlertTab === 'missingHealthRecords' &&
                (filteredMissingHealth.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="h-5 w-5" />}
                    title={t.dashboard.alertEmpty}
                  />
                ) : (
                  <ul className="space-y-2.5">
                    {filteredMissingHealth.map((item) => (
                      <li
                        key={item.goatId}
                        className="flex flex-col gap-2 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F]">
                              {item.tagNumber}
                            </span>
                            <span className="text-sm font-semibold text-[#132A1F]">
                              {item.goatName || item.tagNumber}
                            </span>
                          </div>
                          <p className="text-xs text-[#54625A]">
                            {item.penName || 'Unassigned Pen'}
                            {item.acquisitionDate
                              ? ` • Intake: ${item.acquisitionDate}`
                              : ''}
                          </p>
                        </div>
                        <span className="self-start rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#92400E] sm:self-center">
                          {item.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                ))}
            </div>
          </Card>

          {/* 6. Smart Notifications Feed (Respecting User Preferences) */}
          {notifCenter && notifCenter.preferences.showOnDashboard && (
            <Card>
              <CardHeader
                title={t.notifications.pageTitle}
                subtitle={`${notifCenter.summary.totalActive} active • ${notifCenter.summary.unreadActive} unread • Sorted by priority`}
                action={
                  <Link
                    to="/notifications"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#CFD7CA] bg-white px-3 py-1.5 text-xs font-semibold text-[#1B4332] hover:bg-[#EEF7F0]"
                  >
                    <Bell className="h-3.5 w-3.5 text-[#2D6A4F]" />
                    <span>Open Notifications &amp; Preferences</span>
                  </Link>
                }
              />
              {notifCenter.notifications.length === 0 ? (
                <EmptyState
                  icon={<CheckCircle2 className="h-5 w-5 text-[#2D6A4F]" />}
                  title="No active smart alerts matching your notification preferences."
                />
              ) : (
                <ul className="space-y-2.5">
                  {notifCenter.notifications.slice(0, 6).map((item) => (
                    <li
                      key={item.id}
                      className={`flex flex-col justify-between gap-2.5 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                        item.isRead
                          ? 'border-[#E2E6DC] bg-[#FAFBF9]'
                          : 'border-[#1B4332]/30 bg-white'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.isRead && (
                            <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                          )}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              item.priority === 'URGENT'
                                ? 'bg-[#FEE2E2] text-[#991B1B]'
                                : item.priority === 'HIGH'
                                  ? 'bg-[#FEF3C7] text-[#92400E]'
                                  : 'bg-[#EEF7F0] text-[#1B4332]'
                            }`}
                          >
                            {item.priority}
                          </span>
                          <span className="text-[11px] font-semibold text-[#54625A]">
                            {t.notifications.types[item.alertType]}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-[#132A1F]">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#54625A]">
                          {item.message}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {!item.isRead && (
                          <button
                            type="button"
                            onClick={() => {
                              void apiRequest(`/notifications/${item.id}/read`, {
                                method: 'POST',
                              }).then(() => loadDashboard());
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#3E4C43] hover:bg-[#F6F7F4]"
                          >
                            <MailOpen className="h-3 w-3" />
                            Read
                          </button>
                        )}
                        {notifCenter.permissions.canResolve && (
                          <button
                            type="button"
                            onClick={() => {
                              void apiRequest(
                                `/notifications/${item.id}/resolve`,
                                { method: 'POST', body: {} }
                              ).then(() => loadDashboard());
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#B7DFC3] bg-[#EEF7F0] px-2.5 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#DCF0E2]"
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Resolve
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
        </>
      )}

      {/* Compact System Diagnostics Strip */}
      <Card>
        <CardHeader
          title={t.dashboard.systemStatusTitle}
          subtitle={apiHealth?.database.message}
          action={
            <Button
              variant="outline"
              size="sm"
              loading={checkingHealth}
              onClick={() => void refreshHealth()}
              leftIcon={
                <RefreshCw
                  className={`h-3.5 w-3.5 ${checkingHealth ? 'animate-spin' : ''}`}
                />
              }
            >
              {t.dashboard.recheckHealth}
            </Button>
          }
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center justify-between rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Server className="h-4 w-4 shrink-0 text-[#2D6A4F]" aria-hidden="true" />
              <span className="truncate text-xs font-semibold text-[#17211B]">
                {t.dashboard.apiServer}
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                apiReachable
                  ? 'border-[#B7DFC3] bg-[#E6F4EA] text-[#1B4332]'
                  : 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]'
              }`}
            >
              {apiReachable ? t.dashboard.reachable : t.dashboard.unreachable}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Database className="h-4 w-4 shrink-0 text-[#2D6A4F]" aria-hidden="true" />
              <span className="truncate text-xs font-semibold text-[#17211B]">
                {t.dashboard.postgresDb}
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${dbStatus.tone}`}
            >
              {dbStatus.label}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <HardDrive className="h-4 w-4 shrink-0 text-[#2D6A4F]" aria-hidden="true" />
              <span className="truncate text-xs font-semibold text-[#17211B]">
                {t.dashboard.indexedDb}
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                indexedDbReady
                  ? 'border-[#B7DFC3] bg-[#E6F4EA] text-[#1B4332]'
                  : 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
              }`}
            >
              {indexedDbReady ? t.dashboard.ready : t.common.loading}
            </span>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <Smartphone className="h-4 w-4 shrink-0 text-[#2D6A4F]" aria-hidden="true" />
              <span className="truncate text-xs font-semibold text-[#17211B]">
                {t.dashboard.pwaEngine}
              </span>
            </div>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                swState === 'registered'
                  ? 'border-[#B7DFC3] bg-[#E6F4EA] text-[#1B4332]'
                  : 'border-[#E5E7EB] bg-[#F3F4F6] text-[#374151]'
              }`}
            >
              {swState === 'registered' ? t.dashboard.ready : swState}
            </span>
          </div>
        </div>
      </Card>
    </div>
  );
}
