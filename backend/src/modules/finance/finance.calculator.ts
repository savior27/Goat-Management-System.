import type {
  FinancialClassification,
  PaymentMethod,
  TransactionCategory,
  TransactionType,
} from '@prisma/client';

const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);
const INVESTMENT_CATEGORY_SET = new Set<string>([
  'GOAT_PURCHASE',
  'CONSTRUCTION',
  'INFRASTRUCTURE',
  'EQUIPMENT',
]);

function roundMoney(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toIsoDate(date: Date): string {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  )
    .toISOString()
    .slice(0, 10);
}

export function deriveTransactionClassification(
  type: TransactionType | 'INCOME' | 'EXPENSE',
  category: TransactionCategory | string,
  explicit?: FinancialClassification | 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT' | null
): 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT' {
  if (type === 'INCOME') return 'OPERATING_INCOME';
  if (explicit === 'CASH_EXPENSE' || explicit === 'INVESTMENT') {
    return explicit;
  }
  return INVESTMENT_CATEGORY_SET.has(category) ? 'INVESTMENT' : 'CASH_EXPENSE';
}

export interface FinanceTransactionSource {
  id: string;
  transactionDate: Date;
  type: TransactionType | 'INCOME' | 'EXPENSE';
  category: TransactionCategory | string;
  classification?: FinancialClassification | 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT' | null;
  amountEtb: number;
  currency: string;
  paymentMethod: PaymentMethod | string;
  referenceNumber: string | null;
  counterparty: string | null;
  goatId: string | null;
  goatTagNumber: string | null;
  goatName: string | null;
  treatmentId: string | null;
  vaccinationId: string | null;
  dewormingId: string | null;
  feedingRecordId: string | null;
  recordedByName: string | null;
  description: string;
  notes: string | null;
  receiptUrl: string | null;
  receiptFileName: string | null;
  receiptMimeType: string | null;
}

export interface LivestockValuationSource {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: string;
  breed: string;
  status: string;
  dateOfBirth: Date | null;
  acquisitionPriceEtb: number | null;
  estimatedValueEtb: number | null;
  currentWeightKg: number | null;
}

export interface TransactionItemDto {
  id: string;
  transactionDate: string;
  type: 'INCOME' | 'EXPENSE';
  category: string;
  classification: 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT';
  amountEtb: number;
  currency: string;
  paymentMethod: string;
  referenceNumber: string | null;
  counterparty: string | null;
  goatId: string | null;
  goatTagNumber: string | null;
  goatName: string | null;
  linkedSourceType:
    | 'TREATMENT'
    | 'VACCINATION'
    | 'DEWORMING'
    | 'FEEDING'
    | 'GOAT'
    | 'MANUAL';
  linkedSourceId: string | null;
  recordedByName: string | null;
  description: string;
  notes: string | null;
  receiptUrl: string | null;
  receiptFileName: string | null;
  receiptMimeType: string | null;
}

export interface PeriodSummaryRow {
  period: string;
  incomeEtb: number;
  cashExpensesEtb: number;
  investmentsEtb: number;
  totalOutflowsEtb: number;
  operatingProfitLossEtb: number;
  netCashFlowEtb: number;
  transactionCount: number;
}

export interface CategoryBreakdownRow {
  category: string;
  type: 'INCOME' | 'EXPENSE';
  classification: 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT';
  totalEtb: number;
  count: number;
  sharePct: number;
}

export interface LivestockValuationAnimalRow {
  goatId: string;
  tagNumber: string;
  name: string | null;
  sex: string;
  breed: string;
  status: string;
  currentWeightKg: number | null;
  acquisitionPriceEtb: number | null;
  customEstimatedValueEtb: number | null;
  estimatedValueEtb: number;
  valuationBasis: 'CUSTOM_APPRAISAL' | 'WEIGHT_RATE' | 'UNWEIGHED';
}

