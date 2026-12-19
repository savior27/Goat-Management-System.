import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Baby,
  BarChart3,
  CheckCircle2,
  HeartHandshake,
  Plus,
  Scale,
  TrendingUp,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNetwork } from '../../context/NetworkContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import { offlineDb } from '../../lib/offlineDb';
import {
  isOfflineNetworkError,
  mergeGoatsWithLocalOverlays,
  mergeWeightOverviewWithQueue,
} from '../../lib/offlineSyncEngine';
import type {
  GoatListResponse,
  GoatSummary,
  WeightOverviewResponse,
  WeightScheduleValue,
} from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import {
  FormInput,
  FormSelect,
  FormTextarea,
} from '../../components/ui/FormField';
import { PageHeader } from '../../components/ui/PageHeader';
import { WeightGrowthChart } from './WeightGrowthChart';

type WeightTabKey =
  | 'history'
  | 'charts'
  | 'individual'
  | 'kids'
  | 'mothers'
  | 'herd';

export function WeightPage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const { isOnline, queueMutation } = useNetwork();
  const canWrite = hasPermission('weight:write');

  const [activeTab, setActiveTab] = useState<WeightTabKey>('history');
  const [overview, setOverview] = useState<WeightOverviewResponse | null>(null);
  const [goats, setGoats] = useState<GoatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offlineNotice, setOfflineNotice] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [historyGoatFilter, setHistoryGoatFilter] = useState('ALL');
  const [historyScheduleFilter, setHistoryScheduleFilter] = useState('ALL');
  const [selectedIndividualId, setSelectedIndividualId] = useState<string | null>(
    null
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [goatId, setGoatId] = useState('');
  const [measuredAt, setMeasuredAt] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [weightKg, setWeightKg] = useState('');
  const [bcs, setBcs] = useState('');
  const [method, setMethod] = useState('DIGITAL_SCALE');
  const [schedule, setSchedule] = useState<WeightScheduleValue>('WEEKLY');
  const [setAsInitialWeight, setSetAsInitialWeight] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    setOfflineNotice(null);
    try {
      const [wRes, gRes, overlays, queue] = await Promise.all([
        apiRequest<WeightOverviewResponse>('/nutrition/weight'),
        apiRequest<GoatListResponse>('/goats?pageSize=200&includeArchived=false'),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
      ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(gRes.items, overlays);
      await Promise.all([
        offlineDb.saveWeightSnapshot(wRes),
        offlineDb.saveGoatDirectory(gRes.items),
      ]);
      setGoats(mergedGoats);
      setOverview(mergeWeightOverviewWithQueue(wRes, queue, mergedGoats));
      setCompareIds((prev) => {
        if (prev.length > 0) return prev;
        return wRes.reports.individualGrowth
          .filter((g) => g.series.length > 0)
          .slice(0, 3)
          .map((g) => g.goatId);
      });
    } catch (err) {
      const [cachedWeight, cachedDir, overlays, queue] = await Promise.all([
        offlineDb.getWeightSnapshot(),
        offlineDb.getGoatDirectory(),
        offlineDb.listLocalGoatOverlays(),
        offlineDb.listSyncQueue(),
      ]);
      const mergedGoats = mergeGoatsWithLocalOverlays(cachedDir, overlays);
      setGoats(mergedGoats);
      const merged = mergeWeightOverviewWithQueue(
        cachedWeight?.data ?? null,
        queue,
        mergedGoats
      );
      if (merged) {
        setOverview(merged);
        setOfflineNotice(
          cachedWeight
            ? `Showing offline weight logs from IndexedDB (${new Date(cachedWeight.cachedAt).toLocaleString()}). Offline weight records sync automatically when online.`
            : 'Showing locally queued offline weight measurements waiting to synchronize.'
        );
      } else {
        setErrorMsg(
          err instanceof ApiError
            ? err.message
            : 'Unable to load weight and growth records.'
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

  const toggleCompareGoat = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!goatId) {
      setFormError('Please select an individual goat.');
      return;
    }

    setSubmitting(true);
    const bodyPayload = {
      goatId,
      measuredAt,
      weightKg: Number(weightKg),
      bodyConditionScore: bcs === '' ? null : Number(bcs),
      measurementMethod: method,
      measurementSchedule: schedule,
      setAsInitialWeight: schedule === 'INITIAL' || setAsInitialWeight,
      notes: notes.trim() || null,
    };

    const selectedGoat = goats.find((g) => g.id === goatId);
    const queueWeightOffline = async () => {
      await queueMutation({
        module: 'weight',
        operation: 'WEIGHT_CREATE',
        action: 'CREATE',
        payloadSummary: `Weight (${weightKg} kg) — ${selectedGoat?.tagNumber ?? goatId}`,
        payload: bodyPayload,
      });
    };

    try {
      if (!isOnline) {
        await queueWeightOffline();
        setModalOpen(false);
        await loadData();
        return;
      }

      await apiRequest('/nutrition/weight', {
        method: 'POST',
        body: bodyPayload,
      });
      setModalOpen(false);
      await loadData();
    } catch (err) {
      if (isOfflineNetworkError(err)) {
        await queueWeightOffline();
        setModalOpen(false);
        await loadData();
        return;
      }
      setFormError(
        err instanceof ApiError ? err.message : 'Failed to record weight.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const comparisonItems = (overview?.reports.individualGrowth ?? []).filter(
    (g) => compareIds.includes(g.goatId)
  );

  const filteredHistoryRecords = (overview?.records ?? []).filter((rec) => {
    if (historyGoatFilter !== 'ALL' && rec.goatId !== historyGoatFilter) {
      return false;
    }
    if (
      historyScheduleFilter !== 'ALL' &&
      rec.measurementSchedule !== historyScheduleFilter
    ) {
      return false;
    }
    return true;
  });

  const selectedIndividualItem =
    (overview?.reports.individualGrowth ?? []).find(
      (g) => g.goatId === selectedIndividualId
    ) ??
    (overview?.reports.individualGrowth ?? []).find(
      (g) => g.series.length > 0
    ) ??
    null;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.weight.pageTitle}
        subtitle={t.weight.pageSubtitle}
        actions={
          canWrite ? (
            <Button
              variant="primary"
              size="md"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setFormError(null);
                setGoatId('');
                setMeasuredAt(new Date().toISOString().slice(0, 10));
                setWeightKg('');
                setBcs('');
                setMethod('DIGITAL_SCALE');
                setSchedule('WEEKLY');
                setSetAsInitialWeight(false);
                setNotes('');
                setModalOpen(true);
              }}
            >
              {t.weight.recordButton}
            </Button>
          ) : undefined
        }
      />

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

      {/* Unexpected Weight Loss Alerts */}
      {overview && overview.unexpectedWeightLossAlerts.length > 0 && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-[#DC2626] bg-[#FEF2F2] p-4 space-y-2.5"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[#991B1B]">
            <AlertTriangle className="h-5 w-5 text-[#DC2626]" />
            <span>
              {t.weight.lossAlertTitle} (
              {overview.unexpectedWeightLossAlerts.length})
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {overview.unexpectedWeightLossAlerts.map((al) => (
              <div
                key={al.goatId}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#FECACA] bg-white p-3 text-xs"
              >
                <div>
                  <Link
                    to={`/goats/${al.goatId}`}
                    className="font-mono font-bold text-[#991B1B] hover:underline"
                  >
                    {al.tagNumber}
                    {al.name ? ` (${al.name})` : ''}
                  </Link>
                  <p className="mt-0.5 text-[#7F1D1D]">{al.reason}</p>
                </div>
                <span className="rounded-full border border-[#FECACA] bg-[#FEE2E2] px-2.5 py-0.5 font-mono font-bold text-[#991B1B]">
                  -{al.lossKg} kg (-{al.lossPct}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Summary KPIs */}
      {overview && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.weight.stats.weighedGoats}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.weighedGoatsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.weight.stats.totalMeasurements}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.totalWeightRecordsCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
              {t.weight.stats.avgWeight}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#132A1F]">
              {overview.stats.averageCurrentWeightKg !== null
                ? `${overview.stats.averageCurrentWeightKg} kg`
                : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.weight.stats.avgAdg}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#1B4332]">
              {overview.stats.averageDailyGainGrams !== null
                ? `${overview.stats.averageDailyGainGrams} g/d`
                : '—'}
            </p>
          </div>
          <div className="rounded-2xl border border-[#DCE2D7] bg-white p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#54625A]">
              {t.weight.stats.gaining}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#2D6A4F]">
              {overview.stats.gainingCount}
            </p>
          </div>
          <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5">
            <p className="text-[11px] font-semibold uppercase text-[#991B1B]">
              {t.weight.stats.lossAlerts}
            </p>
            <p className="mt-1 text-2xl font-bold text-[#991B1B]">
              {overview.stats.unexpectedLossAlertsCount}
            </p>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE2D7] pb-2">
        {(
          [
            { key: 'history', label: t.weight.tabs.history, icon: Scale },
            { key: 'charts', label: t.weight.tabs.charts, icon: TrendingUp },
            {
              key: 'individual',
              label: t.weight.tabs.individual,
              icon: BarChart3,
            },
            { key: 'kids', label: t.weight.tabs.kids, icon: Baby },
            {
              key: 'mothers',
              label: t.weight.tabs.mothers,
              icon: HeartHandshake,
            },
            { key: 'herd', label: t.weight.tabs.herd, icon: CheckCircle2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#1B4332] text-white'
                  : 'border border-[#DCE2D7] bg-white text-[#3E4C43] hover:bg-[#F6F7F4]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {loading && (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {/* Tab 1: Weight History & Automatic Changes */}
      {!loading && overview && activeTab === 'history' && (
        <Card>
          <CardHeader
            title={t.weight.tabs.history}
            action={
              <div className="flex flex-wrap gap-2">
                <select
                  value={historyGoatFilter}
                  onChange={(e) => setHistoryGoatFilter(e.target.value)}
                  aria-label="Filter history by goat"
                  className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
                >
                  <option value="ALL">All Goats</option>
                  {goats.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.tagNumber}
                      {g.name ? ` (${g.name})` : ''}
                    </option>
                  ))}
                </select>
                <select
                  value={historyScheduleFilter}
                  onChange={(e) => setHistoryScheduleFilter(e.target.value)}
                  aria-label="Filter history by schedule"
                  className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
                >
                  <option value="ALL">All Schedules</option>
                  <option value="INITIAL">{t.weight.schedules.INITIAL}</option>
                  <option value="WEEKLY">{t.weight.schedules.WEEKLY}</option>
                  <option value="MONTHLY">{t.weight.schedules.MONTHLY}</option>
                  <option value="ROUTINE">{t.weight.schedules.ROUTINE}</option>
                </select>
              </div>
            }
          />
          {filteredHistoryRecords.length === 0 ? (
            <EmptyState
              icon={<Scale className="h-6 w-6" />}
              title="No weight measurements recorded yet."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Goat</th>
                    <th className="px-4 py-3">Weight</th>
                    <th className="px-4 py-3">Auto Weight Change</th>
                    <th className="px-4 py-3">ADG (g/day)</th>
                    <th className="px-4 py-3">Schedule / Method / BCS</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {filteredHistoryRecords.map((rec) => (
                    <tr
                      key={rec.id}
                      className={
                        rec.isUnexpectedLoss
                          ? 'bg-[#FEF2F2]/60'
                          : 'hover:bg-[#FAFBF9]'
                      }
                    >
                      <td className="px-4 py-3 font-medium">{rec.measuredAt}</td>
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${rec.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {rec.tagNumber}
                        </Link>
                        {rec.name ? (
                          <span className="ml-1.5 text-[#54625A]">
                            ({rec.name})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-[#132A1F]">
                        {rec.weightKg} kg
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold">
                        {rec.changeKg !== null ? (
                          <span
                            className={`inline-flex items-center gap-1 ${
                              rec.changeKg >= 0
                                ? 'text-[#2D6A4F]'
                                : 'text-[#DC2626]'
                            }`}
                          >
                            {rec.changeKg >= 0 ? (
                              <ArrowUpRight className="h-3.5 w-3.5" />
                            ) : (
                              <ArrowDownRight className="h-3.5 w-3.5" />
                            )}
                            {rec.changeKg >= 0 ? '+' : ''}
                            {rec.changeKg} kg
                            {rec.changePct !== null
                              ? ` (${rec.changePct >= 0 ? '+' : ''}${rec.changePct}%)`
                              : ''}
                          </span>
                        ) : (
                          'Initial Baseline'
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {rec.adgGramsPerDay !== null
                          ? `${rec.adgGramsPerDay} g/d`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-[#54625A]">
                        <span className="mr-1.5 inline-block rounded bg-[#EEF7F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B4332]">
                          {t.weight.schedules[
                            rec.measurementSchedule as keyof typeof t.weight.schedules
                          ] ?? rec.measurementSchedule}
                        </span>
                        {rec.measurementMethod}
                        {rec.bodyConditionScore !== null
                          ? ` • BCS ${rec.bodyConditionScore}`
                          : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Growth Charts & Side-by-Side Comparison */}
      {!loading && overview && activeTab === 'charts' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title={t.weight.tabs.charts}
              subtitle="Select up to 4 goats below to compare growth trajectories side-by-side."
            />
            <div className="mb-4 flex flex-wrap gap-2">
              {overview.reports.individualGrowth
                .filter((g) => g.series.length > 0)
                .map((g) => {
                  const selected = compareIds.includes(g.goatId);
                  return (
                    <button
                      key={g.goatId}
                      type="button"
                      onClick={() => toggleCompareGoat(g.goatId)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-[#1B4332] bg-[#1B4332] text-white'
                          : 'border-[#DCE2D7] bg-[#FAFBF9] text-[#3E4C43] hover:border-[#2D6A4F]'
                      }`}
                    >
                      {g.tagNumber}
                      {g.name ? ` (${g.name})` : ''}
                    </button>
                  );
                })}
            </div>

            <WeightGrowthChart
              items={comparisonItems}
              title="Weight Trajectory & Side-by-Side Comparison (kg)"
            />

            {comparisonItems.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-2.5">Goat</th>
                      <th className="px-4 py-2.5">Initial Weight</th>
                      <th className="px-4 py-2.5">Latest Weight</th>
                      <th className="px-4 py-2.5">Total Gain</th>
                      <th className="px-4 py-2.5">Overall ADG</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {comparisonItems.map((it) => (
                      <tr key={it.goatId}>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                          {it.tagNumber}
                        </td>
                        <td className="px-4 py-2.5">
                          {it.initialWeightKg !== null
                            ? `${it.initialWeightKg} kg`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">
                          {it.latestWeightKg !== null
                            ? `${it.latestWeightKg} kg`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {it.totalGainKg !== null
                            ? `${it.totalGainKg >= 0 ? '+' : ''}${it.totalGainKg} kg`
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 font-mono">
                          {it.overallAdgGramsPerDay !== null
                            ? `${it.overallAdgGramsPerDay} g/d`
                            : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 3: Individual Growth Report */}
      {!loading && overview && activeTab === 'individual' && (
        <div className="space-y-6">
          {selectedIndividualItem && selectedIndividualItem.series.length > 0 && (
            <WeightGrowthChart
              items={[selectedIndividualItem]}
              title={`Individual Growth Curve — ${selectedIndividualItem.tagNumber}${selectedIndividualItem.name ? ` (${selectedIndividualItem.name})` : ''}`}
            />
          )}
          <Card>
            <CardHeader
              title={t.weight.tabs.individual}
              subtitle="Click Chart on any row to inspect that animal's growth curve above."
            />
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Goat</th>
                    <th className="px-4 py-3">Age / Sex</th>
                    <th className="px-4 py-3">Initial → Latest</th>
                    <th className="px-4 py-3">Total Gain</th>
                    <th className="px-4 py-3">ADG</th>
                    <th className="px-4 py-3">Trend</th>
                    <th className="px-4 py-3 text-right">Chart</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.reports.individualGrowth.map((row) => (
                    <tr key={row.goatId} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${row.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {row.tagNumber}
                        </Link>
                        {row.name ? ` (${row.name})` : ''}
                      </td>
                      <td className="px-4 py-3">
                        {row.ageDisplay} • {row.sex}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {row.initialWeightKg ?? '—'} kg →{' '}
                        <strong>{row.latestWeightKg ?? '—'} kg</strong>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {row.totalGainKg !== null
                          ? `${row.totalGainKg >= 0 ? '+' : ''}${row.totalGainKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {row.overallAdgGramsPerDay !== null
                          ? `${row.overallAdgGramsPerDay} g/d`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold">{row.trend}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedIndividualId(row.goatId)}
                          disabled={row.series.length === 0}
                          className="rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#EEF7F0] disabled:opacity-40"
                        >
                          View Chart
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 4: Kid Development Report */}
      {!loading && overview && activeTab === 'kids' && (
        <Card>
          <CardHeader title={t.weight.tabs.kids} />
          {overview.reports.kidDevelopment.length === 0 ? (
            <EmptyState
              icon={<Baby className="h-6 w-6" />}
              title="No newborn or growing kids (< 12 months) found."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Kid ID</th>
                    <th className="px-4 py-3">Age / Breed</th>
                    <th className="px-4 py-3">Birth Weight</th>
                    <th className="px-4 py-3">Latest Weight</th>
                    <th className="px-4 py-3">ADG (g/day)</th>
                    <th className="px-4 py-3">Development Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.reports.kidDevelopment.map((k) => (
                    <tr key={k.goatId}>
                      <td className="px-4 py-3 font-mono font-bold text-[#1B4332]">
                        <Link to={`/goats/${k.goatId}`} className="hover:underline">
                          {k.tagNumber}
                        </Link>
                      </td>
                      <td className="px-4 py-3">
                        {k.ageDisplay} • {k.breed}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {k.birthOrInitialWeightKg !== null
                          ? `${k.birthOrInitialWeightKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">
                        {k.latestWeightKg !== null
                          ? `${k.latestWeightKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {k.adgGramsPerDay !== null
                          ? `${k.adgGramsPerDay} g/d`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {k.developmentStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 5: Mother Recovery Report */}
      {!loading && overview && activeTab === 'mothers' && (
        <Card>
          <CardHeader title={t.weight.tabs.mothers} />
          {overview.reports.motherRecovery.length === 0 ? (
            <EmptyState
              icon={<HeartHandshake className="h-6 w-6" />}
              title="No lactating or kidding mothers found."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Mother</th>
                    <th className="px-4 py-3">Latest Kidding</th>
                    <th className="px-4 py-3">Post-Birth Weight</th>
                    <th className="px-4 py-3">Latest Weight</th>
                    <th className="px-4 py-3">Recovery Change</th>
                    <th className="px-4 py-3">Recovery Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.reports.motherRecovery.map((m) => (
                    <tr key={m.goatId}>
                      <td className="px-4 py-3 font-mono font-bold text-[#1B4332]">
                        <Link to={`/goats/${m.goatId}`} className="hover:underline">
                          {m.tagNumber}
                        </Link>
                        {m.name ? ` (${m.name})` : ''}
                      </td>
                      <td className="px-4 py-3">{m.latestKiddingDate ?? '—'}</td>
                      <td className="px-4 py-3 font-mono">
                        {m.postBirthWeightKg !== null
                          ? `${m.postBirthWeightKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold">
                        {m.latestWeightKg !== null
                          ? `${m.latestWeightKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {m.recoveryChangeKg !== null
                          ? `${m.recoveryChangeKg >= 0 ? '+' : ''}${m.recoveryChangeKg} kg`
                          : '—'}
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {m.recoveryStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 6: Herd Growth Cohort Report */}
      {!loading && overview && activeTab === 'herd' && (
        <Card>
          <CardHeader title={t.weight.tabs.herd} />
          <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                <tr>
                  <th className="px-4 py-3">Herd Cohort</th>
                  <th className="px-4 py-3">Goats</th>
                  <th className="px-4 py-3">Avg Current Weight</th>
                  <th className="px-4 py-3">Avg Cumulative Gain</th>
                  <th className="px-4 py-3">Avg Daily Gain (ADG)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE8]">
                {overview.reports.herdGrowth.cohorts.map((c) => (
                  <tr key={c.cohort}>
                    <td className="px-4 py-3 font-bold text-[#132A1F]">
                      {c.cohort}
                    </td>
                    <td className="px-4 py-3">{c.goatCount}</td>
                    <td className="px-4 py-3 font-mono">
                      {c.averageLatestWeightKg !== null
                        ? `${c.averageLatestWeightKg} kg`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono">
                      {c.averageGainKg !== null
                        ? `${c.averageGainKg >= 0 ? '+' : ''}${c.averageGainKg} kg`
                        : '—'}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-[#1B4332]">
                      {c.averageAdgGramsPerDay !== null
                        ? `${c.averageAdgGramsPerDay} g/d`
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Record Weight Measurement Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D1E15]/55 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#DCE2D7] bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[#ECEFE8] px-5 py-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-[#132A1F]">
                <Scale className="h-5 w-5 text-[#2D6A4F]" />
                <span>{t.weight.recordButton}</span>
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#DCE2D7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => void handleSubmit(e)}
              className="space-y-4 p-5"
            >
              <FormSelect
                id="wt-goat"
                label="Individual Goat *"
                required
                value={goatId}
                onChange={(e) => setGoatId(e.target.value)}
              >
                <option value="">Select individual goat...</option>
                {goats.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.tagNumber}
                    {g.name ? ` — ${g.name}` : ''} (Last:{' '}
                    {g.currentWeightKg ?? '—'} kg)
                  </option>
                ))}
              </FormSelect>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormInput
                  id="wt-date"
                  type="date"
                  required
                  label="Measurement Date *"
                  value={measuredAt}
                  onChange={(e) => setMeasuredAt(e.target.value)}
                />
                <FormInput
                  id="wt-kg"
                  type="number"
                  step="0.01"
                  min="0.1"
                  required
                  label="Weight (kg) *"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="e.g., 28.50"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <FormSelect
                  id="wt-schedule"
                  label="Weight Record Type *"
                  value={schedule}
                  onChange={(e) => {
                    const next = e.target.value as WeightScheduleValue;
                    setSchedule(next);
                    if (next === 'INITIAL') {
                      setSetAsInitialWeight(true);
                    }
                  }}
                >
                  <option value="INITIAL">{t.weight.schedules.INITIAL}</option>
                  <option value="WEEKLY">{t.weight.schedules.WEEKLY}</option>
                  <option value="MONTHLY">{t.weight.schedules.MONTHLY}</option>
                  <option value="ROUTINE">{t.weight.schedules.ROUTINE}</option>
                </FormSelect>
                <FormSelect
                  id="wt-method"
                  label="Measurement Method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                >
                  <option value="DIGITAL_SCALE">Digital Scale</option>
                  <option value="SPRING_SCALE">Spring Scale</option>
                  <option value="HEART_GIRTH_TAPE">Heart Girth Tape</option>
                  <option value="ESTIMATED">Visual Estimate</option>
                </FormSelect>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-center">
                <FormInput
                  id="wt-bcs"
                  type="number"
                  step="0.5"
                  min="1"
                  max="5"
                  label="Body Condition Score (1–5)"
                  value={bcs}
                  onChange={(e) => setBcs(e.target.value)}
                  placeholder="e.g., 3.5"
                />
                <label className="mt-4 inline-flex items-center gap-2 text-xs font-medium text-[#132A1F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={schedule === 'INITIAL' || setAsInitialWeight}
                    disabled={schedule === 'INITIAL'}
                    onChange={(e) => setSetAsInitialWeight(e.target.checked)}
                  />
                  <span>Save as goat initial baseline weight</span>
                </label>
              </div>

              <FormTextarea
                id="wt-notes"
                rows={2}
                label="Notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2 text-xs font-medium text-[#991B1B]"
                >
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-[#ECEFE8] pt-4">
                <Button
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                  disabled={submitting}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={submitting}>
                  Save Weight Measurement
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
