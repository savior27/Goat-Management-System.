import type {
  FinanceCategoryBreakdownRow,
  FinancePeriodSummaryRow,
} from '../../types/finance';
import { useI18n } from '../../i18n';

interface FinanceChartsProps {
  monthlyReports: FinancePeriodSummaryRow[];
  incomeByCategory: FinanceCategoryBreakdownRow[];
  expensesByCategory: FinanceCategoryBreakdownRow[];
  currency: string;
}

function formatEtbShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function formatEtb(n: number, currency = 'ETB'): string {
  return `${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n)} ${currency}`;
}

export function FinanceCharts({
  monthlyReports,
  incomeByCategory,
  expensesByCategory,
  currency,
}: FinanceChartsProps) {
  const { t } = useI18n();
  const visibleMonths = monthlyReports.slice(-12);

  const maxBar = Math.max(
    100,
    ...visibleMonths.flatMap((m) => [
      m.incomeEtb,
      m.cashExpensesEtb,
      m.investmentsEtb,
    ])
  );

  const svgWidth = Math.max(540, visibleMonths.length * 64 + 80);
  const svgHeight = 250;
  const padLeft = 58;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 38;
  const innerW = svgWidth - padLeft - padRight;
  const innerH = svgHeight - padTop - padBottom;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) =>
    Math.round(frac * maxBar)
  );

  const getCategoryLabel = (cat: string) =>
    t.finance.categories[cat as keyof typeof t.finance.categories] ?? cat;

  return (
    <div className="space-y-6">
      {/* Monthly Income vs Cash Expenses vs Investments SVG Chart */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
            Monthly Income, Operating Cash Expenses & Capital Investments ({currency})
          </p>
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
            <span className="inline-flex items-center gap-1.5 text-[#1B4332]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1B4332]" />
              Income
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B45309]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" />
              Cash Expenses
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#0369A1]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0284C7]" />
              Investments
            </span>
          </div>
        </div>

        {visibleMonths.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D4DBD0] bg-[#FAFBF9] p-6 text-center text-xs text-[#64746A]">
            No recorded financial transactions in this selection yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-64 w-full min-w-[500px]"
              role="img"
              aria-label="Monthly income, cash expenses, and capital investments bar chart"
            >
              {yTicks.map((tick) => {
                const y = padTop + innerH - (tick / maxBar) * innerH;
                return (
                  <g key={tick}>
                    <line
                      x1={padLeft}
                      y1={y}
                      x2={svgWidth - padRight}
                      y2={y}
                      stroke="#ECEFE8"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padLeft - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fill="#64746A"
                    >
                      {formatEtbShort(tick)}
                    </text>
                  </g>
                );
              })}

              {visibleMonths.map((m, idx) => {
                const groupWidth = innerW / visibleMonths.length;
                const centerX = padLeft + idx * groupWidth + groupWidth / 2;
                const barW = Math.min(14, Math.max(8, (groupWidth - 16) / 3));

                const hIncome = (m.incomeEtb / maxBar) * innerH;
                const hCash = (m.cashExpensesEtb / maxBar) * innerH;
                const hInv = (m.investmentsEtb / maxBar) * innerH;

                return (
                  <g key={m.period}>
                    <rect
                      x={centerX - barW * 1.5 - 2}
                      y={padTop + innerH - hIncome}
                      width={barW}
                      height={Math.max(0, hIncome)}
                      rx="2"
                      fill="#1B4332"
                    >
                      <title>
                        {m.period} • Income: {formatEtb(m.incomeEtb, currency)}
                      </title>
                    </rect>
                    <rect
                      x={centerX - barW * 0.5}
                      y={padTop + innerH - hCash}
                      width={barW}
                      height={Math.max(0, hCash)}
                      rx="2"
                      fill="#D97706"
                    >
                      <title>
                        {m.period} • Cash Expenses:{' '}
                        {formatEtb(m.cashExpensesEtb, currency)}
                      </title>
                    </rect>
                    <rect
                      x={centerX + barW * 0.5 + 2}
                      y={padTop + innerH - hInv}
                      width={barW}
                      height={Math.max(0, hInv)}
                      rx="2"
                      fill="#0284C7"
                    >
                      <title>
                        {m.period} • Investments:{' '}
                        {formatEtb(m.investmentsEtb, currency)}
                      </title>
                    </rect>
                    <text
                      x={centerX}
                      y={svgHeight - 12}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#54625A"
                    >
                      {m.period}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Category Distribution */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#1B4332]">
            Income by Category ({currency})
          </p>
          {incomeByCategory.length === 0 ? (
            <p className="text-xs text-[#64746A]">No income transactions recorded.</p>
          ) : (
            <div className="space-y-2.5">
              {incomeByCategory.map((row) => (
                <div key={`inc-${row.category}`} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#132A1F]">
                      {getCategoryLabel(row.category)}{' '}
                      <span className="text-[#64746A] font-normal">
                        ({row.count})
                      </span>
                    </span>
                    <span className="font-mono font-bold text-[#1B4332]">
                      {formatEtb(row.totalEtb, currency)} ({row.sharePct}%)
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EEF7F0]">
                    <div
                      className="h-full rounded-full bg-[#1B4332]"
                      style={{ width: `${Math.min(100, Math.max(2, row.sharePct))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wider text-[#92400E]">
            Cash Expenses & Capital Investments by Category ({currency})
          </p>
          {expensesByCategory.length === 0 ? (
            <p className="text-xs text-[#64746A]">No expense transactions recorded.</p>
          ) : (
            <div className="space-y-2.5">
              {expensesByCategory.map((row) => {
                const isInv = row.classification === 'INVESTMENT';
                return (
                  <div
                    key={`exp-${row.category}-${row.classification}`}
                    className="space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-[#132A1F]">
                        <span>{getCategoryLabel(row.category)}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isInv
                              ? 'bg-[#E0F2FE] text-[#0369A1]'
                              : 'bg-[#FEF3C7] text-[#92400E]'
                          }`}
                        >
                          {isInv ? 'Investment' : 'Cash Expense'}
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#132A1F]">
                        {formatEtb(row.totalEtb, currency)} ({row.sharePct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#F6F7F4]">
                      <div
                        className={`h-full rounded-full ${
                          isInv ? 'bg-[#0284C7]' : 'bg-[#D97706]'
                        }`}
                        style={{
                          width: `${Math.min(100, Math.max(2, row.sharePct))}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