export interface FinanceOverviewDto {
  asOfDate: string;
  currency: string;
  filtersApplied: {
    search: string;
    type: string;
    category: string;
    classification: string;
    paymentMethod: string;
    year: string | null;
    month: string | null;
    hasReceipt: string;
  };
  summary: {
    totalIncomeEtb: number;
    cashExpensesEtb: number;
    creditExpensesEtb: number;
    investmentsEtb: number;
    totalOutflowsEtb: number;
    operatingProfitLossEtb: number;
    operatingStatus: 'PROFIT' | 'LOSS' | 'BREAK_EVEN';
    netCashFlowAfterInvestmentsEtb: number;
    transactionCount: number;
    receiptsAttachedCount: number;
    deduplicatedSourceCount: number;
  };
  filteredSummary: {
    totalIncomeEtb: number;
    cashExpensesEtb: number;
    investmentsEtb: number;
    operatingProfitLossEtb: number;
    netCashFlowAfterInvestmentsEtb: number;
    transactionCount: number;
  };
  incomeByCategory: CategoryBreakdownRow[];
  expensesByCategory: CategoryBreakdownRow[];
  monthlyReports: PeriodSummaryRow[];
  annualReports: PeriodSummaryRow[];
  availableYears: string[];
  transactions: TransactionItemDto[];
  livestockValuation: {
    note: string;
    liveWeightRateEtbPerKg: number;
    activeHerdCount: number;
    weighedActiveCount: number;
    customAppraisedCount: number;
    unweighedCount: number;
    totalEstimatedValueEtb: number;
    recordedGoatPurchaseInvestmentEtb: number;
    animals: LivestockValuationAnimalRow[];
  };
}

function summarizeRows(rows: TransactionItemDto[]) {
  let totalIncome = 0;
  let cashExpenses = 0;
  let creditExpenses = 0;
  let investments = 0;
  let cashSettledInvestments = 0;
  let cashSettledOperating = 0;
  let receiptsAttached = 0;

  for (const r of rows) {
    if (r.receiptUrl) receiptsAttached += 1;

    if (r.type === 'INCOME') {
      totalIncome += r.amountEtb;
    } else if (r.classification === 'INVESTMENT') {
      investments += r.amountEtb;
      if (r.paymentMethod !== 'CREDIT') {
        cashSettledInvestments += r.amountEtb;
      } else {
        creditExpenses += r.amountEtb;
      }
    } else {
      cashExpenses += r.amountEtb;
      if (r.paymentMethod !== 'CREDIT') {
        cashSettledOperating += r.amountEtb;
      } else {
        creditExpenses += r.amountEtb;
      }
    }
  }

  const totalIncomeEtb = roundMoney(totalIncome);
  const cashExpensesEtb = roundMoney(cashExpenses);
  const creditExpensesEtb = roundMoney(creditExpenses);
  const investmentsEtb = roundMoney(investments);
  const totalOutflowsEtb = roundMoney(cashExpensesEtb + investmentsEtb);
  const operatingProfitLossEtb = roundMoney(totalIncomeEtb - cashExpensesEtb);
  const netCashFlowAfterInvestmentsEtb = roundMoney(
    totalIncomeEtb - (cashSettledOperating + cashSettledInvestments)
  );

  return {
    totalIncomeEtb,
    cashExpensesEtb,
    creditExpensesEtb,
    investmentsEtb,
    totalOutflowsEtb,
    operatingProfitLossEtb,
    operatingStatus: (operatingProfitLossEtb > 0
      ? 'PROFIT'
      : operatingProfitLossEtb < 0
        ? 'LOSS'
        : 'BREAK_EVEN') as 'PROFIT' | 'LOSS' | 'BREAK_EVEN',
    netCashFlowAfterInvestmentsEtb,
    transactionCount: rows.length,
    receiptsAttachedCount: receiptsAttached,
  };
}

