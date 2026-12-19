export type TransactionTypeValue = 'INCOME' | 'EXPENSE';

export type FinancialClassificationValue =
  | 'OPERATING_INCOME'
  | 'CASH_EXPENSE'
  | 'INVESTMENT';

export type IncomeCategoryValue =
  | 'GOAT_SALE'
  | 'KID_SALE'
  | 'MILK_SALE'
  | 'MANURE_SALE'
  | 'OTHER';

export type ExpenseCategoryValue =
  | 'GOAT_PURCHASE'
  | 'FEED'
  | 'MEDICINE'
  | 'VACCINE'
  | 'VETERINARY'
  | 'DEWORMER'
  | 'CONSTRUCTION'
  | 'INFRASTRUCTURE'
  | 'EQUIPMENT'
  | 'LABOR'
  | 'TRANSPORT'
  | 'OTHER';

export type TransactionCategoryValue =
  | IncomeCategoryValue
  | ExpenseCategoryValue;

export type PaymentMethodValue =
  | 'CASH'
  | 'BANK_TRANSFER'
  | 'MOBILE_MONEY'
  | 'CREDIT'
  | 'OTHER';

export interface FinanceTransactionItem {
  id: string;
  transactionDate: string;
  type: TransactionTypeValue;
  category: string;
  classification: FinancialClassificationValue;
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

export interface FinancePeriodSummaryRow {
  period: string;
  incomeEtb: number;
  cashExpensesEtb: number;
  investmentsEtb: number;
  totalOutflowsEtb: number;
  operatingProfitLossEtb: number;
  netCashFlowEtb: number;
  transactionCount: number;
}

export interface FinanceCategoryBreakdownRow {
  category: string;
  type: TransactionTypeValue;
  classification: FinancialClassificationValue;
  totalEtb: number;
  count: number;
  sharePct: number;
}

export interface LivestockValuationAnimal {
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

export interface FinanceOverviewResponse {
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
  incomeByCategory: FinanceCategoryBreakdownRow[];
  expensesByCategory: FinanceCategoryBreakdownRow[];
  monthlyReports: FinancePeriodSummaryRow[];
  annualReports: FinancePeriodSummaryRow[];
  availableYears: string[];
  transactions: FinanceTransactionItem[];
  livestockValuation: {
    note: string;
    liveWeightRateEtbPerKg: number;
    activeHerdCount: number;
    weighedActiveCount: number;
    customAppraisedCount: number;
    unweighedCount: number;
    totalEstimatedValueEtb: number;
    recordedGoatPurchaseInvestmentEtb: number;
    animals: LivestockValuationAnimal[];
  };
}
