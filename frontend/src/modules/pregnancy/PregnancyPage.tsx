import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  BellRing,
  Calendar as CalendarIcon,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  HeartPulse,
  Plus,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  BreedingRecordItem,
  GoatParentRef,
  ParentOptionsResponse,
  PregnancyExaminationItem,
  PregnancyMonitoringOverview,
  PregnancyStatusValue,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { GoatAvatar } from '../goats/GoatAvatar';
import { PregnancyCalendar } from './PregnancyCalendar';
import { PregnancyExamModal } from './PregnancyExamModal';

type PregnancyTabKey =
  | 'pregnant'
  | 'calendar'
  | 'alerts'
  | 'examinations'
  | 'history';

function getExamStatusClasses(status: string): string {
  switch (status) {
    case 'CONFIRMED':
      return 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332]';
    case 'SUSPECTED':
      return 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]';
    case 'MISCARRIED':
      return 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]';
    case 'NOT_PREGNANT':
      return 'border-[#D4DBD0] bg-[#F6F7F4] text-[#3E4C43]';
    default:
      return 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]';
  }
}

export function PregnancyPage() {
  const { t } = useI18n();
  const { hasPermission, user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const canWrite = hasPermission('breeding:write');
  const canAdjustDueDate =
    user?.role === 'ADMIN' ||
    user?.role === 'MANAGER' ||
    user?.role === 'VETERINARIAN';

  const [activeTab, setActiveTab] = useState<PregnancyTabKey>('pregnant');
  const [overview, setOverview] = useState<PregnancyMonitoringOverview | null>(
    null
  );
  const [does, setDoes] = useState<GoatParentRef[]>([]);
  const [breedings, setBreedings] = useState<BreedingRecordItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [historyGoatFilter, setHistoryGoatFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [editingExam, setEditingExam] =
    useState<PregnancyExaminationItem | null>(null);
  const [defaultGoatId, setDefaultGoatId] = useState<string | undefined>();
  const [defaultBreedingId, setDefaultBreedingId] = useState<
    string | undefined
  >();
  const [defaultStatus, setDefaultStatus] = useState<
    PregnancyStatusValue | undefined
  >();

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [overviewRes, parentsRes, breedingsRes] = await Promise.all([
        apiRequest<PregnancyMonitoringOverview>('/pregnancy'),
        apiRequest<ParentOptionsResponse>('/goats/parent-options'),
        apiRequest<{ records: BreedingRecordItem[] }>('/breeding'),
      ]);
      setOverview(overviewRes);
      setDoes(parentsRes.does);
      setBreedings(breedingsRes.records);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load pregnancy monitoring data.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Support deep link from BreedingPage (/pregnancy?breedingId=...&doeId=...)
  useEffect(() => {
    const qBreedingId = searchParams.get('breedingId');
    const qDoeId = searchParams.get('doeId');
    if (canWrite && (qBreedingId || qDoeId) && !loading) {
      setModalMode('create');
      setEditingExam(null);
      setDefaultBreedingId(qBreedingId ?? undefined);
      setDefaultGoatId(qDoeId ?? undefined);
      setDefaultStatus('CONFIRMED');
      setModalOpen(true);
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams, canWrite, loading]);

  const openCreateModal = (opts?: {
    goatId?: string;
    breedingId?: string;
    status?: PregnancyStatusValue;
  }) => {
    setModalMode('create');
    setEditingExam(null);
    setDefaultGoatId(opts?.goatId);
    setDefaultBreedingId(opts?.breedingId);
    setDefaultStatus(opts?.status ?? 'CONFIRMED');
    setModalOpen(true);
  };

  const openEditModal = (exam: PregnancyExaminationItem) => {
    setModalMode('edit');
    setEditingExam(exam);
    setDefaultGoatId(undefined);
    setDefaultBreedingId(undefined);
    setDefaultStatus(undefined);
    setModalOpen(true);
  };

  const openEditFromCard = (pregnancyRecordId: string) => {
    const found = overview?.examinations.find(
      (ex) => ex.id === pregnancyRecordId
    );
    if (found) openEditModal(found);
  };

  const alerts = overview?.alerts;
  const totalAlertCount =
    (alerts?.pregnancyExamsDue.length ?? 0) +
    (alerts?.upcomingDeliveries.length ?? 0) +
    (alerts?.overdueDeliveries.length ?? 0) +
    (alerts?.pregnancyComplications.length ?? 0);

  const filteredHistory = (overview?.reproductiveHistory ?? []).filter(
    (ev) => historyGoatFilter === 'ALL' || ev.goatId === historyGoatFilter
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.pregnancy.pageTitle}
        subtitle={t.pregnancy.pageSubtitle}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-3 py-2 text-xs font-semibold text-[#1B4332]">
              {overview
                ? `${t.pregnancy.gestationBadge.replace('150', String(overview.gestationDays))}`
                : t.pregnancy.gestationBadge}
            </span>
            {canWrite && (
              <>
                <Button
                  variant="outline"
                  size="md"
                  leftIcon={<AlertTriangle className="h-4 w-4 text-[#DC2626]" />}
                  onClick={() => openCreateModal({ status: 'MISCARRIED' })}
                >
                  {t.pregnancy.recordLossButton}
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  leftIcon={<Plus className="h-4 w-4" />}
                  onClick={() => openCreateModal({ status: 'CONFIRMED' })}
                >
                  {t.pregnancy.recordExamButton}
                </Button>
              </>
            )}
          </div>
        }
      />

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Alert Summary Strip */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-left transition-colors hover:border-[#D97706]"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#92400E]">
              {t.pregnancy.alerts.examsTitle}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#78350F]">
              {overview.alerts.pregnancyExamsDue.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 text-left transition-colors hover:border-[#2D6A4F]"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#2D6A4F]">
              {t.pregnancy.alerts.upcomingTitle}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.alerts.upcomingDeliveries.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              overview.alerts.overdueDeliveries.length > 0
                ? 'border-[#FECACA] bg-[#FEF2F2] hover:border-[#DC2626]'
                : 'border-[#DCE2D7] bg-white hover:border-[#2D6A4F]'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#991B1B]">
              {t.pregnancy.alerts.overdueTitle}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#991B1B]">
              {overview.alerts.overdueDeliveries.length}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('alerts')}
            className={`rounded-2xl border p-4 text-left transition-colors ${
              overview.alerts.pregnancyComplications.length > 0
                ? 'border-[#FDA4AF] bg-[#FFF1F2] hover:border-[#E11D48]'
                : 'border-[#DCE2D7] bg-white hover:border-[#2D6A4F]'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9F1239]">
              {t.pregnancy.alerts.complicationsTitle}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#9F1239]">
              {overview.alerts.pregnancyComplications.length}
            </p>
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE2D7] pb-2">
        {(
          [
            {
              key: 'pregnant',
              label: t.pregnancy.tabs.pregnant,
              icon: Sparkles,
              badge: overview?.pregnantGoats.length ?? 0,
            },
            {
              key: 'calendar',
              label: t.pregnancy.tabs.calendar,
              icon: CalendarIcon,
              badge: overview?.calendarEvents.length ?? 0,
            },
            {
              key: 'alerts',
              label: t.pregnancy.tabs.alerts,
              icon: BellRing,
              badge: totalAlertCount,
            },
            {
              key: 'examinations',
              label: t.pregnancy.tabs.examinations,
              icon: Stethoscope,
              badge: overview?.examinations.length ?? 0,
            },
            {
              key: 'history',
              label: t.pregnancy.tabs.history,
              icon: ClipboardList,
              badge: overview?.reproductiveHistory.length ?? 0,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1B4332] text-white shadow-xs'
                  : 'border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                  active
                    ? 'bg-white/20 text-white'
                    : 'bg-[#EEF7F0] text-[#1B4332]'
                }`}
              >
                {tab.badge}
              </span>
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {/* Tab 1: Pregnant Goats (Photo, ID, Mating Date, Estimated Delivery Date) */}
      {!loading && overview && activeTab === 'pregnant' && (
        <Card>
          <CardHeader title={t.pregnancy.tabs.pregnant} />
          {overview.pregnantGoats.length === 0 ? (
            <EmptyState
              icon={<Sparkles className="h-6 w-6" />}
              title={t.pregnancy.alerts.upcomingEmpty}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {overview.pregnantGoats.map((pg) => (
                <div
                  key={pg.pregnancyRecordId}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border p-4 ${
                    pg.isOverdue
                      ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                      : pg.complicationsObserved
                        ? 'border-[#FDE68A] bg-[#FFFBEB]/60'
                        : 'border-[#DCE2D7] bg-white'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start gap-3">
                      <Link to={`/goats/${pg.goatId}`}>
                        <GoatAvatar
                          photoUrl={pg.primaryPhotoUrl}
                          name={pg.name}
                          tagNumber={pg.tagNumber}
                          size="md"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            to={`/goats/${pg.goatId}`}
                            className="rounded-md border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-mono text-xs font-bold text-[#132A1F] hover:underline"
                          >
                            {pg.tagNumber}
                          </Link>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getExamStatusClasses(pg.status)}`}
                          >
                            {pg.status}
                          </span>
                          {pg.isVetAdjusted && (
                            <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                              {t.pregnancy.card.vetAdjustedBadge}
                            </span>
                          )}
                          {pg.complicationsObserved && (
                            <span className="rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2 py-0.5 text-[10px] font-semibold text-[#991B1B]">
                              {t.pregnancy.card.complicationBadge}
                            </span>
                          )}
                        </div>
                        <Link
                          to={`/goats/${pg.goatId}`}
                          className="mt-1 block truncate text-sm font-bold text-[#132A1F] hover:underline"
                        >
                          {pg.name || pg.tagNumber}
                        </Link>
                        <p className="text-[11px] text-[#54625A]">
                          {pg.breed}
                          {pg.sireTagNumber ? ` • Sire: ${pg.sireTagNumber}` : ''}
                        </p>
                      </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-2 rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3 text-xs">
                      <div>
                        <dt className="text-[10px] font-semibold uppercase text-[#64746A]">
                          {t.pregnancy.card.matingDate}
                        </dt>
                        <dd className="mt-0.5 font-semibold text-[#132A1F]">
                          {pg.matingDate ?? 'Unrecorded'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase text-[#64746A]">
                          {t.pregnancy.card.estimatedDue}
                        </dt>
                        <dd className="mt-0.5 font-bold text-[#1B4332]">
                          {pg.estimatedDeliveryDate ?? '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase text-[#64746A]">
                          {t.pregnancy.card.daysPregnant}
                        </dt>
                        <dd className="mt-0.5 font-medium text-[#3E4C43]">
                          {pg.daysPregnant !== null ? `${pg.daysPregnant}d` : '—'}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[10px] font-semibold uppercase text-[#64746A]">
                          {pg.isOverdue
                            ? t.pregnancy.card.overdueBy
                            : t.pregnancy.card.daysRemaining}
                        </dt>
                        <dd
                          className={`mt-0.5 font-bold ${
                            pg.isOverdue ? 'text-[#DC2626]' : 'text-[#2D6A4F]'
                          }`}
                        >
                          {pg.daysRemaining !== null
                            ? pg.isOverdue
                              ? `${Math.abs(pg.daysRemaining)}d overdue`
                              : `${pg.daysRemaining}d left`
                            : '—'}
                        </dd>
                      </div>
                    </dl>

                    {pg.dueDateAdjustedReason && (
                      <p className="rounded-lg border border-[#DDD6FE] bg-[#F5F3FF] px-2.5 py-1.5 text-[11px] text-[#5B21B6]">
                        Vet note: {pg.dueDateAdjustedReason}
                      </p>
                    )}

                    {pg.complicationNotes && (
                      <p className="rounded-lg border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-1.5 text-[11px] text-[#991B1B]">
                        {pg.complicationNotes}
                      </p>
                    )}
                  </div>

                  {canWrite && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[#ECEFE8] pt-3">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditFromCard(pg.pregnancyRecordId)}
                      >
                        {canAdjustDueDate
                          ? t.pregnancy.card.adjustDueButton
                          : t.pregnancy.card.updateExamButton}
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Interactive Pregnancy Calendar */}
      {!loading && overview && activeTab === 'calendar' && (
        <Card>
          <CardHeader title={t.pregnancy.tabs.calendar} />
          <PregnancyCalendar
            events={overview.calendarEvents}
            asOfDate={overview.asOfDate}
          />
        </Card>
      )}

      {/* Tab 3: All 4 Alert Categories */}
      {!loading && overview && activeTab === 'alerts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Pregnancy Examinations Due */}
          <Card>
            <CardHeader title={t.pregnancy.alerts.examsTitle} />
            {overview.alerts.pregnancyExamsDue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title={t.pregnancy.alerts.examsEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.pregnancyExamsDue.map((ex) => (
                  <div
                    key={ex.breedingRecordId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <GoatAvatar
                        photoUrl={ex.primaryPhotoUrl}
                        name={ex.goatName}
                        tagNumber={ex.tagNumber}
                        size="sm"
                      />
                      <div>
                        <Link
                          to={`/goats/${ex.goatId}`}
                          className="font-mono font-bold text-[#78350F] hover:underline"
                        >
                          {ex.tagNumber}
                        </Link>
                        {ex.goatName ? (
                          <span className="ml-1.5 font-medium text-[#92400E]">
                            ({ex.goatName})
                          </span>
                        ) : null}
                        <p className="text-[11px] text-[#92400E]">
                          Mated {ex.breedingDate} • Check Due:{' '}
                          <strong>{ex.expectedCheckDate}</strong>
                          {ex.isOverdue
                            ? ` (${Math.abs(ex.daysUntilDue)}d overdue)`
                            : ` (in ${ex.daysUntilDue}d)`}
                        </p>
                      </div>
                    </div>
                    {canWrite && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          openCreateModal({
                            goatId: ex.goatId,
                            breedingId: ex.breedingRecordId,
                            status: 'CONFIRMED',
                          })
                        }
                      >
                        {t.breeding.confirmPregnancyButton}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Upcoming Deliveries */}
          <Card>
            <CardHeader title={t.pregnancy.alerts.upcomingTitle} />
            {overview.alerts.upcomingDeliveries.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="h-5 w-5" />}
                title={t.pregnancy.alerts.upcomingEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.upcomingDeliveries.map((del) => (
                  <div
                    key={del.pregnancyRecordId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <GoatAvatar
                        photoUrl={del.primaryPhotoUrl}
                        name={del.goatName}
                        tagNumber={del.tagNumber}
                        size="sm"
                      />
                      <div>
                        <Link
                          to={`/goats/${del.goatId}`}
                          className="font-mono font-bold text-[#132A1F] hover:underline"
                        >
                          {del.tagNumber}
                        </Link>
                        {del.goatName ? (
                          <span className="ml-1.5 font-medium text-[#2D6A4F]">
                            ({del.goatName})
                          </span>
                        ) : null}
                        <p className="text-[11px] text-[#2D6A4F]">
                          Due: <strong>{del.estimatedDeliveryDate}</strong> •{' '}
                          {del.daysRemaining === 0
                            ? 'Due Today'
                            : `In ${del.daysRemaining}d`}
                          {del.fetusCount ? ` • ${del.fetusCount} kid(s) est.` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Overdue Deliveries */}
          <Card>
            <CardHeader title={t.pregnancy.alerts.overdueTitle} />
            {overview.alerts.overdueDeliveries.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title={t.pregnancy.alerts.overdueEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.overdueDeliveries.map((od) => (
                  <div
                    key={od.pregnancyRecordId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <GoatAvatar
                        photoUrl={od.primaryPhotoUrl}
                        name={od.goatName}
                        tagNumber={od.tagNumber}
                        size="sm"
                      />
                      <div>
                        <Link
                          to={`/goats/${od.goatId}`}
                          className="font-mono font-bold text-[#991B1B] hover:underline"
                        >
                          {od.tagNumber}
                        </Link>
                        <p className="text-[11px] text-[#7F1D1D]">
                          Expected: <strong>{od.estimatedDeliveryDate}</strong>{' '}
                          • <strong>{od.daysOverdue}d overdue</strong>
                        </p>
                      </div>
                    </div>
                    {canWrite && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditFromCard(od.pregnancyRecordId)}
                      >
                        {t.pregnancy.card.updateExamButton}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Pregnancy Complications & Losses */}
          <Card>
            <CardHeader title={t.pregnancy.alerts.complicationsTitle} />
            {overview.alerts.pregnancyComplications.length === 0 ? (
              <EmptyState
                icon={<HeartPulse className="h-5 w-5" />}
                title={t.pregnancy.alerts.complicationsEmpty}
              />
            ) : (
              <div className="space-y-3">
                {overview.alerts.pregnancyComplications.map((comp) => (
                  <div
                    key={comp.id}
                    className="rounded-xl border border-[#FDA4AF] bg-[#FFF1F2] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        to={`/goats/${comp.goatId}`}
                        className="font-mono font-bold text-[#9F1239] hover:underline"
                      >
                        {comp.tagNumber}
                        {comp.goatName ? ` — ${comp.goatName}` : ''}
                      </Link>
                      <span className="text-[11px] font-medium text-[#9F1239]">
                        {comp.eventDate}
                      </span>
                    </div>
                    <p className="mt-1 text-[#881337]">{comp.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 4: Examinations & Veterinary Records */}
      {!loading && overview && activeTab === 'examinations' && (
        <Card>
          <CardHeader title={t.pregnancy.tabs.examinations} />
          {overview.examinations.length === 0 ? (
            <EmptyState
              icon={<Stethoscope className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Doe</th>
                    <th className="px-4 py-3">Method / Vet</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Est. Delivery</th>
                    <th className="px-4 py-3">Notes / Complications</th>
                    {canWrite && <th className="px-4 py-3">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.examinations.map((ex) => (
                    <tr key={ex.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3 font-medium">{ex.checkDate}</td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${ex.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {ex.tagNumber}
                        </Link>
                        {ex.goatName ? (
                          <span className="ml-1 text-[#54625A]">
                            ({ex.goatName})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span>{ex.confirmationMethod}</span>
                        {ex.isVetExam && (
                          <span className="ml-1.5 inline-flex rounded border border-[#C4B5FD] bg-[#F5F3FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                            {t.pregnancy.card.vetExamBadge}
                          </span>
                        )}
                        {ex.examinerName && (
                          <p className="text-[11px] text-[#64746A]">
                            {ex.examinerName}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${getExamStatusClasses(ex.status)}`}
                        >
                          {ex.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-medium">
                          {ex.expectedKiddingDate ?? '—'}
                        </span>
                        {ex.isVetAdjusted && (
                          <p className="text-[10px] font-semibold text-[#5B21B6]">
                            {t.pregnancy.card.vetAdjustedBadge}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 max-w-xs">
                        {ex.complicationsObserved && (
                          <p className="font-semibold text-[#991B1B]">
                            {ex.complicationNotes || 'Complication observed'}
                          </p>
                        )}
                        {ex.dueDateAdjustedReason && (
                          <p className="text-[11px] text-[#5B21B6]">
                            {ex.dueDateAdjustedReason}
                          </p>
                        )}
                        {ex.notes && (
                          <p className="text-[11px] text-[#54625A]">
                            {ex.notes}
                          </p>
                        )}
                      </td>
                      {canWrite && (
                        <td className="px-4 py-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openEditModal(ex)}
                          >
                            {t.goats.editGoat}
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 5: Complete Reproductive History */}
      {!loading && overview && activeTab === 'history' && (
        <Card>
          <CardHeader
            title={t.pregnancy.tabs.history}
            action={
              <select
                value={historyGoatFilter}
                onChange={(e) => setHistoryGoatFilter(e.target.value)}
                aria-label="Filter reproductive history by goat"
                className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
              >
                <option value="ALL">
                  {t.pregnancy.history.filterAllGoats}
                </option>
                {does.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.tagNumber}
                    {d.name ? ` — ${d.name}` : ''}
                  </option>
                ))}
              </select>
            }
          />
          {filteredHistory.length === 0 ? (
            <EmptyState
              icon={<ClipboardList className="h-6 w-6" />}
              title={t.pregnancy.history.empty}
            />
          ) : (
            <div className="space-y-3">
              {filteredHistory.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E2E6DC] bg-[#FAFBF9] p-3.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-[#54625A]">
                        {ev.eventDate}
                      </span>
                      <Link
                        to={`/goats/${ev.goatId}`}
                        className="rounded border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono font-bold text-[#1B4332] hover:underline"
                      >
                        {ev.tagNumber}
                      </Link>
                      {ev.goatName && (
                        <span className="font-semibold text-[#132A1F]">
                          {ev.goatName}
                        </span>
                      )}
                      {ev.isVetExam && (
                        <span className="rounded-full border border-[#C4B5FD] bg-[#F5F3FF] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                          {t.pregnancy.card.vetExamBadge}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-[#132A1F]">{ev.summary}</p>
                    {ev.detail && (
                      <p className="text-[#54625A]">{ev.detail}</p>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${getExamStatusClasses(ev.statusBadge)}`}
                  >
                    {ev.statusBadge}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Pregnancy / Vet Exam Modal */}
      <PregnancyExamModal
        open={modalOpen}
        mode={modalMode}
        gestationDays={overview?.gestationDays ?? 150}
        does={does}
        breedings={breedings}
        initialExam={editingExam}
        defaultGoatId={defaultGoatId}
        defaultBreedingId={defaultBreedingId}
        defaultStatus={defaultStatus}
        canAdjustDueDate={canAdjustDueDate}
        onClose={() => setModalOpen(false)}
        onSaved={() => {
          setModalOpen(false);
          void loadData();
        }}
      />
    </div>
  );
}