function buildPeriodReports(
  rows: TransactionItemDto[],
  sliceLen: 7 | 4
): PeriodSummaryRow[] {
  const byPeriod = new Map<string, TransactionItemDto[]>();
  for (const r of rows) {
    const key = r.transactionDate.slice(0, sliceLen);
    const list = byPeriod.get(key) ?? [];
    list.push(r);
    byPeriod.set(key, list);
  }

  return Array.from(byPeriod.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, list]) => {
      const s = summarizeRows(list);
      return {
        period,
        incomeEtb: s.totalIncomeEtb,
        cashExpensesEtb: s.cashExpensesEtb,
        investmentsEtb: s.investmentsEtb,
        totalOutflowsEtb: s.totalOutflowsEtb,
        operatingProfitLossEtb: s.operatingProfitLossEtb,
        netCashFlowEtb: s.netCashFlowAfterInvestmentsEtb,
        transactionCount: s.transactionCount,
      };
    });
}

export function computeFinanceOverview(params: {
  asOf?: Date;
  currency?: string;
  transactions: FinanceTransactionSource[];
  livestock: LivestockValuationSource[];
  filters?: {
    search?: string;
    type?: string;
    category?: string;
    classification?: string;
    paymentMethod?: string;
    year?: string;
    month?: string;
    hasReceipt?: string;
    liveWeightRateEtbPerKg?: number;
  };
}): FinanceOverviewDto {
  const asOfDate = toIsoDate(params.asOf ?? new Date());
  const currency = params.currency ?? 'ETB';
  const filters = params.filters ?? {};
  const liveWeightRate = filters.liveWeightRateEtbPerKg ?? 220;

  // Defensive deduplication: never count the same transaction ID or linked operational source twice
  const seenIds = new Set<string>();
  const seenLinkedSources = new Set<string>();
  const uniqueTransactions: TransactionItemDto[] = [];

  const sortedRaw = [...params.transactions].sort(
    (a, b) => b.transactionDate.getTime() - a.transactionDate.getTime()
  );

  for (const raw of sortedRaw) {
    if (seenIds.has(raw.id)) continue;

    let linkedSourceType: TransactionItemDto['linkedSourceType'] = 'MANUAL';
    let linkedSourceId: string | null = null;
    let sourceKey: string | null = null;

    if (raw.treatmentId) {
      linkedSourceType = 'TREATMENT';
      linkedSourceId = raw.treatmentId;
      sourceKey = `TREATMENT:${raw.treatmentId}`;
    } else if (raw.vaccinationId) {
      linkedSourceType = 'VACCINATION';
      linkedSourceId = raw.vaccinationId;
      sourceKey = `VACCINATION:${raw.vaccinationId}`;
    } else if (raw.dewormingId) {
      linkedSourceType = 'DEWORMING';
      linkedSourceId = raw.dewormingId;
      sourceKey = `DEWORMING:${raw.dewormingId}`;
    } else if (raw.feedingRecordId) {
      linkedSourceType = 'FEEDING';
      linkedSourceId = raw.feedingRecordId;
      sourceKey = `FEEDING:${raw.feedingRecordId}`;
    } else if (raw.goatId) {
      linkedSourceType = 'GOAT';
      linkedSourceId = raw.goatId;
      if (raw.category === 'GOAT_PURCHASE') {
        sourceKey = `GOAT_PURCHASE:${raw.goatId}`;
      } else if (raw.category === 'GOAT_SALE' || raw.category === 'KID_SALE') {
        sourceKey = `GOAT_SALE:${raw.goatId}`;
      }
    }

    if (sourceKey) {
      if (seenLinkedSources.has(sourceKey)) continue;
      seenLinkedSources.add(sourceKey);
    }

    seenIds.add(raw.id);

    const classification = deriveTransactionClassification(
      raw.type,
      raw.category,
      raw.classification
    );

    uniqueTransactions.push({
      id: raw.id,
      transactionDate: toIsoDate(raw.transactionDate),
      type: raw.type,
      category: String(raw.category),
      classification,
      amountEtb: roundMoney(raw.amountEtb),
      currency: raw.currency || currency,
      paymentMethod: String(raw.paymentMethod),
      referenceNumber: raw.referenceNumber,
      counterparty: raw.counterparty,
      goatId: raw.goatId,
      goatTagNumber: raw.goatTagNumber,
      goatName: raw.goatName,
      linkedSourceType,
      linkedSourceId,
      recordedByName: raw.recordedByName,
      description: raw.description,
      notes: raw.notes,
      receiptUrl: raw.receiptUrl,
      receiptFileName: raw.receiptFileName,
      receiptMimeType: raw.receiptMimeType,
    });
  }

  const allSummary = summarizeRows(uniqueTransactions);

  const searchLower = (filters.search ?? '').trim().toLowerCase();
  const filteredTransactions = uniqueTransactions.filter((tx) => {
    if (filters.type && filters.type !== 'ALL' && tx.type !== filters.type) {
      return false;
    }
    if (
      filters.category &&
      filters.category !== 'ALL' &&
      tx.category !== filters.category
    ) {
      return false;
    }
    if (
      filters.classification &&
      filters.classification !== 'ALL' &&
      tx.classification !== filters.classification
    ) {
      return false;
    }
    if (
      filters.paymentMethod &&
      filters.paymentMethod !== 'ALL' &&
      tx.paymentMethod !== filters.paymentMethod
    ) {
      return false;
    }
    if (filters.year && !tx.transactionDate.startsWith(filters.year)) {
      return false;
    }
    if (filters.month && !tx.transactionDate.startsWith(filters.month)) {
      return false;
    }
    if (filters.hasReceipt === 'YES' && !tx.receiptUrl) return false;
    if (filters.hasReceipt === 'NO' && tx.receiptUrl) return false;

    if (searchLower.length > 0) {
      const haystack = [
        tx.description,
        tx.category,
        tx.counterparty,
        tx.referenceNumber,
        tx.goatTagNumber,
        tx.goatName,
        tx.notes,
        tx.receiptFileName,
        String(tx.amountEtb),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(searchLower)) return false;
    }
    return true;
  });

  const filteredSum = summarizeRows(filteredTransactions);

  // Category Breakdowns (use filtered transactions so user can slice by year/month/search, while global summary shows overall)
  const categoryMap = new Map<
    string,
    {
      category: string;
      type: 'INCOME' | 'EXPENSE';
      classification: 'OPERATING_INCOME' | 'CASH_EXPENSE' | 'INVESTMENT';
      totalEtb: number;
      count: number;
    }
  >();

  for (const tx of filteredTransactions) {
    const key = `${tx.type}:${tx.category}:${tx.classification}`;
    const bucket = categoryMap.get(key) ?? {
      category: tx.category,
      type: tx.type,
      classification: tx.classification,
      totalEtb: 0,
      count: 0,
    };
    bucket.totalEtb = roundMoney(bucket.totalEtb + tx.amountEtb);
    bucket.count += 1;
    categoryMap.set(key, bucket);
  }

  const incomeByCategory: CategoryBreakdownRow[] = Array.from(
    categoryMap.values()
  )
    .filter((c) => c.type === 'INCOME')
    .map((c) => ({
      ...c,
      sharePct:
        filteredSum.totalIncomeEtb > 0
          ? roundMoney((c.totalEtb / filteredSum.totalIncomeEtb) * 100)
          : 0,
    }))
    .sort((a, b) => b.totalEtb - a.totalEtb);

  const expensesByCategory: CategoryBreakdownRow[] = Array.from(
    categoryMap.values()
  )
    .filter((c) => c.type === 'EXPENSE')
    .map((c) => ({
      ...c,
      sharePct:
        filteredSum.totalOutflowsEtb > 0
          ? roundMoney((c.totalEtb / filteredSum.totalOutflowsEtb) * 100)
          : 0,
    }))
    .sort((a, b) => b.totalEtb - a.totalEtb);

  // Monthly & Annual reports based on actual recorded transactions (respecting year filter on monthly view if provided, or all recorded)
  const yearFiltered = filters.year
    ? uniqueTransactions.filter((t) =>
        t.transactionDate.startsWith(filters.year!)
      )
    : uniqueTransactions;

  const monthlyReports = buildPeriodReports(yearFiltered, 7);
  const annualReports = buildPeriodReports(uniqueTransactions, 4);

  const availableYears = Array.from(
    new Set(uniqueTransactions.map((t) => t.transactionDate.slice(0, 4)))
  ).sort((a, b) => b.localeCompare(a));

  // Separate Non-Cash Estimated Value of Livestock (strictly living on-farm goats)
  const activeLivestock = params.livestock.filter(
    (g) => !OFF_FARM_STATUSES.has(g.status)
  );
  let weighedActiveCount = 0;
  let customAppraisedCount = 0;
  let unweighedCount = 0;
  let totalEstimatedValueEtb = 0;

  const animals: LivestockValuationAnimalRow[] = activeLivestock
    .map((g) => {
      let estimatedValueEtb = 0;
      let valuationBasis: LivestockValuationAnimalRow['valuationBasis'] =
        'UNWEIGHED';

      if (g.estimatedValueEtb !== null && g.estimatedValueEtb >= 0) {
        estimatedValueEtb = roundMoney(g.estimatedValueEtb);
        valuationBasis = 'CUSTOM_APPRAISAL';
        customAppraisedCount += 1;
        if (g.currentWeightKg !== null) weighedActiveCount += 1;
      } else if (g.currentWeightKg !== null && g.currentWeightKg > 0) {
        estimatedValueEtb = roundMoney(g.currentWeightKg * liveWeightRate);
        valuationBasis = 'WEIGHT_RATE';
        weighedActiveCount += 1;
      } else {
        unweighedCount += 1;
      }

      totalEstimatedValueEtb = roundMoney(
        totalEstimatedValueEtb + estimatedValueEtb
      );

      return {
        goatId: g.id,
        tagNumber: g.tagNumber,
        name: g.name,
        sex: g.sex,
        breed: g.breed,
        status: g.status,
        currentWeightKg: g.currentWeightKg,
        acquisitionPriceEtb: g.acquisitionPriceEtb,
        customEstimatedValueEtb: g.estimatedValueEtb,
        estimatedValueEtb,
        valuationBasis,
      };
    })
    .sort((a, b) => b.estimatedValueEtb - a.estimatedValueEtb);

  const recordedGoatPurchaseInvestmentEtb = roundMoney(
    uniqueTransactions
      .filter((t) => t.category === 'GOAT_PURCHASE' && t.type === 'EXPENSE')
      .reduce((acc, t) => acc + t.amountEtb, 0)
  );

  return {
    asOfDate,
    currency,
    filtersApplied: {
      search: filters.search ?? '',
      type: filters.type ?? 'ALL',
      category: filters.category ?? 'ALL',
      classification: filters.classification ?? 'ALL',
      paymentMethod: filters.paymentMethod ?? 'ALL',
      year: filters.year ?? null,
      month: filters.month ?? null,
      hasReceipt: filters.hasReceipt ?? 'ALL',
    },
    summary: {
      ...allSummary,
      deduplicatedSourceCount: uniqueTransactions.length,
    },
    filteredSummary: {
      totalIncomeEtb: filteredSum.totalIncomeEtb,
      cashExpensesEtb: filteredSum.cashExpensesEtb,
      investmentsEtb: filteredSum.investmentsEtb,
      operatingProfitLossEtb: filteredSum.operatingProfitLossEtb,
      netCashFlowAfterInvestmentsEtb: filteredSum.netCashFlowAfterInvestmentsEtb,
      transactionCount: filteredSum.transactionCount,
    },
    incomeByCategory,
    expensesByCategory,
    monthlyReports,
    annualReports,
    availableYears,
    transactions: filteredTransactions,
    livestockValuation: {
      note: 'Non-cash estimated biological asset value of active on-farm goats. Excluded from Profit & Loss, Income, Cash Expenses, and Investments.',
      liveWeightRateEtbPerKg: liveWeightRate,
      activeHerdCount: activeLivestock.length,
      weighedActiveCount,
      customAppraisedCount,
      unweighedCount,
      totalEstimatedValueEtb,
      recordedGoatPurchaseInvestmentEtb,
      animals,
    },
  };
}
