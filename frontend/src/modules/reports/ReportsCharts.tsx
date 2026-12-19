import type { ReportsOverviewResponse } from '../../types/reports';

interface ReportsChartsProps {
  overview: ReportsOverviewResponse;
}

function fmtEtbShort(n: number): string {
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (Math.abs(n) >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

export function HerdDemographicsCharts({ overview }: ReportsChartsProps) {
  const { populationBySex, populationByAge } = overview.reports;
  const maxAgeCount = Math.max(
    1,
    ...populationByAge.rows.map((r) => r.activeCount)
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Sex Distribution Horizontal Bars */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
          Active Herd by Sex (Confirmed vs Unknown)
        </p>
        <div className="space-y-2.5">
          {populationBySex.rows.map((r) => {
            const isUnknown = r.certainty === 'UNKNOWN';
            return (
              <div key={r.sex} className="space-y-1 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#132A1F]">
                    {r.sex}{' '}
                    <span
                      className={`ml-1 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        isUnknown
                          ? 'bg-[#F3F4F6] text-[#4B5563]'
                          : 'bg-[#EEF7F0] text-[#1B4332]'
                      }`}
                    >
                      {r.certainty}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-[#132A1F]">
                    {r.activeCount} ({r.sharePct}%)
                  </span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-[#F6F7F4]">
                  <div
                    className={`h-full rounded-full ${
                      isUnknown
                        ? 'bg-[#9CA3AF]'
                        : r.sex === 'FEMALE'
                          ? 'bg-[#1B4332]'
                          : r.sex === 'MALE'
                            ? 'bg-[#0284C7]'
                            : 'bg-[#D97706]'
                    }`}
                    style={{
                      width: `${r.activeCount > 0 ? Math.max(4, r.sharePct) : 0}%`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Age Brackets Stacked Bar Chart: Confirmed vs Estimated vs Unknown DOB */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
            Population by Age Bracket &amp; DOB Certainty
          </p>
          <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1 text-[#1B4332]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1B4332]" />
              Confirmed DOB
            </span>
            <span className="inline-flex items-center gap-1 text-[#B45309]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" />
              Estimated DOB
            </span>
            <span className="inline-flex items-center gap-1 text-[#4B5563]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#9CA3AF]" />
              Unknown DOB
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          {populationByAge.rows.map((r) => {
            const confW = (r.confirmedDobCount / maxAgeCount) * 100;
            const estW = (r.estimatedDobCount / maxAgeCount) * 100;
            const unkW = (r.unknownDobCount / maxAgeCount) * 100;
            return (
              <div key={r.bracket} className="space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-[#132A1F]">
                    {r.bracket}
                  </span>
                  <span className="font-mono font-bold text-[#132A1F] shrink-0">
                    {r.activeCount} ({r.sharePct}%)
                  </span>
                </div>
                <div className="flex h-3 w-full overflow-hidden rounded-full bg-[#F6F7F4]">
                  {r.confirmedDobCount > 0 && (
                    <div
                      title={`Confirmed DOB: ${r.confirmedDobCount}`}
                      className="h-full bg-[#1B4332]"
                      style={{ width: `${Math.max(3, confW)}%` }}
                    />
                  )}
                  {r.estimatedDobCount > 0 && (
                    <div
                      title={`Estimated DOB: ${r.estimatedDobCount}`}
                      className="h-full bg-[#D97706]"
                      style={{ width: `${Math.max(3, estW)}%` }}
                    />
                  )}
                  {r.unknownDobCount > 0 && (
                    <div
                      title={`Unknown DOB: ${r.unknownDobCount}`}
                      className="h-full bg-[#9CA3AF]"
                      style={{ width: `${Math.max(3, unkW)}%` }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function FinancialMonthlyAnnualChart({ overview }: ReportsChartsProps) {
  const { monthlyExpenses, annualFinancialPerformance } = overview.reports;
  const currency = overview.currency;
  if (!monthlyExpenses || !annualFinancialPerformance) return null;

  const months = monthlyExpenses.byMonth.slice(-12);
  const maxMonth = Math.max(
    100,
    ...months.map((m) => m.cashExpensesEtb + m.investmentsEtb)
  );
  const svgW = Math.max(520, months.length * 56 + 70);
  const svgH = 220;
  const padL = 52;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const maxAnnual = Math.max(
    100,
    ...annualFinancialPerformance.years.flatMap((y) => [
      y.incomeEtb,
      y.cashExpensesEtb + y.investmentsEtb,
    ])
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Monthly Expenses & Investments SVG Chart */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
            Monthly Operating Expenses vs Capital Investments ({currency})
          </p>
          <div className="flex gap-3 text-[10px] font-semibold">
            <span className="inline-flex items-center gap-1 text-[#92400E]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#D97706]" />
              Cash Expenses
            </span>
            <span className="inline-flex items-center gap-1 text-[#0369A1]">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#0284C7]" />
              Investments
            </span>
          </div>
        </div>

        {months.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#64746A]">
            No monthly expense transactions in the selected filter range.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              className="h-52 w-full min-w-[440px]"
              role="img"
              aria-label="Monthly expenses and investments chart"
            >
              {[0, 0.5, 1].map((frac) => {
                const tick = Math.round(frac * maxMonth);
                const y = padT + innerH - frac * innerH;
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={svgW - padR}
                      y2={y}
                      stroke="#ECEFE8"
                      strokeDasharray="3 3"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      fontSize="9.5"
                      fill="#64746A"
                    >
                      {fmtEtbShort(tick)}
                    </text>
                  </g>
                );
              })}

              {months.map((m, idx) => {
                const gw = innerW / months.length;
                const cx = padL + idx * gw + gw / 2;
                const bw = Math.min(18, Math.max(10, gw * 0.45));
                const hCash = (m.cashExpensesEtb / maxMonth) * innerH;
                const hInv = (m.investmentsEtb / maxMonth) * innerH;
                return (
                  <g key={m.month}>
                    <rect
                      x={cx - bw / 2}
                      y={padT + innerH - hCash - hInv}
                      width={bw}
                      height={Math.max(0, hInv)}
                      fill="#0284C7"
                    >
                      <title>
                        {m.month} Investments: {m.investmentsEtb.toFixed(2)}{' '}
                        {currency}
                      </title>
                    </rect>
                    <rect
                      x={cx - bw / 2}
                      y={padT + innerH - hCash}
                      width={bw}
                      height={Math.max(0, hCash)}
                      fill="#D97706"
                    >
                      <title>
                        {m.month} Cash Expenses: {m.cashExpensesEtb.toFixed(2)}{' '}
                        {currency}
                      </title>
                    </rect>
                    <text
                      x={cx}
                      y={svgH - 10}
                      textAnchor="middle"
                      fontSize="9"
                      fill="#54625A"
                    >
                      {m.month.slice(2)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Annual Performance Bars */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
          Annual Income vs Outflows ({currency})
        </p>
        {annualFinancialPerformance.years.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#64746A]">
            No annual transactions recorded for this filter.
          </p>
        ) : (
          <div className="space-y-3">
            {annualFinancialPerformance.years.map((yr) => {
              const incW = (yr.incomeEtb / maxAnnual) * 100;
              const expW = (yr.cashExpensesEtb / maxAnnual) * 100;
              const invW = (yr.investmentsEtb / maxAnnual) * 100;
              return (
                <div
                  key={yr.year}
                  className="space-y-1.5 rounded-lg border border-[#ECEFE8] bg-[#FAFBF9] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#132A1F]">
                      {yr.year}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        yr.operatingProfitLossEtb >= 0
                          ? 'text-[#1B4332]'
                          : 'text-[#991B1B]'
                      }`}
                    >
                      Op P&amp;L: {yr.operatingProfitLossEtb >= 0 ? '+' : ''}
                      {yr.operatingProfitLossEtb.toLocaleString()} {currency}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="w-16 text-[10px] text-[#54625A]">
                        Income
                      </span>
                      <div className="h-2 flex-1 rounded-full bg-[#EEF7F0]">
                        <div
                          className="h-full rounded-full bg-[#1B4332]"
                          style={{ width: `${Math.min(100, incW)}%` }}
                        />
                      </div>
                      <span className="w-24 text-right font-mono text-[10px]">
                        {yr.incomeEtb.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-16 text-[10px] text-[#54625A]">
                        Cash Exp
                      </span>
                      <div className="h-2 flex-1 rounded-full bg-[#FEF3C7]">
                        <div
                          className="h-full rounded-full bg-[#D97706]"
                          style={{ width: `${Math.min(100, expW)}%` }}
                        />
                      </div>
                      <span className="w-24 text-right font-mono text-[10px]">
                        {yr.cashExpensesEtb.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="w-16 text-[10px] text-[#54625A]">
                        Invested
                      </span>
                      <div className="h-2 flex-1 rounded-full bg-[#EFF6FF]">
                        <div
                          className="h-full rounded-full bg-[#0284C7]"
                          style={{ width: `${Math.min(100, invW)}%` }}
                        />
                      </div>
                      <span className="w-24 text-right font-mono text-[10px]">
                        {yr.investmentsEtb.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function ReproductionHealthCharts({ overview }: ReportsChartsProps) {
  const { kidSurvivalRate, diseaseHistory, vaccinationHistory } =
    overview.reports;
  const maxDisease = Math.max(
    1,
    ...diseaseHistory.byDiagnosis.slice(0, 6).map((d) => d.cases)
  );
  const maxVax = Math.max(
    1,
    ...vaccinationHistory.byDiseaseTarget.slice(0, 6).map((v) => v.doses)
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      {/* Kid Survival by Birth Type & Delivery Type */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
          Kid Survival Rate by Birth &amp; Delivery Type (%)
        </p>
        {kidSurvivalRate.totalKidsBorn === 0 ? (
          <p className="py-6 text-center text-xs text-[#64746A]">
            No kid birth records in the selected filter range.
          </p>
        ) : (
          <div className="space-y-3">
            <div className="space-y-2">
              {kidSurvivalRate.byBirthType.map((b) => (
                <div key={b.birthType} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#132A1F]">
                      Birth Type: {b.birthType} ({b.survivingKids}/{b.totalKids})
                    </span>
                    <span className="font-mono font-bold text-[#1B4332]">
                      {b.survivalRatePct}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#FEE2E2]">
                    <div
                      className="h-full rounded-full bg-[#2D6A4F]"
                      style={{ width: `${Math.min(100, b.survivalRatePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="space-y-2 border-t border-[#ECEFE8] pt-2.5">
              {kidSurvivalRate.byDeliveryType.map((d) => (
                <div key={d.deliveryType} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[#132A1F]">
                      Delivery: {d.deliveryType} ({d.survivingKids}/{d.totalKids})
                    </span>
                    <span className="font-mono font-bold text-[#1B4332]">
                      {d.survivalRatePct}%
                    </span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-[#FEE2E2]">
                    <div
                      className="h-full rounded-full bg-[#0284C7]"
                      style={{ width: `${Math.min(100, d.survivalRatePct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Disease Certainty & Vaccination Coverage */}
      <div className="rounded-xl border border-[#DCE2D7] bg-white p-4 space-y-3">
        <p className="text-xs font-bold uppercase tracking-wider text-[#54625A]">
          Disease Cases (Vet-Confirmed vs Unconfirmed) &amp; Vaccination Doses
        </p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-[#991B1B]">
              Top Diagnoses
            </p>
            {diseaseHistory.byDiagnosis.length === 0 ? (
              <p className="text-xs text-[#64746A]">No disease records.</p>
            ) : (
              diseaseHistory.byDiagnosis.slice(0, 6).map((d) => (
                <div key={d.diagnosis} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-1">
                    <span className="truncate font-medium text-[#132A1F]">
                      {d.diagnosis}
                    </span>
                    <span className="font-mono font-bold shrink-0">
                      {d.cases}
                    </span>
                  </div>
                  <div className="flex h-2 overflow-hidden rounded-full bg-[#F6F7F4]">
                    {d.vetConfirmedCount > 0 && (
                      <div
                        title={`Vet Confirmed: ${d.vetConfirmedCount}`}
                        className="h-full bg-[#991B1B]"
                        style={{
                          width: `${(d.vetConfirmedCount / maxDisease) * 100}%`,
                        }}
                      />
                    )}
                    {d.unconfirmedCount > 0 && (
                      <div
                        title={`Unconfirmed: ${d.unconfirmedCount}`}
                        className="h-full bg-[#F59E0B]"
                        style={{
                          width: `${(d.unconfirmedCount / maxDisease) * 100}%`,
                        }}
                      />
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold text-[#1B4332]">
              Vaccinations by Target
            </p>
            {vaccinationHistory.byDiseaseTarget.length === 0 ? (
              <p className="text-xs text-[#64746A]">No vaccination logs.</p>
            ) : (
              vaccinationHistory.byDiseaseTarget.slice(0, 6).map((v) => (
                <div key={v.diseaseTarget} className="space-y-1 text-xs">
                  <div className="flex justify-between gap-1">
                    <span className="truncate font-medium text-[#132A1F]">
                      {v.diseaseTarget}
                    </span>
                    <span className="font-mono font-bold shrink-0">
                      {v.doses}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[#EEF7F0]">
                    <div
                      className="h-full rounded-full bg-[#2D6A4F]"
                      style={{ width: `${(v.doses / maxVax) * 100}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
