import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  BellRing,
  CheckCircle2,
  ClipboardCheck,
  Pill,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Syringe,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import {
  isOfflineNetworkError,
  mergeGoatsWithLocalOverlays,
  mergeVeterinaryOverviewWithQueue,
} from '../../lib/offlineSyncEngine';
import type {
  GoatListResponse,
  GoatSummary,
  HealthExamItem,
  VeterinaryOverviewResponse,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { GoatAvatar } from '../goats/GoatAvatar';
import {
  HealthExamModal,
  PreventiveModal,
  TreatmentModal,
  VetProtocolModal,
} from './VetRecordModals';

export type HealthTabKey =
  | 'examinations'
  | 'treatments'
  | 'vaccination'
  | 'deworming'
  | 'protocols'
  | 'alerts'
  | 'reports';

function getSeverityBadge(severity: string): string {
  switch (severity) {
    case 'CRITICAL':
      return 'border-[#FECACA] bg-[#FEE2E2] text-[#991B1B]';
    case 'HIGH':
      return 'border-[#FED7AA] bg-[#FFEDD5] text-[#9A3412]';
    case 'MODERATE':
      return 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]';
    default:
      return 'border-[#C5E3CB] bg-[#EEF7F0] text-[#1B4332]';
  }
}

export function HealthPage({
  defaultTab = 'examinations',
}: {
  defaultTab?: HealthTabKey;
}) {
  const { t } = useI18n();
  const { hasPermission, user } = useAuth();
  const { isOnline, queueMutation } = useNetwork();

  const canWriteHealth = hasPermission('health:write');
  const canPrescribe = hasPermission('health:prescribe');
  const canSchedule = hasPermission('health:schedule');

  const [activeTab, setActiveTab] = useState<HealthTabKey>(defaultTab);
  const [selectedGoatId, setSelectedGoatId] = useState<string>('ALL');
  const [overview, setOverview] = useState<VeterinaryOverviewResponse | null>(
    null
  );
  const [goats, setGoats] = useState<GoatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);

  const [protocolModalOpen, setProtocolModalOpen] = useState(false);
  const [examModalOpen, setExamModalOpen] = useState(false);
  const [followUpParentExam, setFollowUpParentExam] =
    useState<HealthExamItem | null>(null);
  const [treatmentModalOpen, setTreatmentModalOpen] = useState(false);
  const [preventiveModalKind, setPreventiveModalKind] = useState<
    'vaccination' | 'deworming' | null
  >(null);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setOfflineNotice(null);
    try {
      const [vetRes, goatsRes, overlays, queue] = await Promise.all([
        apiRequest<VeterinaryOverviewResponse>('/veterinary'),
        apiRequest<GoatListResponse>('/goats?pageSize=200&includeArchived=true'),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
      ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(goatsRes.items, overlays);
      await Promise.all([
        offlineDb.saveVeterinarySnapshot(vetRes),
        offlineDb.saveGoatDirectory(goatsRes.items),
      ]);
      setGoats(mergedGoats);
      setOverview(mergeVeterinaryOverviewWithQueue(vetRes, queue, mergedGoats));
    } catch (err) {
      const [cachedVet, cachedDir, overlays, queue] = await Promise.all([
        offlineDb.getVeterinarySnapshot(),
        offlineDb.getGoatDirectory(),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
      ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(cachedDir, overlays);
      setGoats(mergedGoats);
      const merged = mergeVeterinaryOverviewWithQueue(
        cachedVet?.data ?? null,
        queue,
        mergedGoats
      );
      if (merged) {
        setOverview(merged);
        setOfflineNotice(
          cachedVet
            ? `Showing offline veterinary & health records from IndexedDB (${new Date(cachedVet.cachedAt).toLocaleString()}). New offline health entries sync automatically when online.`
            : 'Showing locally queued offline health records waiting to synchronize.'
        );
      } else {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load goat health and veterinary records.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    const onSynced = () => {
      void loadData();
    };
    window.addEventListener('agfms:sync-completed', onSynced);
    return () => window.removeEventListener('agfms:sync-completed', onSynced);
  }, [loadData]);

  const handleOutcomeChange = async (treatmentId: string, outcome: string) => {
    setErrorMsg(null);
    const body = { outcome };
    if (!isOnline) {
      await queueMutation({
        module: 'health',
        operation: 'TREATMENT_UPDATE',
        action: 'UPDATE',
        targetEntityId: treatmentId,
        payloadSummary: `Update treatment outcome (${outcome})`,
        payload: body,
      });
      await loadData();
      return;
    }
    try {
      await apiRequest(`/veterinary/treatments/${treatmentId}`, {
        method: 'PATCH',
        body,
      });
      await loadData();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueMutation({
          module: 'health',
          operation: 'TREATMENT_UPDATE',
          action: 'UPDATE',
          targetEntityId: treatmentId,
          payloadSummary: `Update treatment outcome (${outcome})`,
          payload: body,
        });
        await loadData();
        return;
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Unable to update outcome.'
      );
    }
  };

  const handleResolveExam = async (examId: string) => {
    setErrorMsg(null);
    const body = {
      status: 'RECOVERED',
      followUpCompleted: true,
      treatmentOutcome: 'Recovered on follow-up',
    };
    if (!isOnline) {
      await queueMutation({
        module: 'health',
        operation: 'HEALTH_EXAM_UPDATE',
        action: 'UPDATE',
        targetEntityId: examId,
        payloadSummary: `Resolve health case (${examId})`,
        payload: body,
      });
      await loadData();
      return;
    }
    try {
      await apiRequest(`/veterinary/exams/${examId}`, {
        method: 'PATCH',
        body,
      });
      await loadData();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueMutation({
          module: 'health',
          operation: 'HEALTH_EXAM_UPDATE',
          action: 'UPDATE',
          targetEntityId: examId,
          payloadSummary: `Resolve health case (${examId})`,
          payload: body,
        });
        await loadData();
        return;
      }
      setErrorMsg(
        err instanceof ApiError ? err.message : 'Unable to resolve health case.'
      );
    }
  };

  const matchGoat = <T extends { goatId: string }>(row: T) =>
    selectedGoatId === 'ALL' || row.goatId === selectedGoatId;

  const filteredExams = (overview?.examinations ?? []).filter(matchGoat);
  const filteredTreatments = (overview?.treatments ?? []).filter(matchGoat);
  const filteredVaccinations = (overview?.vaccinations ?? []).filter(matchGoat);
  const filteredDewormings = (overview?.dewormings ?? []).filter(matchGoat);

  const totalAlertCount =
    (overview?.alerts.sickAndOpenCases.length ?? 0) +
    (overview?.alerts.followUpsDue.length ?? 0) +
    (overview?.alerts.activeWithdrawals.length ?? 0) +
    (overview?.alerts.vaccinationsDue.length ?? 0) +
    (overview?.alerts.dewormingsDue.length ?? 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.health.pageTitle}
        subtitle={t.health.pageSubtitle}
        actions={
          canWriteHealth ? (
            <div className="flex flex-wrap items-center gap-2">
              {canSchedule && (
                <Button
                  variant="outline"
                  size="sm"
                  leftIcon={<ClipboardCheck className="h-4 w-4" />}
                  onClick={() => setProtocolModalOpen(true)}
                >
                  {t.health.actions.configureSchedule}
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Syringe className="h-4 w-4" />}
                onClick={() => setPreventiveModalKind('vaccination')}
              >
                {t.health.actions.recordVaccination}
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ShieldAlert className="h-4 w-4" />}
                onClick={() => setPreventiveModalKind('deworming')}
              >
                {t.health.actions.recordDeworming}
              </Button>
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Pill className="h-4 w-4" />}
                onClick={() => setTreatmentModalOpen(true)}
              >
                {t.health.actions.recordTreatment}
              </Button>
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setFollowUpParentExam(null);
                  setExamModalOpen(true);
                }}
              >
                {t.health.actions.recordExam}
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Clinical Non-Prescribing Policy Banner */}
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] px-4 py-3 text-xs text-[#1B4332]"
      >
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2D6A4F]" />
        <p className="font-medium">{t.health.protocolGuardBanner}</p>
      </div>

      {offlineNotice && (
        <div
          role="status"
          className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-4 py-2.5 text-xs font-medium text-[#92400E]"
        >
          {offlineNotice}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Key Veterinary KPIs */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#991B1B]">
              {t.health.stats.openCases}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#991B1B]">
              {overview.stats.openCases + overview.stats.underTreatmentCases}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#92400E]">
              {t.health.stats.withdrawals}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#78350F]">
              {overview.stats.activeWithdrawalHolds}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.health.stats.followUpsDue}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.followUpsDueOrOverdue}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.health.stats.vaccinationsDue}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {overview.stats.vaccinationsDueOrOverdue}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.health.stats.dewormingsDue}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {overview.stats.dewormingsDueOrOverdue}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.health.stats.mortalityTotal}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.totalMortalityCount}
            </p>
          </div>
        </div>
      )}

      {/* Filter Bar + Module Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE2D7] pb-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              {
                key: 'examinations',
                label: t.health.tabs.examinations,
                icon: Stethoscope,
                badge: filteredExams.length,
              },
              {
                key: 'treatments',
                label: t.health.tabs.treatments,
                icon: Pill,
                badge: filteredTreatments.length,
              },
              {
                key: 'vaccination',
                label: t.health.tabs.vaccination,
                icon: Syringe,
                badge: filteredVaccinations.length,
              },
              {
                key: 'deworming',
                label: t.health.tabs.deworming,
                icon: ShieldAlert,
                badge: filteredDewormings.length,
              },
              {
                key: 'protocols',
                label: t.health.tabs.protocols,
                icon: ClipboardCheck,
                badge: overview?.protocols.length ?? 0,
              },
              {
                key: 'alerts',
                label: t.health.tabs.alerts,
                icon: BellRing,
                badge: totalAlertCount,
              },
              {
                key: 'reports',
                label: t.health.tabs.reports,
                icon: BarChart3,
                badge: overview?.reports.commonDiseases.length ?? 0,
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
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#1B4332] text-white'
                    : 'border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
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

        <select
          value={selectedGoatId}
          onChange={(e) => setSelectedGoatId(e.target.value)}
          aria-label={t.health.filterGoatLabel}
          className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
        >
          <option value="ALL">{t.health.allGoatsOption}</option>
          {goats.map((g) => (
            <option key={g.id} value={g.id}>
              {g.tagNumber}
              {g.name ? ` — ${g.name}` : ''}
            </option>
          ))}
        </select>
      </div>

      {loading && (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {/* 1. Examinations & Follow-ups */}
      {!loading && overview && activeTab === 'examinations' && (
        <Card>
          <CardHeader title={t.health.tabs.examinations} />
          {filteredExams.length === 0 ? (
            <EmptyState
              icon={<Stethoscope className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="space-y-3">
              {filteredExams.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4 text-xs"
                >
                  <div className="flex items-start gap-3">
                    <GoatAvatar
                      photoUrl={ex.goatPhotoUrl}
                      name={ex.goatName}
                      tagNumber={ex.goatTagNumber}
                      size="sm"
                    />
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/goats/${ex.goatId}`}
                          className="rounded border border-[#C5E3CB] bg-white px-2 py-0.5 font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {ex.goatTagNumber}
                        </Link>
                        <span className="font-semibold text-[#132A1F]">
                          {ex.recordedAt} • {ex.examinationType}
                        </span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${getSeverityBadge(ex.severity)}`}
                        >
                          {ex.severity} • {ex.status}
                        </span>
                      </div>
                      <p className="font-semibold text-[#132A1F]">
                        {ex.diagnosis
                          ? `Diagnosis: ${ex.diagnosis}`
                          : 'Awaiting Vet Diagnosis'}
                      </p>
                      <p className="text-[#54625A]">
                        Symptoms: {ex.symptomSummary}
                        {ex.temperatureC !== null
                          ? ` • Temp: ${ex.temperatureC}°C`
                          : ''}
                      </p>
                      {ex.followUpDate && (
                        <p className="text-[11px] font-medium text-[#2D6A4F]">
                          Follow-up Date: {ex.followUpDate}{' '}
                          {ex.followUpCompleted ? '(Completed)' : '(Scheduled)'}
                        </p>
                      )}
                      {ex.notes && (
                        <p className="text-[11px] text-[#64746A]">{ex.notes}</p>
                      )}
                    </div>
                  </div>

                  {canWriteHealth && (
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setFollowUpParentExam(ex);
                          setExamModalOpen(true);
                        }}
                      >
                        {t.health.actions.logFollowUp}
                      </Button>
                      {ex.status !== 'RECOVERED' && (
                        <Button
                          variant="outline"
                          size="sm"
                          leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                          onClick={() => void handleResolveExam(ex.id)}
                        >
                          Mark Recovered
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 2. Medications & Treatments */}
      {!loading && overview && activeTab === 'treatments' && (
        <Card>
          <CardHeader title={t.health.tabs.treatments} />
          {filteredTreatments.length === 0 ? (
            <EmptyState
              icon={<Pill className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Goat</th>
                    <th className="px-4 py-3">Medication & Protocol</th>
                    <th className="px-4 py-3">Dosage / Route</th>
                    <th className="px-4 py-3">Dates & Withdrawal</th>
                    <th className="px-4 py-3">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {filteredTreatments.map((tr) => (
                    <tr key={tr.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${tr.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {tr.goatTagNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#132A1F]">
                          {tr.medicationName}
                        </p>
                        <p className="text-[11px] text-[#64746A]">
                          {tr.protocolName
                            ? `Protocol: ${tr.protocolName}`
                            : `Vet: ${tr.prescribedByVetName ?? 'Specified'}`}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{tr.dosage}</p>
                        <p className="text-[11px] text-[#64746A]">{tr.route}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p>
                          {tr.startDate}
                          {tr.endDate ? ` → ${tr.endDate}` : ''}
                        </p>
                        {tr.withdrawalUntil && (
                          <p
                            className={`text-[11px] font-semibold ${
                              tr.withdrawalActive
                                ? 'text-[#B45309]'
                                : 'text-[#2D6A4F]'
                            }`}
                          >
                            Withdrawal until {tr.withdrawalUntil}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {canWriteHealth ? (
                          <select
                            value={tr.outcome}
                            onChange={(e) =>
                              void handleOutcomeChange(tr.id, e.target.value)
                            }
                            aria-label={`Outcome for ${tr.medicationName}`}
                            className="rounded-lg border border-[#CFD7CA] bg-white px-2 py-1 text-xs"
                          >
                            <option value="ONGOING">ONGOING</option>
                            <option value="RECOVERED">RECOVERED</option>
                            <option value="PARTIAL_RESPONSE">
                              PARTIAL_RESPONSE
                            </option>
                            <option value="NO_RESPONSE">NO_RESPONSE</option>
                            <option value="ADVERSE_REACTION">
                              ADVERSE_REACTION
                            </option>
                          </select>
                        ) : (
                          <span>{tr.outcome}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 3. Vaccination Records */}
      {!loading && overview && activeTab === 'vaccination' && (
        <Card>
          <CardHeader title={t.health.tabs.vaccination} />
          {filteredVaccinations.length === 0 ? (
            <EmptyState
              icon={<Syringe className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Goat</th>
                    <th className="px-4 py-3">Vaccine & Disease Target</th>
                    <th className="px-4 py-3">Dosage / Batch</th>
                    <th className="px-4 py-3">Administered</th>
                    <th className="px-4 py-3">Next Booster</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {filteredVaccinations.map((v) => (
                    <tr key={v.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${v.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {v.goatTagNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#132A1F]">
                          {v.vaccineName}
                        </p>
                        <p className="text-[11px] text-[#64746A]">
                          Target: {v.diseaseTarget}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {v.dosage || '—'}
                        {v.batchNumber ? ` (${v.batchNumber})` : ''}
                      </td>
                      <td className="px-4 py-3">{v.administeredDate}</td>
                      <td className="px-4 py-3 font-semibold">
                        {v.nextDueDate ?? '—'} ({v.scheduleStatus})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 4. Deworming Records */}
      {!loading && overview && activeTab === 'deworming' && (
        <Card>
          <CardHeader title={t.health.tabs.deworming} />
          {filteredDewormings.length === 0 ? (
            <EmptyState
              icon={<ShieldAlert className="h-6 w-6" />}
              title={t.goats.profile.emptyTab}
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Goat</th>
                    <th className="px-4 py-3">Anthelmintic & Target</th>
                    <th className="px-4 py-3">Dosage / FAMACHA</th>
                    <th className="px-4 py-3">Administered</th>
                    <th className="px-4 py-3">Next Scheduled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {filteredDewormings.map((d) => (
                    <tr key={d.id} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${d.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {d.goatTagNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#132A1F]">
                          {d.productName}
                        </p>
                        <p className="text-[11px] text-[#64746A]">
                          {d.parasiteTarget || 'Internal Parasites'}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        {d.dosage}
                        {d.famachaScore ? ` • FAMACHA ${d.famachaScore}/5` : ''}
                      </td>
                      <td className="px-4 py-3">{d.administeredDate}</td>
                      <td className="px-4 py-3 font-semibold">
                        {d.nextDueDate ?? '—'} ({d.scheduleStatus})
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* 5. Approved Veterinary Protocols & Schedules */}
      {!loading && overview && activeTab === 'protocols' && (
        <Card>
          <CardHeader
            title={t.health.tabs.protocols}
            action={
              canSchedule ? (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setProtocolModalOpen(true)}
                >
                  {t.health.actions.configureSchedule}
                </Button>
              ) : undefined
            }
          />
          {overview.protocols.length === 0 ? (
            <EmptyState
              icon={<ClipboardCheck className="h-6 w-6" />}
              title="No veterinarian-approved protocols configured yet."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {overview.protocols.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-4 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded border border-[#C5E3CB] bg-[#EEF7F0] px-2 py-0.5 font-semibold text-[#1B4332]">
                      {p.category}
                    </span>
                    <span className="font-medium text-[#54625A]">
                      Approved by {p.approvedByVetName}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-bold text-[#132A1F]">
                    {p.name}
                  </p>
                  <p className="mt-0.5 text-[#3E4C43]">
                    {p.medicationName} • Target: {p.diseaseTarget}
                  </p>
                  <p className="mt-1 text-[11px] text-[#54625A]">
                    Spec: {p.approvedDosageSpec} ({p.defaultRoute})
                    {p.scheduleIntervalDays
                      ? ` • Schedule every ${p.scheduleIntervalDays}d`
                      : ''}
                    {p.defaultWithdrawalDays !== null
                      ? ` • Withdrawal: ${p.defaultWithdrawalDays}d`
                      : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* 6. Health Alerts */}
      {!loading && overview && activeTab === 'alerts' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader title={t.health.alerts.sickCasesTitle} />
            {overview.alerts.sickAndOpenCases.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No active clinical cases."
              />
            ) : (
              <div className="space-y-2.5 text-xs">
                {overview.alerts.sickAndOpenCases.map((c) => (
                  <div
                    key={c.healthRecordId}
                    className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3"
                  >
                    <Link
                      to={`/goats/${c.goatId}`}
                      className="font-mono font-bold text-[#991B1B] hover:underline"
                    >
                      {c.tagNumber}
                    </Link>{' '}
                    — <strong>{c.diagnosis || c.symptomSummary}</strong> (
                    {c.severity})
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title={t.health.alerts.followUpsTitle} />
            {overview.alerts.followUpsDue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No pending follow-up exams due."
              />
            ) : (
              <div className="space-y-2.5 text-xs">
                {overview.alerts.followUpsDue.map((f) => (
                  <div
                    key={f.healthRecordId}
                    className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3"
                  >
                    <Link
                      to={`/goats/${f.goatId}`}
                      className="font-mono font-bold text-[#78350F] hover:underline"
                    >
                      {f.tagNumber}
                    </Link>{' '}
                    — Due {f.followUpDate} (
                    {f.isOverdue
                      ? `${Math.abs(f.daysUntilDue)}d overdue`
                      : `in ${f.daysUntilDue}d`}
                    )
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title={t.health.alerts.withdrawalsTitle} />
            {overview.alerts.activeWithdrawals.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No active drug withdrawal holds."
              />
            ) : (
              <div className="space-y-2.5 text-xs">
                {overview.alerts.activeWithdrawals.map((w) => (
                  <div
                    key={w.treatmentId}
                    className="rounded-xl border border-[#FED7AA] bg-[#FFF7ED] p-3"
                  >
                    <Link
                      to={`/goats/${w.goatId}`}
                      className="font-mono font-bold text-[#9A3412] hover:underline"
                    >
                      {w.tagNumber}
                    </Link>{' '}
                    — {w.medicationName}: Hold until{' '}
                    <strong>{w.withdrawalUntil}</strong> ({w.daysRemaining}d
                    left)
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card>
            <CardHeader
              title={`${t.health.alerts.vaccinationsTitle} / ${t.health.alerts.dewormingsTitle}`}
            />
            {overview.alerts.vaccinationsDue.length === 0 &&
            overview.alerts.dewormingsDue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="All vaccinations and dewormings up to date."
              />
            ) : (
              <div className="space-y-2 text-xs">
                {overview.alerts.vaccinationsDue.map((v) => (
                  <div
                    key={v.vaccinationId}
                    className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3"
                  >
                    [Vaccine] <strong>{v.tagNumber}</strong> — {v.vaccineName}{' '}
                    due {v.nextDueDate}
                  </div>
                ))}
                {overview.alerts.dewormingsDue.map((d) => (
                  <div
                    key={d.dewormingId}
                    className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-3"
                  >
                    [Deworming] <strong>{d.tagNumber}</strong> — {d.productName}{' '}
                    due {d.nextDueDate}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* 7. Common Diseases, Treatments & Mortality Reports */}
      {!loading && overview && activeTab === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title={t.health.reports.diseasesTitle} />
              {overview.reports.commonDiseases.length === 0 ? (
                <EmptyState
                  icon={<Activity className="h-5 w-5" />}
                  title="No disease cases recorded yet."
                />
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-3 py-2">Diagnosis</th>
                      <th className="px-3 py-2">Cases</th>
                      <th className="px-3 py-2">Recovered</th>
                      <th className="px-3 py-2">Active</th>
                      <th className="px-3 py-2">Fatal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.commonDiseases.map((row) => (
                      <tr key={row.diseaseName}>
                        <td className="px-3 py-2 font-semibold">
                          {row.diseaseName}
                        </td>
                        <td className="px-3 py-2">{row.caseCount}</td>
                        <td className="px-3 py-2 text-[#1B4332]">
                          {row.recoveredCount}
                        </td>
                        <td className="px-3 py-2 text-[#92400E]">
                          {row.activeOrUnderTreatmentCount}
                        </td>
                        <td className="px-3 py-2 text-[#991B1B]">
                          {row.fatalCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <Card>
              <CardHeader title={t.health.reports.treatmentsTitle} />
              {overview.reports.treatmentsSummary.length === 0 ? (
                <EmptyState
                  icon={<Pill className="h-5 w-5" />}
                  title="No treatments recorded yet."
                />
              ) : (
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-3 py-2">Medication</th>
                      <th className="px-3 py-2">Courses</th>
                      <th className="px-3 py-2">Recovered</th>
                      <th className="px-3 py-2">Adverse/Fail</th>
                      <th className="px-3 py-2">Cost (ETB)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.treatmentsSummary.map((row) => (
                      <tr key={row.medicationName}>
                        <td className="px-3 py-2 font-semibold">
                          {row.medicationName}
                        </td>
                        <td className="px-3 py-2">{row.coursesCount}</td>
                        <td className="px-3 py-2 text-[#1B4332]">
                          {row.recoveredOutcomeCount}
                        </td>
                        <td className="px-3 py-2 text-[#991B1B]">
                          {row.adverseOrNoResponseCount}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.totalCostEtb.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>

          <Card>
            <CardHeader title={t.health.reports.mortalityTitle} />
            <div className="mb-4 flex flex-wrap gap-4 text-xs">
              <span className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 font-semibold text-[#991B1B]">
                Total Mortality: {overview.reports.mortalitySummary.totalDeaths}
              </span>
              <span className="rounded-lg border border-[#DCE2D7] bg-[#FAFBF9] px-3 py-1.5 font-semibold text-[#3E4C43]">
                Necropsies Performed:{' '}
                {overview.reports.mortalitySummary.necropsyCount}
              </span>
            </div>
            {overview.reports.mortalitySummary.byCause.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5" />}
                title="No herd mortality events recorded."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-3 py-2">Cause Category</th>
                      <th className="px-3 py-2">Deaths</th>
                      <th className="px-3 py-2">Necropsies</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.mortalitySummary.byCause.map((c) => (
                      <tr key={c.causeCategory}>
                        <td className="px-3 py-2 font-semibold">
                          {c.causeCategory}
                        </td>
                        <td className="px-3 py-2">{c.count}</td>
                        <td className="px-3 py-2">{c.necropsyCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div className="space-y-2 text-xs">
                  {overview.reports.mortalitySummary.recentDeaths.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-[#ECEFE8] bg-[#FAFBF9] p-3"
                    >
                      <span className="font-mono font-bold text-[#991B1B]">
                        {d.tagNumber}
                      </span>{' '}
                      • {d.deathDate} • <strong>{d.causeCategory}</strong>
                      {d.causeDetail ? ` — ${d.causeDetail}` : ''}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Modals */}
      <VetProtocolModal
        open={protocolModalOpen}
        defaultVetName={user?.fullName}
        onClose={() => setProtocolModalOpen(false)}
        onSaved={() => {
          setProtocolModalOpen(false);
          void loadData();
        }}
      />

      <HealthExamModal
        open={examModalOpen}
        goats={goats}
        parentExam={followUpParentExam}
        defaultGoatId={selectedGoatId !== 'ALL' ? selectedGoatId : undefined}
        canPrescribe={canPrescribe}
        onClose={() => {
          setExamModalOpen(false);
          setFollowUpParentExam(null);
        }}
        onSaved={() => {
          setExamModalOpen(false);
          setFollowUpParentExam(null);
          void loadData();
        }}
      />

      <TreatmentModal
        open={treatmentModalOpen}
        goats={goats}
        exams={overview?.examinations ?? []}
        protocols={overview?.protocols ?? []}
        canPrescribe={canPrescribe}
        defaultVetName={user?.fullName}
        onClose={() => setTreatmentModalOpen(false)}
        onSaved={() => {
          setTreatmentModalOpen(false);
          void loadData();
        }}
      />

      {preventiveModalKind && (
        <PreventiveModal
          open={Boolean(preventiveModalKind)}
          kind={preventiveModalKind}
          goats={goats}
          protocols={overview?.protocols ?? []}
          canPrescribe={canPrescribe}
          onClose={() => setPreventiveModalKind(null)}
          onSaved={() => {
            setPreventiveModalKind(null);
            void loadData();
          }}
        />
      )}
    </div>
  );
}
