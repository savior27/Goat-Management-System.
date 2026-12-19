import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileSpreadsheet,
  FileText,
  Filter,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../../i18n';
import { ApiError, apiDownloadBlob, apiRequest } from '../../lib/apiClient';
import type { GoatListResponse, GoatSummary } from '../../types/goats';
import type { ReportKeyValue, ReportsOverviewResponse } from '../../types/reports';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { PageHeader } from '../../components/ui/PageHeader';
import {
  FinancialMonthlyAnnualChart,
  HerdDemographicsCharts,
  ReproductionHealthCharts,
} from './ReportsCharts';

type ReportGroupKey =
  | 'all'
  | 'herd'
  | 'reproduction'
  | 'healthGrowth'
  | 'financial';

function formatEtb(amount: number | null | undefined, currency = 'ETB'): string {
  if (amount === null || amount === undefined) return 'Unknown / Unpriced';
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} ${currency}`;
}

function CertaintyPill({
  kind,
  label,
}: {
  kind: 'confirmed' | 'estimated' | 'unknown';
  label: string;
}) {
  const styles =
    kind === 'confirmed'
      ? 'border-[#B7DFC3] bg-[#EEF7F0] text-[#1B4332]'
      : kind === 'estimated'
        ? 'border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]'
        : 'border-[#D1D5DB] bg-[#F3F4F6] text-[#4B5563]';

  return (
    <span
      className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${styles}`}
    >
      {label}
    </span>
  );
}

