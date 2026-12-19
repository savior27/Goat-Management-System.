import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  Calendar,
  Download,
  FileText,
  Paperclip,
  Plus,
  Receipt,
  Scale,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useI18n } from '../../i18n';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type {
  FinanceOverviewResponse,
  FinanceTransactionItem,
} from '../../types/finance';
import type { GoatListResponse, GoatSummary } from '../../types/goats';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { FinanceCharts } from './FinanceCharts';
import {
  AttachReceiptModal,
  ReceiptPreviewModal,
  RecordTransactionModal,
} from './TransactionModal';

type FinanceTabKey = 'transactions' | 'charts' | 'reports' | 'valuation';

function formatEtb(amount: number, currency = 'ETB'): string {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)} ${currency}`;
}

export function FinancePage() {
  const { t } = useI18n();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission('finance:write');

  const [activeTab, setActiveTab] = useState<FinanceTabKey>('transactions');
  const [overview, setOverview] = useState<FinanceOverviewResponse | null>(null);
  const [goats, setGoats] = useState<GoatSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [yearFilter, setYearFilter] = useState('');
  const [monthFilter, setMonthFilter] = useState('');
  const [receiptFilter, setReceiptFilter] = useState('ALL');
  const [liveWeightRate, setLiveWeightRate] = useState('220');

  // Modals & valuation editing
  const [recordOpen, setRecordOpen] = useState(false);
  const [attachTarget, setAttachTarget] =
    useState<FinanceTransactionItem | null>(null);
  const [previewTarget, setPreviewTarget] =
    useState<FinanceTransactionItem | null>(null);
  const [editingGoatId, setEditingGoatId] = useState<string | null>(null);
  const [customValuationInput, setCustomValuationInput] = useState('');
  const [savingValuation, setSavingValuation] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (typeFilter !== 'ALL') qs.set('type', typeFilter);
      if (categoryFilter !== 'ALL') qs.set('category', categoryFilter);
      if (classFilter !== 'ALL') qs.set('classification', classFilter);
      if (yearFilter) qs.set('year', yearFilter);
      if (monthFilter) qs.set('month', monthFilter);
      if (receiptFilter !== 'ALL') qs.set('hasReceipt', receiptFilter);
      const parsedRate = Number(liveWeightRate);
      if (Number.isFinite(parsedRate) && parsedRate > 0) {
        qs.set('liveWeightRateEtbPerKg', String(parsedRate));
      }

      const [finRes, goatsRes] = await Promise.all([
        apiRequest<FinanceOverviewResponse>(`/finance?${qs.toString()}`),
        apiRequest<GoatListResponse>('/goats?pageSize=200&includeArchived=true'),
      ]);
      setOverview(finRes);
      setGoats(goatsRes.items);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to load farm financial ledger.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    search,
    typeFilter,
    categoryFilter,
    classFilter,
    yearFilter,
    monthFilter,
    receiptFilter,
    liveWeightRate,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveValuation = async (goatId: string, clearCustom = false) => {
    setSavingValuation(true);
    setErrorMsg(null);
    try {
      const val =
        clearCustom || customValuationInput.trim() === ''
          ? null
          : Number(customValuationInput);
      await apiRequest(`/finance/livestock-valuation/${goatId}`, {
        method: 'PATCH',
        body: { estimatedValueEtb: val },
      });
      setEditingGoatId(null);
      setCustomValuationInput('');
      await loadData();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Failed to update livestock valuation.'
      );
    } finally {
      setSavingValuation(false);
    }
  };

  const handleExportCsv = () => {
    if (!overview) return;
    const headers = [
      'Date',
      'Type',
      'Classification',
      'Category',
      'Amount_ETB',
      'PaymentMethod',
      'GoatTag',
      'Counterparty',
      'Reference',
      'Description',
      'Source',
      'ReceiptAttached',
    ];
    const escapeCsv = (val: unknown) => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const lines = [
      headers.join(','),
      ...overview.transactions.map((tx) =>
        [
          tx.transactionDate,
          tx.type,
          tx.classification,
          tx.category,
          tx.amountEtb.toFixed(2),
          tx.paymentMethod,
          tx.goatTagNumber ?? '',
          tx.counterparty ?? '',
          tx.referenceNumber ?? '',
          tx.description,
          tx.linkedSourceType,
          tx.receiptUrl ? 'YES' : 'NO',
        ]
          .map(escapeCsv)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `agfms-finance-ledger-${overview.asOfDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getCategoryLabel = (cat: string) =>
    t.finance.categories[cat as keyof typeof t.finance.categories] ?? cat;

  const currency = overview?.currency ?? 'ETB';

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.finance.pageTitle}
        subtitle={t.finance.pageSubtitle}
        actions={
          <div className="flex flex-wrap gap-2">
            {overview && overview.transactions.length > 0 && (
              <Button
                variant="outline"
                size="md"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={handleExportCsv}
              >
                Export CSV
              </Button>
            )}
            {canWrite && (
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
                onClick={() => setRecordOpen(true)}
              >
                {t.finance.recordButton}
              </Button>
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

      {/* Top Financial KPIs — Strictly Actual Recorded Transactions */}
      {overview && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-2xl border border-[#C5E3CB] bg-[#EEF7F0] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
                {t.finance.stats.totalIncome}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#1B4332]">
                {formatEtb(overview.summary.totalIncomeEtb, currency)}
              </p>
            </div>

            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#92400E]">
                {t.finance.stats.cashExpenses}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#92400E]">
                {formatEtb(overview.summary.cashExpensesEtb, currency)}
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 ${
                overview.summary.operatingProfitLossEtb >= 0
                  ? 'border-[#B7DFC3] bg-white'
                  : 'border-[#FECACA] bg-[#FEF2F2]'
              }`}
            >
              <p className="text-[11px] font-semibold uppercase text-[#54625A]">
                {t.finance.stats.operatingProfitLoss}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-bold ${
                  overview.summary.operatingProfitLossEtb >= 0
                    ? 'text-[#1B4332]'
                    : 'text-[#991B1B]'
                }`}
              >
                {overview.summary.operatingProfitLossEtb >= 0 ? '+' : ''}
                {formatEtb(overview.summary.operatingProfitLossEtb, currency)}
              </p>
              <span className="mt-1 inline-block rounded-full bg-[#F6F7F4] px-2 py-0.5 text-[10px] font-bold text-[#3E4C43]">
                {overview.summary.operatingStatus}
              </span>
            </div>

            <div className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4">
              <p className="text-[11px] font-semibold uppercase text-[#1E40AF]">
                {t.finance.stats.investments}
              </p>
              <p className="mt-1 font-mono text-xl font-bold text-[#1E3A8A]">
                {formatEtb(overview.summary.investmentsEtb, currency)}
              </p>
              <p className="mt-0.5 text-[10px] text-[#1E40AF]">
                Purchases, Construction &amp; Equipment
              </p>
            </div>

            <div className="rounded-2xl border border-[#DCE2D7] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase text-[#54625A]">
                {t.finance.stats.netCashFlow}
              </p>
              <p
                className={`mt-1 font-mono text-xl font-bold ${
                  overview.summary.netCashFlowAfterInvestmentsEtb >= 0
                    ? 'text-[#132A1F]'
                    : 'text-[#991B1B]'
                }`}
              >
                {overview.summary.netCashFlowAfterInvestmentsEtb >= 0 ? '+' : ''}
                {formatEtb(
                  overview.summary.netCashFlowAfterInvestmentsEtb,
                  currency
                )}
              </p>
              <p className="mt-0.5 text-[10px] text-[#64746A]">
                {overview.summary.deduplicatedSourceCount} deduplicated entries •{' '}
                {overview.summary.receiptsAttachedCount} receipts
              </p>
            </div>
          </div>

          {/* Separate Non-Cash Biological Asset Valuation Callout */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#DCE2D7] bg-[#FAFBF9] p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#2D6A4F]" />
                <span className="text-xs font-bold uppercase tracking-wider text-[#132A1F]">
                  {t.finance.stats.livestockValue}
                </span>
                <span className="rounded-full border border-[#DCE2D7] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#54625A]">
                  Non-Cash Estimate
                </span>
              </div>
              <p className="text-xs text-[#54625A]">
                {t.finance.nonCashDisclaimer} ({overview.livestockValuation.activeHerdCount}{' '}
                active animals • {overview.livestockValuation.weighedActiveCount}{' '}
                valued @ {overview.livestockValuation.liveWeightRateEtbPerKg}{' '}
                {currency}/kg or custom appraisal;{' '}
                {overview.livestockValuation.unweighedCount} unweighed)
              </p>
            </div>
            <div className="flex items-center gap-3">
              <p className="font-mono text-xl font-bold text-[#1B4332]">
                {formatEtb(
                  overview.livestockValuation.totalEstimatedValueEtb,
                  currency
                )}
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setActiveTab('valuation')}
              >
                Inspect Herd Value
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Module Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#DCE2D7] pb-2">
        {(
          [
            {
              key: 'transactions',
              label: t.finance.tabs.transactions,
              icon: Receipt,
            },
            { key: 'charts', label: t.finance.tabs.charts, icon: BarChart3 },
            {
              key: 'reports',
              label: t.finance.tabs.reports,
              icon: Calendar,
            },
            {
              key: 'valuation',
              label: t.finance.tabs.valuation,
              icon: ShieldCheck,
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

      {/* Tab 1: Transactions Ledger, Search, Categories & Receipts */}
      {!loading && overview && activeTab === 'transactions' && (
        <Card>
          <CardHeader
            title="Recorded Financial Ledger"
            subtitle={`Showing ${overview.filteredSummary.transactionCount} transactions • Income ${formatEtb(overview.filteredSummary.totalIncomeEtb, currency)} • Cash Expenses ${formatEtb(overview.filteredSummary.cashExpensesEtb, currency)} • Investments ${formatEtb(overview.filteredSummary.investmentsEtb, currency)}`}
          />

          {/* Search & Filter Toolbar */}
          <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
            <div className="relative lg:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#64746A]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search description, counterparty, goat, ref..."
                aria-label="Search financial transactions"
                className="min-h-[38px] w-full rounded-xl border border-[#CFD7CA] bg-white pl-9 pr-3 text-xs text-[#132A1F]"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="Filter by transaction type"
              className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="ALL">All Types</option>
              <option value="INCOME">Income Only</option>
              <option value="EXPENSE">Expenses &amp; Investments</option>
            </select>

            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              aria-label="Filter by classification"
              className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="ALL">All Classifications</option>
              <option value="OPERATING_INCOME">
                {t.finance.classifications.OPERATING_INCOME}
              </option>
              <option value="CASH_EXPENSE">
                {t.finance.classifications.CASH_EXPENSE}
              </option>
              <option value="INVESTMENT">
                {t.finance.classifications.INVESTMENT}
              </option>
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="ALL">All Categories</option>
              {Object.keys(t.finance.categories).map((cat) => (
                <option key={cat} value={cat}>
                  {getCategoryLabel(cat)}
                </option>
              ))}
            </select>

            <select
              value={receiptFilter}
              onChange={(e) => setReceiptFilter(e.target.value)}
              aria-label="Filter by receipt status"
              className="min-h-[38px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
            >
              <option value="ALL">All Receipts</option>
              <option value="YES">Receipt Attached</option>
              <option value="NO">Missing Receipt</option>
            </select>
          </div>

          {/* Month/Year secondary filters */}
          <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setMonthFilter('');
              }}
              aria-label="Filter by year"
              className="min-h-[34px] rounded-lg border border-[#CFD7CA] bg-white px-2.5 text-xs text-[#132A1F]"
            >
              <option value="">All Years</option>
              {overview.availableYears.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              aria-label="Filter by month"
              className="min-h-[34px] rounded-lg border border-[#CFD7CA] bg-white px-2.5 text-xs text-[#132A1F]"
            />
            {(search ||
              typeFilter !== 'ALL' ||
              categoryFilter !== 'ALL' ||
              classFilter !== 'ALL' ||
              yearFilter ||
              monthFilter ||
              receiptFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTypeFilter('ALL');
                  setCategoryFilter('ALL');
                  setClassFilter('ALL');
                  setYearFilter('');
                  setMonthFilter('');
                  setReceiptFilter('ALL');
                }}
                className="text-xs font-semibold text-[#1B4332] hover:underline"
              >
                Reset Filters
              </button>
            )}
          </div>

          {overview.transactions.length === 0 ? (
            <EmptyState
              icon={<Wallet className="h-6 w-6" />}
              title="No matching financial transactions found."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Classification / Category</th>
                    <th className="px-4 py-3">Description &amp; Party</th>
                    <th className="px-4 py-3">Payment / Goat</th>
                    <th className="px-4 py-3 text-right">Amount ({currency})</th>
                    <th className="px-4 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#ECEFE8]">
                  {overview.transactions.map((tx) => {
                    const isInc = tx.type === 'INCOME';
                    const isInv = tx.classification === 'INVESTMENT';
                    return (
                      <tr key={tx.id} className="hover:bg-[#FAFBF9]">
                        <td className="px-4 py-3 font-medium whitespace-nowrap">
                          {tx.transactionDate}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              isInc
                                ? 'bg-[#EEF7F0] text-[#1B4332]'
                                : isInv
                                  ? 'bg-[#E0F2FE] text-[#0369A1]'
                                  : 'bg-[#FEF3C7] text-[#92400E]'
                            }`}
                          >
                            {t.finance.classifications[tx.classification]}
                          </span>
                          <p className="mt-1 font-semibold text-[#132A1F]">
                            {getCategoryLabel(tx.category)}
                          </p>
                        </td>
                        <td className="px-4 py-3 max-w-sm">
                          <p className="font-medium text-[#132A1F]">
                            {tx.description}
                          </p>
                          {(tx.counterparty || tx.referenceNumber) && (
                            <p className="mt-0.5 text-[11px] text-[#54625A]">
                              {[
                                tx.counterparty,
                                tx.referenceNumber
                                  ? `Ref: ${tx.referenceNumber}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' • ')}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[#54625A]">
                          <p>{tx.paymentMethod}</p>
                          {tx.goatId ? (
                            <Link
                              to={`/goats/${tx.goatId}`}
                              className="font-mono font-bold text-[#1B4332] hover:underline"
                            >
                              {tx.goatTagNumber}
                              {tx.goatName ? ` (${tx.goatName})` : ''}
                            </Link>
                          ) : (
                            <span className="text-[11px]">
                              {tx.linkedSourceType}
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-bold whitespace-nowrap ${
                            isInc
                              ? 'text-[#1B4332]'
                              : isInv
                                ? 'text-[#0369A1]'
                                : 'text-[#92400E]'
                          }`}
                        >
                          {isInc ? '+' : '-'}
                          {tx.amountEtb.toLocaleString('en-US', {
                            minimumFractionDigits: 2,
                            maximumFractionDigits: 2,
                          })}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {tx.receiptUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewTarget(tx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#B7DFC3] bg-[#EEF7F0] px-2 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#DCF0E2]"
                              >
                                <FileText className="h-3 w-3" />
                                View
                              </button>
                            )}
                            {canWrite && (
                              <button
                                type="button"
                                onClick={() => setAttachTarget(tx)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#CFD7CA] bg-white px-2 py-1 text-[11px] font-semibold text-[#3E4C43] hover:bg-[#F6F7F4]"
                              >
                                <Paperclip className="h-3 w-3" />
                                {tx.receiptUrl ? 'Replace' : 'Attach'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Tab 2: Charts & Profit / Loss Statement */}
      {!loading && overview && activeTab === 'charts' && (
        <div className="space-y-6">
          <FinanceCharts
            monthlyReports={overview.monthlyReports}
            incomeByCategory={overview.incomeByCategory}
            expensesByCategory={overview.expensesByCategory}
            currency={currency}
          />

          {/* Profit and Loss Statement Card */}
          <Card>
            <CardHeader
              title="Profit & Loss Statement (Actual Recorded Transactions)"
              subtitle="Operating Profit & Loss isolates farm revenue and operating cash expenses from capital investments and non-cash herd estimates."
            />
            <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
              <table className="w-full border-collapse text-left text-xs">
                <tbody className="divide-y divide-[#ECEFE8]">
                  <tr className="bg-[#EEF7F0] font-bold text-[#1B4332]">
                    <td className="px-4 py-3">1. Total Farm Income</td>
                    <td className="px-4 py-3 text-right font-mono">
                      {formatEtb(overview.filteredSummary.totalIncomeEtb, currency)}
                    </td>
                  </tr>
                  {overview.incomeByCategory.map((row) => (
                    <tr key={`pl-inc-${row.category}`}>
                      <td className="px-6 py-2 text-[#54625A]">
                        • {getCategoryLabel(row.category)} ({row.count})
                      </td>
                      <td className="px-4 py-2 text-right font-mono">
                        {formatEtb(row.totalEtb, currency)}
                      </td>
                    </tr>
                  ))}

                  <tr className="bg-[#FFFBEB] font-bold text-[#92400E]">
                    <td className="px-4 py-3">
                      2. Operating Cash Expenses (Feed, Vet, Medicine, Labor, Transport)
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      -{formatEtb(overview.filteredSummary.cashExpensesEtb, currency)}
                    </td>
                  </tr>
                  {overview.expensesByCategory
                    .filter((e) => e.classification === 'CASH_EXPENSE')
                    .map((row) => (
                      <tr key={`pl-exp-${row.category}`}>
                        <td className="px-6 py-2 text-[#54625A]">
                          • {getCategoryLabel(row.category)} ({row.count})
                        </td>
                        <td className="px-4 py-2 text-right font-mono">
                          -{formatEtb(row.totalEtb, currency)}
                        </td>
                      </tr>
                    ))}

                  <tr className="bg-[#F6F7F4] font-bold text-[#132A1F]">
                    <td className="px-4 py-3">
                      Operating Profit / Loss (Income − Operating Expenses)
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono text-sm ${
                        overview.filteredSummary.operatingProfitLossEtb >= 0
                          ? 'text-[#1B4332]'
                          : 'text-[#991B1B]'
                      }`}
                    >
                      {overview.filteredSummary.operatingProfitLossEtb >= 0
                        ? '+'
                        : ''}
                      {formatEtb(
                        overview.filteredSummary.operatingProfitLossEtb,
                        currency
                      )}
                    </td>
                  </tr>

                  <tr className="bg-[#EFF6FF] font-bold text-[#1E3A8A]">
                    <td className="px-4 py-3">
                      3. Capital Investments (Goat Purchases, Construction, Equipment)
                    </td>
                    <td className="px-4 py-3 text-right font-mono">
                      -{formatEtb(overview.filteredSummary.investmentsEtb, currency)}
                    </td>
                  </tr>
                  {overview.expensesByCategory
                    .filter((e) => e.classification === 'INVESTMENT')
                    .map((row) => (
                      <tr key={`pl-inv-${row.category}`}>
                        <td className="px-6 py-2 text-[#54625A]">
                          • {getCategoryLabel(row.category)} ({row.count})
                        </td>
                        <td className="px-4 py-2 text-right font-mono">
                          -{formatEtb(row.totalEtb, currency)}
                        </td>
                      </tr>
                    ))}

                  <tr className="bg-[#132A1F] font-bold text-white">
                    <td className="px-4 py-3">
                      Net Cash Flow (After Operating Expenses &amp; Investments)
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-sm">
                      {overview.filteredSummary.netCashFlowAfterInvestmentsEtb >= 0
                        ? '+'
                        : ''}
                      {formatEtb(
                        overview.filteredSummary.netCashFlowAfterInvestmentsEtb,
                        currency
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* Tab 3: Monthly & Annual Reports */}
      {!loading && overview && activeTab === 'reports' && (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Monthly Financial Report"
              subtitle="Calculated strictly from actual recorded transactions."
              action={
                <select
                  value={yearFilter}
                  onChange={(e) => setYearFilter(e.target.value)}
                  aria-label="Filter monthly report by year"
                  className="min-h-[36px] rounded-xl border border-[#CFD7CA] bg-white px-3 text-xs text-[#132A1F]"
                >
                  <option value="">All Years</option>
                  {overview.availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ))}
                </select>
              }
            />
            {overview.monthlyReports.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-6 w-6" />}
                title="No monthly financial activity recorded."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-3">Month</th>
                      <th className="px-4 py-3 text-right">Income</th>
                      <th className="px-4 py-3 text-right">Cash Expenses</th>
                      <th className="px-4 py-3 text-right">Investments</th>
                      <th className="px-4 py-3 text-right">Operating P&amp;L</th>
                      <th className="px-4 py-3 text-right">Net Cash Flow</th>
                      <th className="px-4 py-3 text-right">Entries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.monthlyReports.map((m) => (
                      <tr key={m.period} className="hover:bg-[#FAFBF9]">
                        <td className="px-4 py-3 font-mono font-bold text-[#132A1F]">
                          {m.period}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#1B4332]">
                          {formatEtb(m.incomeEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#92400E]">
                          {formatEtb(m.cashExpensesEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#0369A1]">
                          {formatEtb(m.investmentsEtb, currency)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-bold ${
                            m.operatingProfitLossEtb >= 0
                              ? 'text-[#1B4332]'
                              : 'text-[#991B1B]'
                          }`}
                        >
                          {m.operatingProfitLossEtb >= 0 ? '+' : ''}
                          {formatEtb(m.operatingProfitLossEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold">
                          {m.netCashFlowEtb >= 0 ? '+' : ''}
                          {formatEtb(m.netCashFlowEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right">{m.transactionCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <CardHeader title="Annual Financial Report" />
            {overview.annualReports.length === 0 ? (
              <EmptyState
                icon={<Building2 className="h-6 w-6" />}
                title="No annual financial activity recorded."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
                <table className="w-full border-collapse text-left text-xs">
                  <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                    <tr>
                      <th className="px-4 py-3">Year</th>
                      <th className="px-4 py-3 text-right">Income</th>
                      <th className="px-4 py-3 text-right">Cash Expenses</th>
                      <th className="px-4 py-3 text-right">Investments</th>
                      <th className="px-4 py-3 text-right">Operating P&amp;L</th>
                      <th className="px-4 py-3 text-right">Net Cash Flow</th>
                      <th className="px-4 py-3 text-right">Entries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEFE8]">
                    {overview.annualReports.map((a) => (
                      <tr key={a.period} className="hover:bg-[#FAFBF9]">
                        <td className="px-4 py-3 font-mono font-bold text-[#132A1F]">
                          {a.period}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#1B4332]">
                          {formatEtb(a.incomeEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#92400E]">
                          {formatEtb(a.cashExpensesEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-[#0369A1]">
                          {formatEtb(a.investmentsEtb, currency)}
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-mono font-bold ${
                            a.operatingProfitLossEtb >= 0
                              ? 'text-[#1B4332]'
                              : 'text-[#991B1B]'
                          }`}
                        >
                          {a.operatingProfitLossEtb >= 0 ? '+' : ''}
                          {formatEtb(a.operatingProfitLossEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold">
                          {a.netCashFlowEtb >= 0 ? '+' : ''}
                          {formatEtb(a.netCashFlowEtb, currency)}
                        </td>
                        <td className="px-4 py-3 text-right">{a.transactionCount}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Tab 4: Separate Non-Cash Estimated Value of Livestock */}
      {!loading && overview && activeTab === 'valuation' && (
        <Card>
          <CardHeader
            title="Estimated Livestock Asset Valuation (Non-Cash)"
            subtitle={overview.livestockValuation.note}
            action={
              <div className="flex items-center gap-2 text-xs">
                <label
                  htmlFor="fin-rate-kg"
                  className="font-semibold text-[#54625A]"
                >
                  Live-Weight Benchmark ({currency}/kg):
                </label>
                <input
                  id="fin-rate-kg"
                  type="number"
                  min="1"
                  max="10000"
                  value={liveWeightRate}
                  onChange={(e) => setLiveWeightRate(e.target.value)}
                  className="w-24 rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1 font-mono text-xs text-[#132A1F]"
                />
              </div>
            }
          />

          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-[#C5E3CB] bg-[#EEF7F0] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#2D6A4F]">
                Estimated Active Herd Value
              </p>
              <p className="mt-1 font-mono text-lg font-bold text-[#1B4332]">
                {formatEtb(
                  overview.livestockValuation.totalEstimatedValueEtb,
                  currency
                )}
              </p>
            </div>
            <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#1E40AF]">
                Recorded Goat Purchase Investments
              </p>
              <p className="mt-1 font-mono text-lg font-bold text-[#1E3A8A]">
                {formatEtb(
                  overview.livestockValuation.recordedGoatPurchaseInvestmentEtb,
                  currency
                )}
              </p>
            </div>
            <div className="rounded-xl border border-[#DCE2D7] bg-[#FAFBF9] p-3.5">
              <p className="text-[11px] font-semibold uppercase text-[#54625A]">
                Coverage Breakdown
              </p>
              <p className="mt-1 text-xs font-semibold text-[#132A1F]">
                {overview.livestockValuation.activeHerdCount} active •{' '}
                {overview.livestockValuation.customAppraisedCount} custom
                appraisal • {overview.livestockValuation.unweighedCount}{' '}
                unweighed
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#E2E6DC]">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-b border-[#E2E6DC] bg-[#F6F7F4] uppercase text-[#54625A]">
                <tr>
                  <th className="px-4 py-3">Goat</th>
                  <th className="px-4 py-3">Breed / Status</th>
                  <th className="px-4 py-3 text-right">Current Weight</th>
                  <th className="px-4 py-3">Valuation Basis</th>
                  <th className="px-4 py-3 text-right">
                    Estimated Value ({currency})
                  </th>
                  {canWrite && <th className="px-4 py-3 text-right">Appraise</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEFE8]">
                {overview.livestockValuation.animals.map((a) => {
                  const isEditing = editingGoatId === a.goatId;
                  return (
                    <tr key={a.goatId} className="hover:bg-[#FAFBF9]">
                      <td className="px-4 py-3">
                        <Link
                          to={`/goats/${a.goatId}`}
                          className="font-mono font-bold text-[#1B4332] hover:underline"
                        >
                          {a.tagNumber}
                        </Link>
                        {a.name ? ` (${a.name})` : ''}
                      </td>
                      <td className="px-4 py-3">
                        {a.breed} • {a.status}
                      </td>
                      <td className="px-4 py-3 text-right font-mono">
                        {a.currentWeightKg !== null
                          ? `${a.currentWeightKg} kg`
                          : 'Unweighed'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-[#F6F7F4] px-2 py-0.5 text-[10px] font-semibold text-[#3E4C43]">
                          {a.valuationBasis}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-bold text-[#1B4332]">
                        {formatEtb(a.estimatedValueEtb, currency)}
                      </td>
                      {canWrite && (
                        <td className="px-4 py-3 text-right">
                          {isEditing ? (
                            <div className="inline-flex items-center gap-1.5">
                              <input
                                type="number"
                                min="0"
                                step="10"
                                value={customValuationInput}
                                onChange={(e) =>
                                  setCustomValuationInput(e.target.value)
                                }
                                placeholder="ETB"
                                className="w-24 rounded-lg border border-[#CFD7CA] px-2 py-1 font-mono text-xs"
                              />
                              <Button
                                size="sm"
                                variant="primary"
                                loading={savingValuation}
                                onClick={() => void handleSaveValuation(a.goatId)}
                              >
                                Save
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingGoatId(null)}
                              >
                                Cancel
                              </Button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingGoatId(a.goatId);
                                  setCustomValuationInput(
                                    a.customEstimatedValueEtb !== null
                                      ? String(a.customEstimatedValueEtb)
                                      : ''
                                  );
                                }}
                                className="rounded-lg border border-[#CFD7CA] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#1B4332] hover:bg-[#EEF7F0]"
                              >
                                Set Appraisal
                              </button>
                              {a.customEstimatedValueEtb !== null && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleSaveValuation(a.goatId, true)
                                  }
                                  className="text-[11px] text-[#64746A] hover:underline"
                                >
                                  Use Weight
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <RecordTransactionModal
        open={recordOpen}
        goats={goats}
        onClose={() => setRecordOpen(false)}
        onSuccess={loadData}
      />

      <AttachReceiptModal
        transaction={attachTarget}
        onClose={() => setAttachTarget(null)}
        onSuccess={loadData}
      />

      <ReceiptPreviewModal
        transaction={previewTarget}
        onClose={() => setPreviewTarget(null)}
      />
    </div>
  );
}