export function ReportsPage() {
  const { t } = useI18n();
  const [overview, setOverview] = useState<ReportsOverviewResponse | null>(null);
  const [goats, setGoats] = useState<GoatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportingType, setExportingType] = useState<'pdf' | 'excel' | null>(
    null
  );

  // Filters
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [goatId, setGoatId] = useState('ALL');
  const [groupFilter, setGroupFilter] = useState<ReportGroupKey>('all');
  const [focusedReport, setFocusedReport] = useState<ReportKeyValue>('all');

  const buildQueryString = useCallback(() => {
    const qs = new URLSearchParams();
    if (startDate) qs.set('startDate', startDate);
    if (endDate) qs.set('endDate', endDate);
    if (goatId && goatId !== 'ALL') qs.set('goatId', goatId);
    return qs;
  }, [startDate, endDate, goatId]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = buildQueryString();
      const [repRes, goatsRes] = await Promise.all([
        apiRequest<ReportsOverviewResponse>(`/reports?${qs.toString()}`),
        apiRequest<GoatListResponse>('/goats?pageSize=250&includeArchived=true'),
      ]);
      setOverview(repRes);
      setGoats(goatsRes.items);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load farm analytics and reports from database.'
      );
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExport = async (format: 'pdf' | 'excel') => {
    setExportingType(format);
    setErrorMsg(null);
    try {
      const qs = buildQueryString();
      qs.set('format', format === 'excel' ? 'xlsx' : 'pdf');
      qs.set('reportKey', focusedReport);
      const ext = format === 'excel' ? 'xlsx' : 'pdf';
      await apiDownloadBlob(
        `/reports/export?${qs.toString()}`,
        `agfms-report-${focusedReport}.${ext}`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : `Failed to export ${format}.`
      );
    } finally {
      setExportingType(null);
    }
  };

  const shouldShowReport = (
    key: Exclude<ReportKeyValue, 'all'>,
    group: Exclude<ReportGroupKey, 'all'>
  ) => {
    if (focusedReport !== 'all') return focusedReport === key;
    if (groupFilter !== 'all') return groupFilter === group;
    return true;
  };

  const currency = overview?.currency ?? 'ETB';

  return (
    <div className="space-y-6">
      <div className="print:hidden">
        <PageHeader
          title={t.reports.pageTitle}
          subtitle={t.reports.pageSubtitle}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="md"
                leftIcon={<Printer className="h-4 w-4" />}
                onClick={() => window.print()}
              >
                {t.reports.printButton}
              </Button>
              <Button
                variant="outline"
                size="md"
                leftIcon={<FileText className="h-4 w-4 text-[#991B1B]" />}
                loading={exportingType === 'pdf'}
                onClick={() => void handleExport('pdf')}
              >
                {t.reports.exportPdfButton}
              </Button>
              <Button
                variant="primary"
                size="md"
                leftIcon={<FileSpreadsheet className="h-4 w-4" />}
                loading={exportingType === 'excel'}
                onClick={() => void handleExport('excel')}
              >
                {t.reports.exportExcelButton}
              </Button>
            </div>
          }
        />
      </div>

      {/* Print-Only Header */}
      {overview && (
        <div className="hidden print:block border-b-2 border-[#1B4332] pb-3 mb-4">
          <h1 className="text-xl font-bold text-[#132A1F]">
            {overview.farmName} — Official Analytics Report
          </h1>
          <p className="text-xs text-[#54625A]">
            {overview.farmLocation} • Generated: {overview.asOfDate} • Date
            Filter: {overview.filters.startDate ?? 'All Time'} to{' '}
            {overview.filters.endDate ?? overview.asOfDate} • Goat Scope:{' '}
            {overview.filters.goatLabel ?? 'Entire Herd'}
          </p>
        </div>
      )}

      {/* Filter Bar (Date range, Goat filter, Report Focus) */}
      <Card className="print:hidden">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="rep-start"
              className="mb-1 block text-[11px] font-semibold uppercase text-[#54625A]"
            >
              {t.reports.filters.startDate}
            </label>
            <input
              id="rep-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[38px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            />
          </div>

          <div>
            <label
              htmlFor="rep-end"
              className="mb-1 block text-[11px] font-semibold uppercase text-[#54625A]"
            >
              {t.reports.filters.endDate}
            </label>
            <input
              id="rep-end"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[38px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            />
          </div>

          <div>
            <label
              htmlFor="rep-goat"
              className="mb-1 block text-[11px] font-semibold uppercase text-[#54625A]"
            >
              {t.reports.filters.goat}
            </label>
            <select
              id="rep-goat"
              value={goatId}
              onChange={(e) => setGoatId(e.target.value)}
              className="min-h-[38px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="ALL">{t.reports.filters.allGoats}</option>
              {goats.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.tagNumber}
                  {g.name ? ` — ${g.name}` : ''} ({g.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="rep-focus"
              className="mb-1 block text-[11px] font-semibold uppercase text-[#54625A]"
            >
              {t.reports.filters.reportFocus}
            </label>
            <select
              id="rep-focus"
              value={focusedReport}
              onChange={(e) =>
                setFocusedReport(e.target.value as ReportKeyValue)
              }
              className="min-h-[38px] w-full rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="all">{t.reports.filters.allReports}</option>
              {(
                Object.keys(t.reports.titles) as Array<
                  Exclude<ReportKeyValue, 'all'>
                >
              ).map((key) => {
                if (
                  (key === 'monthlyExpenses' ||
                    key === 'annualFinancialPerformance') &&
                  overview &&
                  !overview.permissions.canViewFinance
                ) {
                  return null;
                }
                return (
                  <option key={key} value={key}>
                    {t.reports.titles[key]}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-end">
            <Button
              variant="outline"
              size="md"
              className="w-full"
              leftIcon={<Filter className="h-3.5 w-3.5" />}
              onClick={() => {
                setStartDate('');
                setEndDate('');
                setGoatId('ALL');
                setGroupFilter('all');
                setFocusedReport('all');
              }}
            >
              {t.reports.filters.reset}
            </Button>
          </div>
        </div>

        {/* Category Quick Pills */}
        <div className="mt-3 flex flex-wrap gap-2 border-t border-[#ECEFE8] pt-3">
          {(
            [
              { key: 'all', label: t.reports.groups.all },
              { key: 'herd', label: t.reports.groups.herd },
              { key: 'reproduction', label: t.reports.groups.reproduction },
              { key: 'healthGrowth', label: t.reports.groups.healthGrowth },
              ...(overview?.permissions.canViewFinance
                ? [{ key: 'financial' as const, label: t.reports.groups.financial }]
                : []),
            ] satisfies Array<{ key: ReportGroupKey; label: string }>
          ).map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => {
                setGroupFilter(g.key);
                setFocusedReport('all');
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                groupFilter === g.key && focusedReport === 'all'
                  ? 'bg-[#1B4332] text-white'
                  : 'border border-[#DCE2D7] bg-[#FAFBF9] text-[#3E4C43] hover:bg-[#EEF7F0]'
              }`}
            >
              {g.label}
            </button>
          ))}
        </div>
      </Card>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEE2E2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* Data Certainty & Quality Banner */}
      {overview && (
        <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1B4332]">
            <ShieldCheck className="h-4 w-4" />
            <span>{t.reports.certaintyBanner}</span>
          </div>
          <div className="flex flex-wrap gap-2 text-[11px]">
            <CertaintyPill
              kind="confirmed"
              label={`Confirmed DOB: ${overview.dataQualityOverview.confirmedDobCount}`}
            />
            <CertaintyPill
              kind="estimated"
              label={`Estimated DOB: ${overview.dataQualityOverview.estimatedDobCount}`}
            />
            <CertaintyPill
              kind="unknown"
              label={`Unknown DOB: ${overview.dataQualityOverview.unknownDobCount}`}
            />
            <CertaintyPill
              kind="unknown"
              label={`Unknown Sex: ${overview.dataQualityOverview.unknownSexCount}`}
            />
            <CertaintyPill
              kind="confirmed"
              label={`Scale/Tape Weights: ${overview.dataQualityOverview.measuredWeightRecordsCount}`}
            />
            <CertaintyPill
              kind="estimated"
              label={`Visual Weight Estimates: ${overview.dataQualityOverview.estimatedWeightRecordsCount}`}
            />
          </div>
        </div>
      )}

      {loading && (
        <div className="h-64 animate-pulse rounded-2xl border border-[#E2E6DC] bg-white" />
      )}

      {!loading && overview && (
        <div className="space-y-6">
          {/* 1. Total Herd Population */}
          {shouldShowReport('totalHerdPopulation', 'herd') && (
            <Card>
              <CardHeader
                title={t.reports.titles.totalHerdPopulation}
                subtitle={`Active on-farm goats: ${overview.reports.totalHerdPopulation.activeOnFarmTotal} • Off-farm historical: ${overview.reports.totalHerdPopulation.offFarmTotal} • Registered in filter period: ${overview.reports.totalHerdPopulation.registeredInDateRangeCount}`}
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-4">
                <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
                    Active On-Farm
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#1B4332]">
                    {overview.reports.totalHerdPopulation.activeOnFarmTotal}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#54625A]">
                    Off-Farm History
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#132A1F]">
                    {overview.reports.totalHerdPopulation.offFarmTotal}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE2D7] bg-white p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#54625A]">
                    Confirmed Breed
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#132A1F]">
                    {overview.reports.totalHerdPopulation.certainty.confirmedBreed}
                  </p>
                </div>
                <div className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3">
                  <p className="text-[11px] font-semibold uppercase text-[#4B5563]">
                    Unknown Breed
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[#4B5563]">
                    {overview.reports.totalHerdPopulation.certainty.unknownBreed}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Scope</th>
                        <th className="px-4 py-2.5 text-right">Goats</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.totalHerdPopulation.byStatus.map((s) => (
                        <tr key={s.status}>
                          <td className="px-4 py-2.5 font-semibold">{s.status}</td>
                          <td className="px-4 py-2.5">
                            {s.isOnFarm ? 'Active On-Farm' : 'Off-Farm'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold">
                            {s.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Pen / Group</th>
                        <th className="px-4 py-2.5 text-right">Active Goats</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.totalHerdPopulation.byPen.map((p) => (
                        <tr key={p.penName}>
                          <td className="px-4 py-2.5 font-medium">{p.penName}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold">
                            {p.count}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </Card>
          )}

          {/* Charts for Reports 2 & 3 */}
          {(shouldShowReport('populationBySex', 'herd') ||
            shouldShowReport('populationByAge', 'herd')) && (
            <HerdDemographicsCharts overview={overview} />
          )}

          {/* 2. Goat Population by Sex */}
          {shouldShowReport('populationBySex', 'herd') && (
            <Card>
              <CardHeader
                title={t.reports.titles.populationBySex}
                subtitle={`Confirmed sex: ${overview.reports.populationBySex.confirmedSexTotal} • Unknown sex: ${overview.reports.populationBySex.unknownSexTotal}`}
              />
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-2.5">Sex</th>
                      <th className="px-4 py-2.5 text-right">Active Herd</th>
                      <th className="px-4 py-2.5 text-right">Share (%)</th>
                      <th className="px-4 py-2.5 text-right">All-Time</th>
                      <th className="px-4 py-2.5">Certainty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.populationBySex.rows.map((r) => (
                      <tr key={r.sex}>
                        <td className="px-4 py-2.5 font-bold">{r.sex}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          {r.activeCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {r.sharePct}%
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {r.historicalTotalCount}
                        </td>
                        <td className="px-4 py-2.5">
                          <CertaintyPill
                            kind={r.certainty === 'CONFIRMED' ? 'confirmed' : 'unknown'}
                            label={r.certainty}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 3. Goat Population by Age */}
          {shouldShowReport('populationByAge', 'herd') && (
            <Card>
              <CardHeader
                title={t.reports.titles.populationByAge}
                subtitle="Explicitly separates confirmed birth dates from estimated ages and unknown birth dates."
              />
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-2.5">Age Bracket</th>
                      <th className="px-4 py-2.5 text-right">Active Count</th>
                      <th className="px-4 py-2.5 text-right">Share (%)</th>
                      <th className="px-4 py-2.5 text-right">Confirmed DOB</th>
                      <th className="px-4 py-2.5 text-right">Estimated DOB</th>
                      <th className="px-4 py-2.5 text-right">Unknown DOB</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.populationByAge.rows.map((r) => (
                      <tr key={r.bracket}>
                        <td className="px-4 py-2.5 font-semibold">{r.bracket}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          {r.activeCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {r.sharePct}%
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[#1B4332]">
                          {r.confirmedDobCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[#B45309]">
                          {r.estimatedDobCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[#4B5563]">
                          {r.unknownDobCount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 4. Birth History */}
          {shouldShowReport('birthHistory', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.birthHistory}
                subtitle={`Kiddings: ${overview.reports.birthHistory.totalKiddings} • Total Kids: ${overview.reports.birthHistory.totalKidsBorn} (Live: ${overview.reports.birthHistory.liveKidsCount}, Stillborn: ${overview.reports.birthHistory.stillbornCount}) • Known Birth Time: ${overview.reports.birthHistory.confirmedBirthTimeCount} / Unknown: ${overview.reports.birthHistory.unknownBirthTimeCount}`}
              />
              {overview.reports.birthHistory.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No birth records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Date / Time</th>
                        <th className="px-4 py-2.5">Mother</th>
                        <th className="px-4 py-2.5">Sire</th>
                        <th className="px-4 py-2.5">Type / Delivery</th>
                        <th className="px-4 py-2.5">Born / Live / Still</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.birthHistory.rows.map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-2.5">
                            {b.kiddingDate}{' '}
                            <span className="text-[#64746A]">
                              ({b.birthTime ?? 'Time unknown'})
                            </span>
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                            <Link to={`/goats/${b.motherId}`} className="hover:underline">
                              {b.motherTagNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5">
                            {b.fatherTagNumber ?? 'Unknown / External'}
                          </td>
                          <td className="px-4 py-2.5">
                            {b.birthType} • {b.deliveryType}
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            {b.totalKidsBorn} / {b.liveKidsCount} / {b.stillbornCount}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                b.certaintyLabel === 'CONFIRMED'
                                  ? 'confirmed'
                                  : 'estimated'
                              }
                              label={b.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 5. Death History */}
          {shouldShowReport('deathHistory', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.deathHistory}
                subtitle={`Total Deaths: ${overview.reports.deathHistory.totalDeaths} • Necropsy-Confirmed: ${overview.reports.deathHistory.necropsyConfirmedCount} • Clinical Assessment: ${overview.reports.deathHistory.clinicalUnconfirmedCount} • Unknown Cause: ${overview.reports.deathHistory.unknownCauseCount} • Est. Loss: ${formatEtb(overview.reports.deathHistory.totalEstimatedLossEtb, currency)}`}
              />
              {overview.reports.deathHistory.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No death records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Goat</th>
                        <th className="px-4 py-2.5">Cause</th>
                        <th className="px-4 py-2.5">Necropsy</th>
                        <th className="px-4 py-2.5 text-right">Est. Loss</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.deathHistory.rows.map((d) => (
                        <tr key={d.id}>
                          <td className="px-4 py-2.5">{d.deathDate}</td>
                          <td className="px-4 py-2.5 font-mono font-bold">
                            <Link to={`/goats/${d.goatId}`} className="hover:underline">
                              {d.tagNumber}
                            </Link>
                            {d.goatName ? ` (${d.goatName})` : ''}
                          </td>
                          <td className="px-4 py-2.5">
                            <strong>{d.causeCategory}</strong>
                            {d.causeDetail ? ` — ${d.causeDetail}` : ''}
                          </td>
                          <td className="px-4 py-2.5">
                            {d.necropsyPerformed ? 'Yes' : 'No'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {d.estimatedLossEtb !== null
                              ? formatEtb(d.estimatedLossEtb, currency)
                              : 'Unknown'}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                d.certaintyLabel === 'NECROPSY_CONFIRMED'
                                  ? 'confirmed'
                                  : d.certaintyLabel === 'CLINICAL_ASSESSMENT'
                                    ? 'estimated'
                                    : 'unknown'
                              }
                              label={d.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 6. Pregnancy History */}
          {shouldShowReport('pregnancyHistory', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.pregnancyHistory}
                subtitle={`Total Checks: ${overview.reports.pregnancyHistory.totalChecks} • Confirmed: ${overview.reports.pregnancyHistory.confirmedCount} • Suspected/Observation: ${overview.reports.pregnancyHistory.suspectedOrEstimatedCount} • Unknown Method: ${overview.reports.pregnancyHistory.unknownMethodCount}`}
              />
              {overview.reports.pregnancyHistory.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No pregnancy records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Check Date</th>
                        <th className="px-4 py-2.5">Doe</th>
                        <th className="px-4 py-2.5">Status</th>
                        <th className="px-4 py-2.5">Method</th>
                        <th className="px-4 py-2.5">Est. Due Date</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.pregnancyHistory.rows.map((p) => (
                        <tr key={p.id}>
                          <td className="px-4 py-2.5">{p.checkDate}</td>
                          <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                            <Link to={`/goats/${p.goatId}`} className="hover:underline">
                              {p.tagNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 font-semibold">{p.status}</td>
                          <td className="px-4 py-2.5">{p.confirmationMethod}</td>
                          <td className="px-4 py-2.5">
                            {p.expectedKiddingDate ?? 'Unknown'}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                p.certaintyLabel === 'CONFIRMED'
                                  ? 'confirmed'
                                  : p.certaintyLabel === 'ESTIMATED_OR_SUSPECTED'
                                    ? 'estimated'
                                    : 'unknown'
                              }
                              label={p.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 7. Pregnancy Losses */}
          {shouldShowReport('pregnancyLosses', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.pregnancyLosses}
                subtitle={`Loss Events: ${overview.reports.pregnancyLosses.totalLossEvents} • Miscarriages: ${overview.reports.pregnancyLosses.miscarriagesCount} • Stillbirths: ${overview.reports.pregnancyLosses.stillbirthsCount} • Neonatal Deaths: ${overview.reports.pregnancyLosses.neonatalDeathsCount}`}
              />
              {overview.reports.pregnancyLosses.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No pregnancy or perinatal loss events found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Event Date</th>
                        <th className="px-4 py-2.5">Loss Type</th>
                        <th className="px-4 py-2.5">Doe</th>
                        <th className="px-4 py-2.5 text-right">Count</th>
                        <th className="px-4 py-2.5">Notes / Cause</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.pregnancyLosses.rows.map((l) => (
                        <tr key={l.id}>
                          <td className="px-4 py-2.5">{l.eventDate}</td>
                          <td className="px-4 py-2.5 font-semibold">{l.lossType}</td>
                          <td className="px-4 py-2.5 font-mono font-bold">
                            <Link to={`/goats/${l.goatId}`} className="hover:underline">
                              {l.tagNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-[#991B1B]">
                            {l.kidsLostCount}
                          </td>
                          <td className="px-4 py-2.5">
                            {l.notes ?? 'Cause unspecified'}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                l.certaintyLabel === 'CONFIRMED_RECORD'
                                  ? 'confirmed'
                                  : 'unknown'
                              }
                              label={l.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 8. Mother Reproductive Performance */}
          {shouldShowReport('motherReproductivePerformance', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.motherReproductivePerformance}
                subtitle={`Mothers Evaluated: ${overview.reports.motherReproductivePerformance.mothersEvaluatedCount} • Avg Live Kids/Birth: ${overview.reports.motherReproductivePerformance.averageLiveKidsPerBirth} • Overall Live Birth Rate: ${overview.reports.motherReproductivePerformance.overallBirthSuccessRatePct}%`}
              />
              {overview.reports.motherReproductivePerformance.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No maternal reproductive records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Doe</th>
                        <th className="px-4 py-2.5">Age Certainty</th>
                        <th className="px-4 py-2.5 text-right">Pregnancies</th>
                        <th className="px-4 py-2.5 text-right">Births</th>
                        <th className="px-4 py-2.5 text-right">
                          Kids (Born / Live / Surviving)
                        </th>
                        <th className="px-4 py-2.5 text-right">Avg Litter</th>
                        <th className="px-4 py-2.5 text-right">Live Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.motherReproductivePerformance.rows.map(
                        (m) => (
                          <tr key={m.goatId}>
                            <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                              <Link to={`/goats/${m.goatId}`} className="hover:underline">
                                {m.tagNumber}
                              </Link>
                              {m.name ? ` (${m.name})` : ''}
                            </td>
                            <td className="px-4 py-2.5">
                              <CertaintyPill
                                kind={
                                  m.ageCertainty === 'CONFIRMED'
                                    ? 'confirmed'
                                    : m.ageCertainty === 'ESTIMATED'
                                      ? 'estimated'
                                      : 'unknown'
                                }
                                label={m.ageCertainty}
                              />
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {m.totalPregnancies} ({m.confirmedPregnancies} conf.)
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {m.totalBirths}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {m.totalKidsBorn} / {m.liveKidsBorn} / {m.survivingKids}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                              {m.avgLitterSize}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold">
                              {m.liveRatePct !== null ? `${m.liveRatePct}%` : 'N/A'}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 9. Kid Survival Rate */}
          {shouldShowReport('kidSurvivalRate', 'reproduction') && (
            <Card>
              <CardHeader
                title={t.reports.titles.kidSurvivalRate}
                subtitle={`Total Kids Born: ${overview.reports.kidSurvivalRate.totalKidsBorn} • Birth Survival: ${overview.reports.kidSurvivalRate.birthSurvivalRatePct}% • Confirmed Overall Survival: ${overview.reports.kidSurvivalRate.overallConfirmedSurvivalRatePct}% • Unlinked Field Records: ${overview.reports.kidSurvivalRate.unlinkedOutcomeCount}`}
              />
              <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3 text-xs">
                  <p className="font-semibold uppercase text-[#2D6A4F]">
                    Birth Survival Rate
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1B4332]">
                    {overview.reports.kidSurvivalRate.birthSurvivalRatePct}%
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE2D7] bg-white p-3 text-xs">
                  <p className="font-semibold uppercase text-[#54625A]">
                    Overall Survival Rate
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#132A1F]">
                    {overview.reports.kidSurvivalRate.overallConfirmedSurvivalRatePct}%
                  </p>
                </div>
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs">
                  <p className="font-semibold uppercase text-[#991B1B]">
                    Stillborn + Neonatal
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#991B1B]">
                    {overview.reports.kidSurvivalRate.stillbornCount +
                      overview.reports.kidSurvivalRate.diedNeonatalCount}
                  </p>
                </div>
                <div className="rounded-xl border border-[#DCE2D7] bg-white p-3 text-xs">
                  <p className="font-semibold uppercase text-[#54625A]">
                    Currently Surviving
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold text-[#1B4332]">
                    {overview.reports.kidSurvivalRate.currentlySurvivingCount}
                  </p>
                </div>
              </div>

              {overview.reports.kidSurvivalRate.rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Kidding Date</th>
                        <th className="px-4 py-2.5">Mother</th>
                        <th className="px-4 py-2.5">Kid Tag</th>
                        <th className="px-4 py-2.5">Birth Weight</th>
                        <th className="px-4 py-2.5">Outcome</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.kidSurvivalRate.rows.map((k) => (
                        <tr key={k.id}>
                          <td className="px-4 py-2.5">{k.kiddingDate}</td>
                          <td className="px-4 py-2.5 font-mono">
                            {k.motherTagNumber}
                          </td>
                          <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                            {k.kidGoatId ? (
                              <Link to={`/goats/${k.kidGoatId}`} className="hover:underline">
                                {k.kidTagNumber}
                              </Link>
                            ) : (
                              k.kidTagNumber
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono">
                            {k.birthWeightKg !== null
                              ? `${k.birthWeightKg} kg`
                              : 'Unknown'}
                          </td>
                          <td className="px-4 py-2.5 font-semibold">
                            {k.currentOutcome}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                k.certaintyLabel === 'CONFIRMED_LINKED'
                                  ? 'confirmed'
                                  : 'estimated'
                              }
                              label={k.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 10. Vaccination History */}
          {(shouldShowReport('kidSurvivalRate', 'reproduction') ||
            shouldShowReport('diseaseHistory', 'healthGrowth') ||
            shouldShowReport('vaccinationHistory', 'healthGrowth')) && (
            <ReproductionHealthCharts overview={overview} />
          )}

          {shouldShowReport('vaccinationHistory', 'healthGrowth') && (
            <Card>
              <CardHeader
                title={t.reports.titles.vaccinationHistory}
                subtitle={`Total Doses: ${overview.reports.vaccinationHistory.totalDoses} • Goats Vaccinated: ${overview.reports.vaccinationHistory.uniqueGoatsVaccinated} • Overdue Boosters: ${overview.reports.vaccinationHistory.overdueBoostersCount} • Recorded Cost: ${formatEtb(overview.reports.vaccinationHistory.totalRecordedCostEtb, currency)} (${overview.reports.vaccinationHistory.unpricedDosesCount} unpriced)`}
              />
              {overview.reports.vaccinationHistory.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No vaccination records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Goat</th>
                        <th className="px-4 py-2.5">Vaccine / Target</th>
                        <th className="px-4 py-2.5">Next Due</th>
                        <th className="px-4 py-2.5 text-right">Recorded Cost</th>
                        <th className="px-4 py-2.5">Schedule Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.vaccinationHistory.rows.map((v) => (
                        <tr key={v.id}>
                          <td className="px-4 py-2.5">{v.administeredDate}</td>
                          <td className="px-4 py-2.5 font-mono font-bold">
                            <Link to={`/goats/${v.goatId}`} className="hover:underline">
                              {v.tagNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5">
                            <strong>{v.vaccineName}</strong> ({v.diseaseTarget})
                          </td>
                          <td className="px-4 py-2.5">
                            {v.nextDueDate ?? 'Not scheduled'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {v.costEtb !== null
                              ? formatEtb(v.costEtb, currency)
                              : 'Unpriced'}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                v.scheduleCertainty === 'PROTOCOL_SCHEDULED'
                                  ? 'confirmed'
                                  : 'estimated'
                              }
                              label={v.scheduleCertainty}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 11. Disease History */}
          {shouldShowReport('diseaseHistory', 'healthGrowth') && (
            <Card>
              <CardHeader
                title={t.reports.titles.diseaseHistory}
                subtitle={`Cases: ${overview.reports.diseaseHistory.totalCases} • Vet-Confirmed Diagnosis: ${overview.reports.diseaseHistory.vetConfirmedDiagnosisCount} • Presumptive/Undiagnosed: ${overview.reports.diseaseHistory.presumptiveOrUndiagnosedCount} • Quarantine: ${overview.reports.diseaseHistory.quarantinedCasesCount}`}
              />
              {overview.reports.diseaseHistory.rows.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No clinical health or disease records found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Date</th>
                        <th className="px-4 py-2.5">Goat</th>
                        <th className="px-4 py-2.5">Diagnosis / Symptoms</th>
                        <th className="px-4 py-2.5">Severity / Status</th>
                        <th className="px-4 py-2.5">Certainty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.diseaseHistory.rows.map((h) => (
                        <tr key={h.id}>
                          <td className="px-4 py-2.5">{h.recordedAt}</td>
                          <td className="px-4 py-2.5 font-mono font-bold">
                            <Link to={`/goats/${h.goatId}`} className="hover:underline">
                              {h.tagNumber}
                            </Link>
                          </td>
                          <td className="px-4 py-2.5">
                            <strong>{h.diagnosis ?? 'Undiagnosed'}</strong> —{' '}
                            {h.symptomSummary}
                          </td>
                          <td className="px-4 py-2.5">
                            {h.severity} • {h.status}
                          </td>
                          <td className="px-4 py-2.5">
                            <CertaintyPill
                              kind={
                                h.certaintyLabel === 'VET_CONFIRMED'
                                  ? 'confirmed'
                                  : 'estimated'
                              }
                              label={h.certaintyLabel}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* 12. Weight Development */}
          {shouldShowReport('weightDevelopment', 'healthGrowth') && (
            <Card>
              <CardHeader
                title={t.reports.titles.weightDevelopment}
                subtitle={`Measurements: ${overview.reports.weightDevelopment.totalMeasurements} (Scale/Tape: ${overview.reports.weightDevelopment.measuredScaleOrTapeCount}, Visual Estimates: ${overview.reports.weightDevelopment.estimatedMethodCount}) • Avg ADG: ${overview.reports.weightDevelopment.averageDailyGainGrams ?? 'N/A'} g/day`}
              />
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-2.5">Goat</th>
                      <th className="px-4 py-2.5 text-right">Initial (kg)</th>
                      <th className="px-4 py-2.5 text-right">Latest (kg)</th>
                      <th className="px-4 py-2.5 text-right">Total Gain</th>
                      <th className="px-4 py-2.5 text-right">ADG (g/d)</th>
                      <th className="px-4 py-2.5">Trend</th>
                      <th className="px-4 py-2.5">Certainty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.reports.weightDevelopment.individualRows.map((w) => (
                      <tr key={w.goatId}>
                        <td className="px-4 py-2.5 font-mono font-bold text-[#1B4332]">
                          <Link to={`/goats/${w.goatId}`} className="hover:underline">
                            {w.tagNumber}
                          </Link>
                          {w.name ? ` (${w.name})` : ''}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {w.initialWeightKg !== null
                            ? `${w.initialWeightKg} kg`
                            : 'Unknown'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          {w.latestWeightKg !== null
                            ? `${w.latestWeightKg} kg`
                            : 'Unknown'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {w.totalGainKg !== null
                            ? `${w.totalGainKg >= 0 ? '+' : ''}${w.totalGainKg} kg`
                            : 'N/A'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono">
                          {w.overallAdgGramsPerDay !== null
                            ? `${w.overallAdgGramsPerDay} g/d`
                            : 'N/A'}
                        </td>
                        <td className="px-4 py-2.5 font-semibold">{w.trend}</td>
                        <td className="px-4 py-2.5">
                          <CertaintyPill
                            kind={
                              w.certaintyLabel === 'MEASURED'
                                ? 'confirmed'
                                : w.certaintyLabel === 'INCLUDES_ESTIMATED'
                                  ? 'estimated'
                                  : 'unknown'
                            }
                            label={w.certaintyLabel}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {/* 13. Feeding Expenses */}
          {shouldShowReport('feedingExpenses', 'healthGrowth') && (
            <Card>
              <CardHeader
                title={t.reports.titles.feedingExpenses}
                subtitle={`Logs: ${overview.reports.feedingExpenses.totalFeedingLogs} (Recorded Cost: ${overview.reports.feedingExpenses.logsWithRecordedCost}, Unpriced: ${overview.reports.feedingExpenses.unpricedLogsCount}) • Feed Log Cost: ${formatEtb(overview.reports.feedingExpenses.totalFeedingLogCostEtb, currency)} + Standalone Feed Tx: ${formatEtb(overview.reports.feedingExpenses.standaloneFeedTransactionsEtb, currency)} = ${formatEtb(overview.reports.feedingExpenses.combinedActualFeedExpenseEtb, currency)}`}
              />
              {overview.reports.feedingExpenses.byFeedType.length === 0 ? (
                <p className="text-xs text-[#64746A]">
                  No feeding logs found for the selected filters.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                      <tr>
                        <th className="px-4 py-2.5">Feed / Water Type</th>
                        <th className="px-4 py-2.5 text-right">Entries</th>
                        <th className="px-4 py-2.5">Quantity Summary</th>
                        <th className="px-4 py-2.5 text-right">Recorded Cost</th>
                        <th className="px-4 py-2.5 text-right">Unpriced Logs</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEFE8]">
                      {overview.reports.feedingExpenses.byFeedType.map((ft) => (
                        <tr key={ft.feedType}>
                          <td className="px-4 py-2.5 font-semibold">{ft.feedType}</td>
                          <td className="px-4 py-2.5 text-right font-mono">
                            {ft.entriesCount}
                          </td>
                          <td className="px-4 py-2.5">{ft.unitSummary}</td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-[#1B4332]">
                            {formatEtb(ft.recordedCostEtb, currency)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-[#64746A]">
                            {ft.unpricedCount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* Charts for Reports 14 & 15 */}
          {overview.permissions.canViewFinance &&
            (shouldShowReport('monthlyExpenses', 'financial') ||
              shouldShowReport('annualFinancialPerformance', 'financial')) && (
              <FinancialMonthlyAnnualChart overview={overview} />
            )}

          {/* 14. Monthly Expenses */}
          {overview.permissions.canViewFinance &&
            overview.reports.monthlyExpenses &&
            shouldShowReport('monthlyExpenses', 'financial') && (
              <Card>
                <CardHeader
                  title={t.reports.titles.monthlyExpenses}
                  subtitle={`Operating Cash Expenses: ${formatEtb(overview.reports.monthlyExpenses.totalCashExpensesEtb, currency)} • Capital Investments: ${formatEtb(overview.reports.monthlyExpenses.totalInvestmentsEtb, currency)}`}
                />
                {overview.reports.monthlyExpenses.byMonth.length === 0 ? (
                  <p className="text-xs text-[#64746A]">
                    No monthly expense transactions found for the selected filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                        <tr>
                          <th className="px-4 py-2.5">Month</th>
                          <th className="px-4 py-2.5 text-right">
                            Operating Cash Expenses
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            Capital Investments
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            Total Outflows
                          </th>
                          <th className="px-4 py-2.5 text-right">Entries</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEFE8]">
                        {overview.reports.monthlyExpenses.byMonth.map((m) => (
                          <tr key={m.month}>
                            <td className="px-4 py-2.5 font-mono font-bold">
                              {m.month}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-[#92400E]">
                              {formatEtb(m.cashExpensesEtb, currency)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono text-[#0369A1]">
                              {formatEtb(m.investmentsEtb, currency)}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold">
                              {formatEtb(m.totalOutflowsEtb, currency)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {m.transactionCount}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}

          {/* 15. Annual Financial Performance */}
          {overview.permissions.canViewFinance &&
            overview.reports.annualFinancialPerformance &&
            shouldShowReport('annualFinancialPerformance', 'financial') && (
              <Card>
                <CardHeader
                  title={t.reports.titles.annualFinancialPerformance}
                  subtitle={`Actual Income: ${formatEtb(overview.reports.annualFinancialPerformance.totalIncomeEtb, currency)} • Operating P&L: ${formatEtb(overview.reports.annualFinancialPerformance.operatingProfitLossEtb, currency)} (${overview.reports.annualFinancialPerformance.operatingStatus})`}
                />
                {overview.reports.annualFinancialPerformance.years.length === 0 ? (
                  <p className="text-xs text-[#64746A]">
                    No annual financial transactions found for the selected filters.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                        <tr>
                          <th className="px-4 py-2.5">Year</th>
                          <th className="px-4 py-2.5 text-right">Income</th>
                          <th className="px-4 py-2.5 text-right">
                            Cash Expenses
                          </th>
                          <th className="px-4 py-2.5 text-right">Investments</th>
                          <th className="px-4 py-2.5 text-right">
                            Operating P&amp;L
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            Net Cash Flow
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEFE8]">
                        {overview.reports.annualFinancialPerformance.years.map(
                          (yr) => (
                            <tr key={yr.year}>
                              <td className="px-4 py-2.5 font-mono font-bold">
                                {yr.year}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-[#1B4332]">
                                {formatEtb(yr.incomeEtb, currency)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-[#92400E]">
                                {formatEtb(yr.cashExpensesEtb, currency)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono text-[#0369A1]">
                                {formatEtb(yr.investmentsEtb, currency)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right font-mono font-bold ${
                                  yr.operatingProfitLossEtb >= 0
                                    ? 'text-[#1B4332]'
                                    : 'text-[#991B1B]'
                                }`}
                              >
                                {yr.operatingProfitLossEtb >= 0 ? '+' : ''}
                                {formatEtb(yr.operatingProfitLossEtb, currency)}
                              </td>
                              <td className="px-4 py-2.5 text-right font-mono font-semibold">
                                {yr.netCashFlowEtb >= 0 ? '+' : ''}
                                {formatEtb(yr.netCashFlowEtb, currency)}
                              </td>
                            </tr>
                          )
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )}
        </div>
      )}
    </div>
  );
}
