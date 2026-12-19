import {
  computeFinanceOverview,
  type FinanceTransactionSource,
} from '../finance/finance.calculator.js';
import { calculateAgeSummary } from '../goats/goats.service.js';
import {
  computeWeightOverview,
  type WeightGoatSource,
  type WeightRecordSource,
} from '../nutrition/nutrition.calculator.js';

const MS_PER_DAY = 86_400_000;
const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function toIsoDate(date: Date): string {
  return startOfUtcDay(date).toISOString().slice(0, 10);
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function inDateRange(
  date: Date | null | undefined,
  start?: Date,
  end?: Date
): boolean {
  if (!date) return false;
  const ms = startOfUtcDay(date).getTime();
  if (start && ms < startOfUtcDay(start).getTime()) return false;
  if (end && ms > startOfUtcDay(end).getTime()) return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Source Interfaces (Real Database Projections)                       */
/* ------------------------------------------------------------------ */

export interface ReportGoatSource {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: string;
  breed: string;
  dateOfBirth: Date | null;
  isBirthDateEstimated: boolean;
  acquisitionDate: Date | null;
  acquisitionSource: string;
  initialWeightKg: number | null;
  status: string;
  penName: string | null;
  soldAt: Date | null;
  deceasedAt: Date | null;
  createdAt: Date;
  hasBirthRecord: boolean;
  latestKiddingDate: Date | null;
  birthCount: number;
}

export interface ReportBirthSource {
  id: string;
  motherId: string;
  motherTagNumber: string;
  motherName: string | null;
  fatherId: string | null;
  fatherTagNumber: string | null;
  fatherName: string | null;
  kiddingDate: Date;
  birthTime: string | null;
  birthType: string;
  deliveryType: string;
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
  attendedByName: string | null;
  kids: Array<{
    id: string;
    kidTagNumber: string;
    kidGoatId: string | null;
    kidGoatStatus: string | null;
    temporaryName: string | null;
    sex: string;
    birthWeightKg: number | null;
    birthStatus: string;
    colostrumGiven: boolean;
  }>;
}

export interface ReportDeathSource {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  goatSex: string;
  goatBreed: string;
  deathDate: Date;
  causeCategory: string;
  causeDetail: string | null;
  necropsyPerformed: boolean;
  necropsyFindings: string | null;
  disposalMethod: string | null;
  estimatedLossEtb: number | null;
  recordedByName: string | null;
}

export interface ReportPregnancySource {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  checkDate: Date;
  status: string;
  confirmationMethod: string;
  expectedKiddingDate: Date | null;
  estimatedFetusCount: number | null;
  complicationsObserved: boolean;
  complicationNotes: string | null;
  checkedByName: string | null;
  notes: string | null;
}

export interface ReportVaccinationSource {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  vaccineName: string;
  diseaseTarget: string;
  protocolId: string | null;
  dosage: string | null;
  batchNumber: string | null;
  administeredDate: Date;
  nextDueDate: Date | null;
  costEtb: number | null;
  administeredByName: string | null;
}

export interface ReportHealthSource {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  recordedAt: Date;
  examinationType: string;
  symptomSummary: string;
  diagnosis: string | null;
  severity: string;
  temperatureC: number | null;
  quarantineRequired: boolean;
  status: string;
  treatmentOutcome: string | null;
  isVetExam: boolean;
  examinerName: string | null;
}

export interface ReportFeedingSource {
  id: string;
  goatId: string | null;
  goatTagNumber: string | null;
  goatName: string | null;
  penGroup: string | null;
  feedingDate: Date;
  feedType: string;
  forageSource: string | null;
  concentrateType: string | null;
  quantity: number;
  unit: string;
  totalCostEtb: number | null;
  recordedByName: string | null;
}

export interface ReportsDataset {
  asOf: Date;
  currency: string;
  farmName: string;
  farmLocation: string;
  goats: ReportGoatSource[];
  births: ReportBirthSource[];
  deaths: ReportDeathSource[];
  pregnancies: ReportPregnancySource[];
  vaccinations: ReportVaccinationSource[];
  healthRecords: ReportHealthSource[];
  weightRecords: WeightRecordSource[];
  feedingRecords: ReportFeedingSource[];
  financialTransactions: FinanceTransactionSource[];
}

export interface ReportsFilters {
  startDate?: Date;
  endDate?: Date;
  goatId?: string;
}

/* ------------------------------------------------------------------ */
/* Output DTO Interfaces (15 Complete Reports)                         */
/* ------------------------------------------------------------------ */

export interface ReportsOverviewDto {
  generatedAt: string;
  asOfDate: string;
  currency: string;
  farmName: string;
  farmLocation: string;
  filters: {
    startDate: string | null;
    endDate: string | null;
    goatId: string | null;
    goatLabel: string | null;
  };
  permissions: {
    canViewFinance: boolean;
  };
  dataQualityOverview: {
    totalGoatsEvaluated: number;
    confirmedDobCount: number;
    estimatedDobCount: number;
    unknownDobCount: number;
    unknownSexCount: number;
    confirmedPregnanciesCount: number;
    suspectedOrUnconfirmedPregnanciesCount: number;
    estimatedWeightRecordsCount: number;
    measuredWeightRecordsCount: number;
  };
  reports: {
    // 1. Total Herd Population
    totalHerdPopulation: {
      activeOnFarmTotal: number;
      offFarmTotal: number;
      allRegisteredTotal: number;
      registeredInDateRangeCount: number;
      byStatus: Array<{ status: string; count: number; isOnFarm: boolean }>;
      byPen: Array<{ penName: string; count: number }>;
      certainty: {
        confirmedDob: number;
        estimatedDob: number;
        unknownDob: number;
        confirmedSex: number;
        unknownSex: number;
        confirmedBreed: number;
        unknownBreed: number;
      };
    };
    // 2. Goat Population by Sex
    populationBySex: {
      activeTotal: number;
      confirmedSexTotal: number;
      unknownSexTotal: number;
      rows: Array<{
        sex: string;
        activeCount: number;
        sharePct: number;
        historicalTotalCount: number;
        certainty: 'CONFIRMED' | 'UNKNOWN';
      }>;
    };
    // 3. Goat Population by Age
    populationByAge: {
      activeTotal: number;
      confirmedDobCount: number;
      estimatedDobCount: number;
      unknownDobCount: number;
      rows: Array<{
        bracket: string;
        activeCount: number;
        sharePct: number;
        confirmedDobCount: number;
        estimatedDobCount: number;
        unknownDobCount: number;
      }>;
    };
    // 4. Birth History
    birthHistory: {
      totalKiddings: number;
      totalKidsBorn: number;
      liveKidsCount: number;
      stillbornCount: number;
      confirmedBirthTimeCount: number;
      unknownBirthTimeCount: number;
      knownSireCount: number;
      unknownOrExternalSireCount: number;
      byDeliveryType: Array<{ deliveryType: string; count: number }>;
      byBirthType: Array<{ birthType: string; count: number }>;
      rows: Array<{
        id: string;
        kiddingDate: string;
        birthTime: string | null;
        motherId: string;
        motherTagNumber: string;
        motherName: string | null;
        fatherTagNumber: string | null;
        birthType: string;
        deliveryType: string;
        totalKidsBorn: number;
        liveKidsCount: number;
        stillbornCount: number;
        complications: string | null;
        certaintyLabel: 'CONFIRMED' | 'PARTIAL_UNKNOWN_DETAILS';
      }>;
    };
    // 5. Death History
    deathHistory: {
      totalDeaths: number;
      necropsyConfirmedCount: number;
      clinicalUnconfirmedCount: number;
      unknownCauseCount: number;
      totalEstimatedLossEtb: number;
      byCause: Array<{
        causeCategory: string;
        count: number;
        necropsyCount: number;
      }>;
      rows: Array<{
        id: string;
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        deathDate: string;
        causeCategory: string;
        causeDetail: string | null;
        necropsyPerformed: boolean;
        estimatedLossEtb: number | null;
        certaintyLabel:
          | 'NECROPSY_CONFIRMED'
          | 'CLINICAL_ASSESSMENT'
          | 'UNKNOWN_CAUSE';
      }>;
    };
    // 6. Pregnancy History
    pregnancyHistory: {
      totalChecks: number;
      confirmedCount: number;
      suspectedOrEstimatedCount: number;
      unknownMethodCount: number;
      miscarriedCount: number;
      completedCount: number;
      byStatus: Array<{ status: string; count: number }>;
      byMethod: Array<{ method: string; count: number }>;
      rows: Array<{
        id: string;
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        checkDate: string;
        status: string;
        confirmationMethod: string;
        expectedKiddingDate: string | null;
        estimatedFetusCount: number | null;
        complicationsObserved: boolean;
        certaintyLabel: 'CONFIRMED' | 'ESTIMATED_OR_SUSPECTED' | 'UNKNOWN';
      }>;
    };
    // 7. Pregnancy Losses
    pregnancyLosses: {
      totalLossEvents: number;
      miscarriagesCount: number;
      stillbirthsCount: number;
      neonatalDeathsCount: number;
      documentedCauseCount: number;
      unknownCauseCount: number;
      rows: Array<{
        id: string;
        eventDate: string;
        lossType: 'MISCARRIAGE' | 'STILLBIRTH_OR_NEONATAL';
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        kidsLostCount: number;
        notes: string | null;
        certaintyLabel: 'CONFIRMED_RECORD' | 'CAUSE_UNSPECIFIED';
      }>;
    };
    // 8. Mother Reproductive Performance
    motherReproductivePerformance: {
      mothersEvaluatedCount: number;
      averageLiveKidsPerBirth: number;
      overallBirthSuccessRatePct: number;
      rows: Array<{
        goatId: string;
        tagNumber: string;
        name: string | null;
        status: string;
        ageCertainty: 'CONFIRMED' | 'ESTIMATED' | 'UNKNOWN';
        totalPregnancies: number;
        confirmedPregnancies: number;
        miscarriages: number;
        totalBirths: number;
        totalKidsBorn: number;
        liveKidsBorn: number;
        stillbornKids: number;
        survivingKids: number;
        avgLitterSize: number;
        liveRatePct: number | null;
      }>;
    };
    // 9. Kid Survival Rate
    kidSurvivalRate: {
      totalKidsBorn: number;
      aliveAtBirthCount: number;
      stillbornCount: number;
      diedNeonatalCount: number;
      postNeonatalDeceasedCount: number;
      currentlySurvivingCount: number;
      unlinkedOutcomeCount: number;
      birthSurvivalRatePct: number;
      overallConfirmedSurvivalRatePct: number;
      byBirthType: Array<{
        birthType: string;
        totalKids: number;
        survivingKids: number;
        survivalRatePct: number;
      }>;
      byDeliveryType: Array<{
        deliveryType: string;
        totalKids: number;
        survivingKids: number;
        survivalRatePct: number;
      }>;
      rows: Array<{
        id: string;
        kiddingDate: string;
        motherTagNumber: string;
        kidTagNumber: string;
        kidGoatId: string | null;
        sex: string;
        birthWeightKg: number | null;
        birthStatus: string;
        currentOutcome:
          | 'SURVIVING'
          | 'STILLBORN'
          | 'DIED_NEONATAL'
          | 'DECEASED_LATER'
          | 'UNLINKED_ALIVE_AT_BIRTH';
        certaintyLabel: 'CONFIRMED_LINKED' | 'UNLINKED_FIELD_RECORD';
      }>;
    };
    // 10. Vaccination History
    vaccinationHistory: {
      totalDoses: number;
      uniqueGoatsVaccinated: number;
      protocolScheduledCount: number;
      unscheduledOrManualCount: number;
      overdueBoostersCount: number;
      totalRecordedCostEtb: number;
      unpricedDosesCount: number;
      byDiseaseTarget: Array<{ diseaseTarget: string; doses: number }>;
      rows: Array<{
        id: string;
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        administeredDate: string;
        vaccineName: string;
        diseaseTarget: string;
        dosage: string | null;
        batchNumber: string | null;
        nextDueDate: string | null;
        costEtb: number | null;
        scheduleCertainty: 'PROTOCOL_SCHEDULED' | 'MANUAL_ENTRY';
      }>;
    };
    // 11. Disease History
    diseaseHistory: {
      totalCases: number;
      vetConfirmedDiagnosisCount: number;
      presumptiveOrUndiagnosedCount: number;
      quarantinedCasesCount: number;
      openCasesCount: number;
      recoveredCasesCount: number;
      fatalCasesCount: number;
      byDiagnosis: Array<{
        diagnosis: string;
        cases: number;
        vetConfirmedCount: number;
        unconfirmedCount: number;
      }>;
      rows: Array<{
        id: string;
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        recordedAt: string;
        symptomSummary: string;
        diagnosis: string | null;
        severity: string;
        status: string;
        quarantineRequired: boolean;
        isVetExam: boolean;
        certaintyLabel: 'VET_CONFIRMED' | 'PRESUMPTIVE_OR_UNCONFIRMED';
      }>;
    };
    // 12. Weight Development
    weightDevelopment: {
      totalMeasurements: number;
      trackedGoatsCount: number;
      measuredScaleOrTapeCount: number;
      estimatedMethodCount: number;
      averageWeightKg: number | null;
      averageDailyGainGrams: number | null;
      unexpectedLossAlertsCount: number;
      cohorts: Array<{
        cohort: string;
        goatCount: number;
        averageLatestWeightKg: number | null;
        averageGainKg: number | null;
        averageAdgGramsPerDay: number | null;
      }>;
      individualRows: Array<{
        goatId: string;
        tagNumber: string;
        name: string | null;
        initialWeightKg: number | null;
        latestWeightKg: number | null;
        totalGainKg: number | null;
        overallAdgGramsPerDay: number | null;
        measurementCount: number;
        trend: string;
        latestMethod: string | null;
        certaintyLabel: 'MEASURED' | 'INCLUDES_ESTIMATED' | 'NO_RECORDS';
      }>;
    };
    // 13. Feeding Expenses
    feedingExpenses: {
      totalFeedingLogs: number;
      logsWithRecordedCost: number;
      unpricedLogsCount: number;
      totalFeedingLogCostEtb: number;
      standaloneFeedTransactionsEtb: number;
      combinedActualFeedExpenseEtb: number;
      byFeedType: Array<{
        feedType: string;
        entriesCount: number;
        recordedCostEtb: number;
        unpricedCount: number;
        unitSummary: string;
      }>;
      byMonth: Array<{
        month: string;
        entriesCount: number;
        recordedCostEtb: number;
      }>;
      rows: Array<{
        id: string;
        feedingDate: string;
        feedType: string;
        quantity: number;
        unit: string;
        targetLabel: string;
        goatId: string | null;
        recordedCostEtb: number | null;
        costCertainty: 'RECORDED_COST' | 'NOT_PRICED_ESTIMATED_ZERO';
      }>;
    };
    // 14. Monthly Expenses (null when !canViewFinance)
    monthlyExpenses: {
      totalCashExpensesEtb: number;
      totalInvestmentsEtb: number;
      totalOutflowsEtb: number;
      byMonth: Array<{
        month: string;
        cashExpensesEtb: number;
        investmentsEtb: number;
        totalOutflowsEtb: number;
        transactionCount: number;
      }>;
      byCategory: Array<{
        category: string;
        classification: string;
        totalEtb: number;
        count: number;
        sharePct: number;
      }>;
    } | null;
    // 15. Annual Financial Performance (null when !canViewFinance)
    annualFinancialPerformance: {
      totalIncomeEtb: number;
      totalCashExpensesEtb: number;
      totalInvestmentsEtb: number;
      operatingProfitLossEtb: number;
      netCashFlowAfterInvestmentsEtb: number;
      operatingStatus: 'PROFIT' | 'LOSS' | 'BREAK_EVEN';
      years: Array<{
        year: string;
        incomeEtb: number;
        cashExpensesEtb: number;
        investmentsEtb: number;
        operatingProfitLossEtb: number;
        netCashFlowEtb: number;
        transactionCount: number;
      }>;
      incomeByCategory: Array<{
        category: string;
        totalEtb: number;
        count: number;
        sharePct: number;
      }>;
    } | null;
  };
}

/* ------------------------------------------------------------------ */
/* Pure Computation Engine                                             */
/* ------------------------------------------------------------------ */

export function computeReportsOverview(
  dataset: ReportsDataset,
  filters: ReportsFilters = {},
  canViewFinance = true
): ReportsOverviewDto {
  const asOfDay = startOfUtcDay(dataset.asOf);
  const asOfDate = toIsoDate(asOfDay);
  const { startDate, endDate, goatId } = filters;

  const selectedGoat = goatId
    ? dataset.goats.find((g) => g.id === goatId) ?? null
    : null;

  const scopedGoats = goatId
    ? dataset.goats.filter((g) => g.id === goatId)
    : dataset.goats;

  const activeGoats = scopedGoats.filter(
    (g) => !OFF_FARM_STATUSES.has(g.status)
  );
  const offFarmGoats = scopedGoats.filter((g) =>
    OFF_FARM_STATUSES.has(g.status)
  );

  // 1. Total Herd Population
  const registeredInDateRange = scopedGoats.filter((g) => {
    const refDate = g.acquisitionDate ?? g.dateOfBirth ?? g.createdAt;
    return startDate || endDate
      ? inDateRange(refDate, startDate, endDate)
      : true;
  });

  const statusMap = new Map<string, number>();
  const penMap = new Map<string, number>();
  let confirmedDob = 0;
  let estimatedDob = 0;
  let unknownDob = 0;
  let confirmedSex = 0;
  let unknownSex = 0;
  let confirmedBreed = 0;
  let unknownBreed = 0;

  for (const g of scopedGoats) {
    statusMap.set(g.status, (statusMap.get(g.status) ?? 0) + 1);
  }
  for (const g of activeGoats) {
    const pen = g.penName?.trim() || 'Unassigned Pen';
    penMap.set(pen, (penMap.get(pen) ?? 0) + 1);

    if (!g.dateOfBirth) unknownDob += 1;
    else if (g.isBirthDateEstimated) estimatedDob += 1;
    else confirmedDob += 1;

    if (g.sex === 'UNKNOWN') unknownSex += 1;
    else confirmedSex += 1;

    if (!g.breed || g.breed.trim().toLowerCase() === 'unknown') {
      unknownBreed += 1;
    } else {
      confirmedBreed += 1;
    }
  }

  // 2. Goat Population by Sex
  const sexOrder = ['FEMALE', 'MALE', 'CASTRATED', 'UNKNOWN'];
  const sexRows = sexOrder.map((sex) => {
    const activeCount = activeGoats.filter((g) => g.sex === sex).length;
    const historicalTotalCount = scopedGoats.filter((g) => g.sex === sex).length;
    return {
      sex,
      activeCount,
      sharePct:
        activeGoats.length > 0
          ? round1((activeCount / activeGoats.length) * 100)
          : 0,
      historicalTotalCount,
      certainty: (sex === 'UNKNOWN' ? 'UNKNOWN' : 'CONFIRMED') as
        | 'CONFIRMED'
        | 'UNKNOWN',
    };
  });

  // 3. Goat Population by Age (explicitly separating confirmed vs estimated vs unknown DOB)
  const ageBrackets = [
    { label: '0–3 months (Pre-weaning Kids)', minM: 0, maxM: 3 },
    { label: '3–6 months (Weaning Kids)', minM: 3, maxM: 6 },
    { label: '6–12 months (Juveniles)', minM: 6, maxM: 12 },
    { label: '12–24 months (Young Adults)', minM: 12, maxM: 24 },
    { label: '24+ months (Mature Adults)', minM: 24, maxM: Number.POSITIVE_INFINITY },
    { label: 'Unknown Age (No Birth Date)', minM: -1, maxM: -1 },
  ];

  const ageCounters = ageBrackets.map((b) => ({
    bracket: b.label,
    activeCount: 0,
    confirmedDobCount: 0,
    estimatedDobCount: 0,
    unknownDobCount: 0,
  }));

  for (const g of activeGoats) {
    if (!g.dateOfBirth) {
      ageCounters[5].activeCount += 1;
      ageCounters[5].unknownDobCount += 1;
      continue;
    }
    const { ageMonths } = calculateAgeSummary(g.dateOfBirth, asOfDay);
    const months = ageMonths ?? 0;
    const idx = ageBrackets.findIndex(
      (b, i) => i < 5 && months >= b.minM && months < b.maxM
    );
    const target = idx >= 0 ? ageCounters[idx] : ageCounters[4];
    target.activeCount += 1;
    if (g.isBirthDateEstimated) target.estimatedDobCount += 1;
    else target.confirmedDobCount += 1;
  }

  const populationByAgeRows = ageCounters.map((c) => ({
    ...c,
    sharePct:
      activeGoats.length > 0
        ? round1((c.activeCount / activeGoats.length) * 100)
        : 0,
  }));

  // 4. Birth History
  const filteredBirths = dataset.births
    .filter((b) => {
      if (startDate || endDate) {
        if (!inDateRange(b.kiddingDate, startDate, endDate)) return false;
      }
      if (goatId) {
        const matchesKid = b.kids.some((k) => k.kidGoatId === goatId);
        if (b.motherId !== goatId && b.fatherId !== goatId && !matchesKid) {
          return false;
        }
      }
      return true;
    })
    .sort((a, b) => b.kiddingDate.getTime() - a.kiddingDate.getTime());

  const deliveryCountMap = new Map<string, number>();
  const birthTypeCountMap = new Map<string, number>();
  let totalKidsBorn = 0;
  let liveKidsCount = 0;
  let stillbornCount = 0;
  let confirmedBirthTimeCount = 0;
  let unknownBirthTimeCount = 0;
  let knownSireCount = 0;
  let unknownOrExternalSireCount = 0;

  for (const b of filteredBirths) {
    deliveryCountMap.set(
      b.deliveryType,
      (deliveryCountMap.get(b.deliveryType) ?? 0) + 1
    );
    birthTypeCountMap.set(
      b.birthType,
      (birthTypeCountMap.get(b.birthType) ?? 0) + 1
    );
    totalKidsBorn += b.totalKidsBorn;
    liveKidsCount += b.liveKidsCount;
    stillbornCount += b.stillbornCount;
    if (b.birthTime) confirmedBirthTimeCount += 1;
    else unknownBirthTimeCount += 1;
    if (b.fatherId) knownSireCount += 1;
    else unknownOrExternalSireCount += 1;
  }

  // 5. Death History
  const filteredDeaths = dataset.deaths
    .filter((d) => {
      if ((startDate || endDate) && !inDateRange(d.deathDate, startDate, endDate)) {
        return false;
      }
      if (goatId && d.goatId !== goatId) return false;
      return true;
    })
    .sort((a, b) => b.deathDate.getTime() - a.deathDate.getTime());

  let necropsyConfirmedCount = 0;
  let clinicalUnconfirmedCount = 0;
  let unknownCauseCount = 0;
  let totalEstimatedLossEtb = 0;
  const deathCauseMap = new Map<string, { count: number; necropsy: number }>();

  const deathRows = filteredDeaths.map((d) => {
    totalEstimatedLossEtb = round2(
      totalEstimatedLossEtb + (d.estimatedLossEtb ?? 0)
    );
    const causeBucket = deathCauseMap.get(d.causeCategory) ?? {
      count: 0,
      necropsy: 0,
    };
    causeBucket.count += 1;
    if (d.necropsyPerformed) causeBucket.necropsy += 1;
    deathCauseMap.set(d.causeCategory, causeBucket);

    let certaintyLabel:
      | 'NECROPSY_CONFIRMED'
      | 'CLINICAL_ASSESSMENT'
      | 'UNKNOWN_CAUSE';
    if (d.causeCategory === 'UNKNOWN') {
      unknownCauseCount += 1;
      certaintyLabel = 'UNKNOWN_CAUSE';
    } else if (d.necropsyPerformed) {
      necropsyConfirmedCount += 1;
      certaintyLabel = 'NECROPSY_CONFIRMED';
    } else {
      clinicalUnconfirmedCount += 1;
      certaintyLabel = 'CLINICAL_ASSESSMENT';
    }

    return {
      id: d.id,
      goatId: d.goatId,
      tagNumber: d.tagNumber,
      goatName: d.goatName,
      deathDate: toIsoDate(d.deathDate),
      causeCategory: d.causeCategory,
      causeDetail: d.causeDetail,
      necropsyPerformed: d.necropsyPerformed,
      estimatedLossEtb: d.estimatedLossEtb,
      certaintyLabel,
    };
  });

  // 6. Pregnancy History
  const filteredPregnancies = dataset.pregnancies
    .filter((p) => {
      if ((startDate || endDate) && !inDateRange(p.checkDate, startDate, endDate)) {
        return false;
      }
      if (goatId && p.goatId !== goatId) return false;
      return true;
    })
    .sort((a, b) => b.checkDate.getTime() - a.checkDate.getTime());

  const pregStatusMap = new Map<string, number>();
  const pregMethodMap = new Map<string, number>();
  let confirmedPregCount = 0;
  let suspectedOrEstPregCount = 0;
  let unknownMethodPregCount = 0;
  let miscarriedPregCount = 0;
  let completedPregCount = 0;

  const pregRows = filteredPregnancies.map((p) => {
    pregStatusMap.set(p.status, (pregStatusMap.get(p.status) ?? 0) + 1);
    pregMethodMap.set(
      p.confirmationMethod,
      (pregMethodMap.get(p.confirmationMethod) ?? 0) + 1
    );
    if (p.status === 'MISCARRIED') miscarriedPregCount += 1;
    if (p.status === 'COMPLETED') completedPregCount += 1;

    let certaintyLabel: 'CONFIRMED' | 'ESTIMATED_OR_SUSPECTED' | 'UNKNOWN';
    if (p.confirmationMethod === 'UNKNOWN') {
      unknownMethodPregCount += 1;
      certaintyLabel = 'UNKNOWN';
    } else if (
      p.status === 'SUSPECTED' ||
      p.confirmationMethod === 'OBSERVATION'
    ) {
      suspectedOrEstPregCount += 1;
      certaintyLabel = 'ESTIMATED_OR_SUSPECTED';
    } else {
      confirmedPregCount += 1;
      certaintyLabel = 'CONFIRMED';
    }

    return {
      id: p.id,
      goatId: p.goatId,
      tagNumber: p.tagNumber,
      goatName: p.goatName,
      checkDate: toIsoDate(p.checkDate),
      status: p.status,
      confirmationMethod: p.confirmationMethod,
      expectedKiddingDate: p.expectedKiddingDate
        ? toIsoDate(p.expectedKiddingDate)
        : null,
      estimatedFetusCount: p.estimatedFetusCount,
      complicationsObserved: p.complicationsObserved,
      certaintyLabel,
    };
  });

  // 7. Pregnancy Losses (Miscarriages + Stillbirths / Neonatal deaths)
  const lossRows: ReportsOverviewDto['reports']['pregnancyLosses']['rows'] = [];
  let miscarriagesCount = 0;
  let stillbirthsLossCount = 0;
  let neonatalDeathsCount = 0;
  let documentedLossCause = 0;
  let unknownLossCause = 0;

  for (const p of filteredPregnancies) {
    if (p.status === 'MISCARRIED') {
      miscarriagesCount += 1;
      const reason = p.complicationNotes?.trim() || p.notes?.trim() || null;
      if (reason) documentedLossCause += 1;
      else unknownLossCause += 1;

      lossRows.push({
        id: `loss-preg-${p.id}`,
        eventDate: toIsoDate(p.checkDate),
        lossType: 'MISCARRIAGE',
        goatId: p.goatId,
        tagNumber: p.tagNumber,
        goatName: p.goatName,
        kidsLostCount: p.estimatedFetusCount ?? 1,
        notes: reason,
        certaintyLabel: reason ? 'CONFIRMED_RECORD' : 'CAUSE_UNSPECIFIED',
      });
    }
  }

  for (const b of filteredBirths) {
    const neonatalInBirth = b.kids.filter(
      (k) => k.birthStatus === 'DIED_NEONATAL'
    ).length;
    const lost = b.stillbornCount + neonatalInBirth;
    if (lost > 0) {
      stillbirthsLossCount += b.stillbornCount;
      neonatalDeathsCount += neonatalInBirth;
      const reason = b.complications?.trim() || null;
      if (reason) documentedLossCause += 1;
      else unknownLossCause += 1;

      lossRows.push({
        id: `loss-birth-${b.id}`,
        eventDate: toIsoDate(b.kiddingDate),
        lossType: 'STILLBIRTH_OR_NEONATAL',
        goatId: b.motherId,
        tagNumber: b.motherTagNumber,
        goatName: b.motherName,
        kidsLostCount: lost,
        notes:
          reason ??
          `${b.stillbornCount} stillborn, ${neonatalInBirth} neonatal death(s)`,
        certaintyLabel: reason ? 'CONFIRMED_RECORD' : 'CAUSE_UNSPECIFIED',
      });
    }
  }
  lossRows.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  // 8. Mother Reproductive Performance
  const motherCandidates = dataset.goats.filter((g) => {
    if (goatId) return g.id === goatId && g.sex === 'FEMALE';
    return (
      g.sex === 'FEMALE' &&
      (g.birthCount > 0 ||
        dataset.pregnancies.some((p) => p.goatId === g.id) ||
        dataset.births.some((b) => b.motherId === g.id))
    );
  });

  const motherRows = motherCandidates.map((m) => {
    const mPregs = filteredPregnancies.filter((p) => p.goatId === m.id);
    const mBirths = filteredBirths.filter((b) => b.motherId === m.id);
    const mKidsBorn = mBirths.reduce((s, b) => s + b.totalKidsBorn, 0);
    const mLiveKids = mBirths.reduce((s, b) => s + b.liveKidsCount, 0);
    const mStillborn = mBirths.reduce((s, b) => s + b.stillbornCount, 0);
    const mSurvivingKids = mBirths.reduce(
      (s, b) =>
        s +
        b.kids.filter(
          (k) =>
            k.birthStatus === 'ALIVE' &&
            k.kidGoatStatus !== 'DECEASED' &&
            k.kidGoatStatus !== 'MISSING'
        ).length,
      0
    );

    const ageCertainty: 'CONFIRMED' | 'ESTIMATED' | 'UNKNOWN' = !m.dateOfBirth
      ? 'UNKNOWN'
      : m.isBirthDateEstimated
        ? 'ESTIMATED'
        : 'CONFIRMED';

    return {
      goatId: m.id,
      tagNumber: m.tagNumber,
      name: m.name,
      status: m.status,
      ageCertainty,
      totalPregnancies: mPregs.length,
      confirmedPregnancies: mPregs.filter(
        (p) => p.status === 'CONFIRMED' || p.status === 'COMPLETED'
      ).length,
      miscarriages: mPregs.filter((p) => p.status === 'MISCARRIED').length,
      totalBirths: mBirths.length,
      totalKidsBorn: mKidsBorn,
      liveKidsBorn: mLiveKids,
      stillbornKids: mStillborn,
      survivingKids: mSurvivingKids,
      avgLitterSize:
        mBirths.length > 0 ? round2(mKidsBorn / mBirths.length) : 0,
      liveRatePct:
        mKidsBorn > 0 ? round1((mLiveKids / mKidsBorn) * 100) : null,
    };
  });

  const totalMotherBirths = motherRows.reduce((s, r) => s + r.totalBirths, 0);
  const totalMotherKids = motherRows.reduce((s, r) => s + r.totalKidsBorn, 0);
  const totalMotherLive = motherRows.reduce((s, r) => s + r.liveKidsBorn, 0);

  // 9. Kid Survival Rate
  let kidTotalBorn = 0;
  let kidAliveAtBirth = 0;
  let kidStillborn = 0;
  let kidDiedNeonatal = 0;
  let kidPostNeonatalDeceased = 0;
  let kidCurrentlySurviving = 0;
  let kidUnlinkedOutcome = 0;

  const byBirthTypeSurv = new Map<
    string,
    { total: number; surviving: number }
  >();
  const byDeliveryTypeSurv = new Map<
    string,
    { total: number; surviving: number }
  >();
  const kidRows: ReportsOverviewDto['reports']['kidSurvivalRate']['rows'] = [];

  for (const b of filteredBirths) {
    for (const k of b.kids) {
      if (
        goatId &&
        b.motherId !== goatId &&
        b.fatherId !== goatId &&
        k.kidGoatId !== goatId
      ) {
        continue;
      }

      kidTotalBorn += 1;
      let currentOutcome: ReportsOverviewDto['reports']['kidSurvivalRate']['rows'][number]['currentOutcome'];
      let isSurviving = false;

      if (k.birthStatus === 'STILLBORN') {
        kidStillborn += 1;
        currentOutcome = 'STILLBORN';
      } else if (k.birthStatus === 'DIED_NEONATAL') {
        kidDiedNeonatal += 1;
        currentOutcome = 'DIED_NEONATAL';
      } else {
        kidAliveAtBirth += 1;
        if (k.kidGoatId) {
          if (k.kidGoatStatus === 'DECEASED' || k.kidGoatStatus === 'MISSING') {
            kidPostNeonatalDeceased += 1;
            currentOutcome = 'DECEASED_LATER';
          } else {
            kidCurrentlySurviving += 1;
            isSurviving = true;
            currentOutcome = 'SURVIVING';
          }
        } else {
          kidUnlinkedOutcome += 1;
          kidCurrentlySurviving += 1;
          isSurviving = true;
          currentOutcome = 'UNLINKED_ALIVE_AT_BIRTH';
        }
      }

      const bt = byBirthTypeSurv.get(b.birthType) ?? { total: 0, surviving: 0 };
      bt.total += 1;
      if (isSurviving) bt.surviving += 1;
      byBirthTypeSurv.set(b.birthType, bt);

      const dt = byDeliveryTypeSurv.get(b.deliveryType) ?? {
        total: 0,
        surviving: 0,
      };
      dt.total += 1;
      if (isSurviving) dt.surviving += 1;
      byDeliveryTypeSurv.set(b.deliveryType, dt);

      kidRows.push({
        id: k.id,
        kiddingDate: toIsoDate(b.kiddingDate),
        motherTagNumber: b.motherTagNumber,
        kidTagNumber: k.kidTagNumber,
        kidGoatId: k.kidGoatId,
        sex: k.sex,
        birthWeightKg: k.birthWeightKg,
        birthStatus: k.birthStatus,
        currentOutcome,
        certaintyLabel: k.kidGoatId
          ? 'CONFIRMED_LINKED'
          : 'UNLINKED_FIELD_RECORD',
      });
    }
  }

  // 10. Vaccination History
  const filteredVax = dataset.vaccinations
    .filter((v) => {
      if (
        (startDate || endDate) &&
        !inDateRange(v.administeredDate, startDate, endDate)
      ) {
        return false;
      }
      if (goatId && v.goatId !== goatId) return false;
      return true;
    })
    .sort((a, b) => b.administeredDate.getTime() - a.administeredDate.getTime());

  const vaxGoatsSet = new Set<string>();
  const vaxDiseaseMap = new Map<string, number>();
  let vaxScheduled = 0;
  let vaxManual = 0;
  let vaxTotalCost = 0;
  let vaxUnpriced = 0;
  let vaxOverdue = 0;

  // Deduplicate booster due check by goat+diseaseTarget using latest dose
  const latestVaxByGoatTarget = new Map<string, ReportVaccinationSource>();
  for (const v of filteredVax) {
    const key = `${v.goatId}::${v.diseaseTarget.toLowerCase()}`;
    const existing = latestVaxByGoatTarget.get(key);
    if (
      !existing ||
      v.administeredDate.getTime() > existing.administeredDate.getTime()
    ) {
      latestVaxByGoatTarget.set(key, v);
    }
  }
  for (const latest of latestVaxByGoatTarget.values()) {
    if (
      latest.nextDueDate &&
      startOfUtcDay(latest.nextDueDate).getTime() < asOfDay.getTime()
    ) {
      vaxOverdue += 1;
    }
  }

  const vaxRows = filteredVax.map((v) => {
    vaxGoatsSet.add(v.goatId);
    vaxDiseaseMap.set(
      v.diseaseTarget,
      (vaxDiseaseMap.get(v.diseaseTarget) ?? 0) + 1
    );
    if (v.protocolId) vaxScheduled += 1;
    else vaxManual += 1;
    if (v.costEtb !== null) vaxTotalCost = round2(vaxTotalCost + v.costEtb);
    else vaxUnpriced += 1;

    return {
      id: v.id,
      goatId: v.goatId,
      tagNumber: v.tagNumber,
      goatName: v.goatName,
      administeredDate: toIsoDate(v.administeredDate),
      vaccineName: v.vaccineName,
      diseaseTarget: v.diseaseTarget,
      dosage: v.dosage,
      batchNumber: v.batchNumber,
      nextDueDate: v.nextDueDate ? toIsoDate(v.nextDueDate) : null,
      costEtb: v.costEtb,
      scheduleCertainty: (v.protocolId
        ? 'PROTOCOL_SCHEDULED'
        : 'MANUAL_ENTRY') as 'PROTOCOL_SCHEDULED' | 'MANUAL_ENTRY',
    };
  });

  // 11. Disease History
  const filteredHealth = dataset.healthRecords
    .filter((h) => {
      if ((startDate || endDate) && !inDateRange(h.recordedAt, startDate, endDate)) {
        return false;
      }
      if (goatId && h.goatId !== goatId) return false;
      return true;
    })
    .sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime());

  let vetConfirmedDiag = 0;
  let presumptiveDiag = 0;
  let quarantinedCases = 0;
  let openCases = 0;
  let recoveredCases = 0;
  let fatalCases = 0;
  const diseaseAggMap = new Map<
    string,
    { cases: number; vetConfirmed: number; unconfirmed: number }
  >();

  const diseaseRows = filteredHealth.map((h) => {
    const diagLabel = h.diagnosis?.trim() || 'Undiagnosed / Clinical Signs Only';
    const isConfirmed = Boolean(h.isVetExam && h.diagnosis?.trim());
    if (isConfirmed) vetConfirmedDiag += 1;
    else presumptiveDiag += 1;

    if (h.quarantineRequired) quarantinedCases += 1;
    if (h.status === 'OPEN' || h.status === 'UNDER_TREATMENT') openCases += 1;
    if (h.status === 'RECOVERED') recoveredCases += 1;
    if (h.status === 'FATAL') fatalCases += 1;

    const bucket = diseaseAggMap.get(diagLabel) ?? {
      cases: 0,
      vetConfirmed: 0,
      unconfirmed: 0,
    };
    bucket.cases += 1;
    if (isConfirmed) bucket.vetConfirmed += 1;
    else bucket.unconfirmed += 1;
    diseaseAggMap.set(diagLabel, bucket);

    return {
      id: h.id,
      goatId: h.goatId,
      tagNumber: h.tagNumber,
      goatName: h.goatName,
      recordedAt: toIsoDate(h.recordedAt),
      symptomSummary: h.symptomSummary,
      diagnosis: h.diagnosis,
      severity: h.severity,
      status: h.status,
      quarantineRequired: h.quarantineRequired,
      isVetExam: h.isVetExam,
      certaintyLabel: (isConfirmed
        ? 'VET_CONFIRMED'
        : 'PRESUMPTIVE_OR_UNCONFIRMED') as
        | 'VET_CONFIRMED'
        | 'PRESUMPTIVE_OR_UNCONFIRMED',
    };
  });

  // 12. Weight Development
  const filteredWeights = dataset.weightRecords.filter((w) => {
    if ((startDate || endDate) && !inDateRange(w.measuredAt, startDate, endDate)) {
      return false;
    }
    if (goatId && w.goatId !== goatId) return false;
    return true;
  });

  const weightGoatInputs: WeightGoatSource[] = scopedGoats.map((g) => ({
    id: g.id,
    tagNumber: g.tagNumber,
    name: g.name,
    sex: g.sex,
    breed: g.breed,
    status: g.status,
    penName: g.penName,
    primaryPhotoUrl: null,
    dateOfBirth: g.dateOfBirth,
    acquisitionDate: g.acquisitionDate,
    initialWeightKg: g.initialWeightKg,
    hasBirthRecord: g.hasBirthRecord,
    birthCount: g.birthCount,
    latestKiddingDate: g.latestKiddingDate,
  }));

  const weightOverview = computeWeightOverview({
    asOf: asOfDay,
    goats: weightGoatInputs,
    weights: filteredWeights,
  });

  let measuredScaleOrTapeCount = 0;
  let estimatedMethodCount = 0;
  const weightMethodsByGoat = new Map<string, string[]>();

  for (const w of filteredWeights) {
    if (w.measurementMethod === 'ESTIMATED') estimatedMethodCount += 1;
    else measuredScaleOrTapeCount += 1;
    const arr = weightMethodsByGoat.get(w.goatId) ?? [];
    arr.push(w.measurementMethod);
    weightMethodsByGoat.set(w.goatId, arr);
  }

  const individualWeightRows = weightOverview.reports.individualGrowth.map(
    (row) => {
      const methods = weightMethodsByGoat.get(row.goatId) ?? [];
      const hasEst = methods.includes('ESTIMATED');
      const certaintyLabel: 'MEASURED' | 'INCLUDES_ESTIMATED' | 'NO_RECORDS' =
        methods.length === 0
          ? 'NO_RECORDS'
          : hasEst
            ? 'INCLUDES_ESTIMATED'
            : 'MEASURED';

      return {
        goatId: row.goatId,
        tagNumber: row.tagNumber,
        name: row.name,
        initialWeightKg: row.initialWeightKg,
        latestWeightKg: row.latestWeightKg,
        totalGainKg: row.totalGainKg,
        overallAdgGramsPerDay: row.overallAdgGramsPerDay,
        measurementCount: row.measurementCount,
        trend: row.trend,
        latestMethod:
          methods.length > 0 ? methods[methods.length - 1] : null,
        certaintyLabel,
      };
    }
  );

  // 13. Feeding Expenses (Actual recorded FeedingRecord costs + standalone FEED FinancialTransactions without double counting)
  const filteredFeedings = dataset.feedingRecords
    .filter((f) => {
      if ((startDate || endDate) && !inDateRange(f.feedingDate, startDate, endDate)) {
        return false;
      }
      if (goatId && f.goatId !== goatId) return false;
      return true;
    })
    .sort((a, b) => b.feedingDate.getTime() - a.feedingDate.getTime());

  let logsWithRecordedCost = 0;
  let unpricedLogsCount = 0;
  let totalFeedingLogCostEtb = 0;
  const feedTypeAgg = new Map<
    string,
    {
      entriesCount: number;
      recordedCostEtb: number;
      unpricedCount: number;
      units: Map<string, number>;
    }
  >();
  const feedMonthAgg = new Map<
    string,
    { entriesCount: number; recordedCostEtb: number }
  >();

  const feedingRows = filteredFeedings.map((f) => {
    if (f.totalCostEtb !== null && f.totalCostEtb > 0) {
      logsWithRecordedCost += 1;
      totalFeedingLogCostEtb = round2(totalFeedingLogCostEtb + f.totalCostEtb);
    } else {
      unpricedLogsCount += 1;
    }

    const ft = feedTypeAgg.get(f.feedType) ?? {
      entriesCount: 0,
      recordedCostEtb: 0,
      unpricedCount: 0,
      units: new Map<string, number>(),
    };
    ft.entriesCount += 1;
    if (f.totalCostEtb !== null && f.totalCostEtb > 0) {
      ft.recordedCostEtb = round2(ft.recordedCostEtb + f.totalCostEtb);
    } else {
      ft.unpricedCount += 1;
    }
    ft.units.set(f.unit, round2((ft.units.get(f.unit) ?? 0) + f.quantity));
    feedTypeAgg.set(f.feedType, ft);

    const month = toIsoDate(f.feedingDate).slice(0, 7);
    const fm = feedMonthAgg.get(month) ?? { entriesCount: 0, recordedCostEtb: 0 };
    fm.entriesCount += 1;
    fm.recordedCostEtb = round2(fm.recordedCostEtb + (f.totalCostEtb ?? 0));
    feedMonthAgg.set(month, fm);

    return {
      id: f.id,
      feedingDate: toIsoDate(f.feedingDate),
      feedType: f.feedType,
      quantity: f.quantity,
      unit: f.unit,
      targetLabel: f.goatId
        ? `${f.goatTagNumber ?? f.goatId}${f.goatName ? ` (${f.goatName})` : ''}`
        : f.penGroup || 'Farm Group',
      goatId: f.goatId,
      recordedCostEtb: f.totalCostEtb,
      costCertainty: (f.totalCostEtb !== null
        ? 'RECORDED_COST'
        : 'NOT_PRICED_ESTIMATED_ZERO') as
        | 'RECORDED_COST'
        | 'NOT_PRICED_ESTIMATED_ZERO',
    };
  });

  // Standalone FEED transactions (not linked to FeedingRecord) so we never double count
  const standaloneFeedTxs = dataset.financialTransactions.filter(
    (t) =>
      t.type === 'EXPENSE' &&
      t.category === 'FEED' &&
      !t.feedingRecordId &&
      (!(startDate || endDate) || inDateRange(t.transactionDate, startDate, endDate)) &&
      (!goatId || t.goatId === goatId)
  );
  const standaloneFeedTransactionsEtb = round2(
    standaloneFeedTxs.reduce((s, t) => s + t.amountEtb, 0)
  );

  // 14 & 15. Financial Reports (Monthly Expenses & Annual Financial Performance)
  let monthlyExpenses: ReportsOverviewDto['reports']['monthlyExpenses'] = null;
  let annualFinancialPerformance: ReportsOverviewDto['reports']['annualFinancialPerformance'] =
    null;

  if (canViewFinance) {
    const filteredFinTxs = dataset.financialTransactions.filter((t) => {
      if (
        (startDate || endDate) &&
        !inDateRange(t.transactionDate, startDate, endDate)
      ) {
        return false;
      }
      if (goatId && t.goatId !== goatId) return false;
      return true;
    });

    const finOverview = computeFinanceOverview({
      asOf: asOfDay,
      currency: dataset.currency,
      transactions: filteredFinTxs,
      livestock: [],
    });

    monthlyExpenses = {
      totalCashExpensesEtb: finOverview.summary.cashExpensesEtb,
      totalInvestmentsEtb: finOverview.summary.investmentsEtb,
      totalOutflowsEtb: finOverview.summary.totalOutflowsEtb,
      byMonth: finOverview.monthlyReports.map((m) => ({
        month: m.period,
        cashExpensesEtb: m.cashExpensesEtb,
        investmentsEtb: m.investmentsEtb,
        totalOutflowsEtb: m.totalOutflowsEtb,
        transactionCount: m.transactionCount,
      })),
      byCategory: finOverview.expensesByCategory.map((c) => ({
        category: c.category,
        classification: c.classification,
        totalEtb: c.totalEtb,
        count: c.count,
        sharePct: c.sharePct,
      })),
    };

    annualFinancialPerformance = {
      totalIncomeEtb: finOverview.summary.totalIncomeEtb,
      totalCashExpensesEtb: finOverview.summary.cashExpensesEtb,
      totalInvestmentsEtb: finOverview.summary.investmentsEtb,
      operatingProfitLossEtb: finOverview.summary.operatingProfitLossEtb,
      netCashFlowAfterInvestmentsEtb:
        finOverview.summary.netCashFlowAfterInvestmentsEtb,
      operatingStatus: finOverview.summary.operatingStatus,
      years: finOverview.annualReports.map((a) => ({
        year: a.period,
        incomeEtb: a.incomeEtb,
        cashExpensesEtb: a.cashExpensesEtb,
        investmentsEtb: a.investmentsEtb,
        operatingProfitLossEtb: a.operatingProfitLossEtb,
        netCashFlowEtb: a.netCashFlowEtb,
        transactionCount: a.transactionCount,
      })),
      incomeByCategory: finOverview.incomeByCategory.map((c) => ({
        category: c.category,
        totalEtb: c.totalEtb,
        count: c.count,
        sharePct: c.sharePct,
      })),
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    asOfDate,
    currency: dataset.currency,
    farmName: dataset.farmName,
    farmLocation: dataset.farmLocation,
    filters: {
      startDate: startDate ? toIsoDate(startDate) : null,
      endDate: endDate ? toIsoDate(endDate) : null,
      goatId: goatId ?? null,
      goatLabel: selectedGoat
        ? `${selectedGoat.tagNumber}${selectedGoat.name ? ` (${selectedGoat.name})` : ''}`
        : null,
    },
    permissions: {
      canViewFinance,
    },
    dataQualityOverview: {
      totalGoatsEvaluated: activeGoats.length,
      confirmedDobCount: confirmedDob,
      estimatedDobCount: estimatedDob,
      unknownDobCount: unknownDob,
      unknownSexCount: unknownSex,
      confirmedPregnanciesCount: confirmedPregCount,
      suspectedOrUnconfirmedPregnanciesCount:
        suspectedOrEstPregCount + unknownMethodPregCount,
      estimatedWeightRecordsCount: estimatedMethodCount,
      measuredWeightRecordsCount: measuredScaleOrTapeCount,
    },
    reports: {
      totalHerdPopulation: {
        activeOnFarmTotal: activeGoats.length,
        offFarmTotal: offFarmGoats.length,
        allRegisteredTotal: scopedGoats.length,
        registeredInDateRangeCount: registeredInDateRange.length,
        byStatus: Array.from(statusMap.entries())
          .map(([status, count]) => ({
            status,
            count,
            isOnFarm: !OFF_FARM_STATUSES.has(status),
          }))
          .sort((a, b) => b.count - a.count),
        byPen: Array.from(penMap.entries())
          .map(([penName, count]) => ({ penName, count }))
          .sort((a, b) => b.count - a.count),
        certainty: {
          confirmedDob,
          estimatedDob,
          unknownDob,
          confirmedSex,
          unknownSex,
          confirmedBreed,
          unknownBreed,
        },
      },
      populationBySex: {
        activeTotal: activeGoats.length,
        confirmedSexTotal: confirmedSex,
        unknownSexTotal: unknownSex,
        rows: sexRows,
      },
      populationByAge: {
        activeTotal: activeGoats.length,
        confirmedDobCount: confirmedDob,
        estimatedDobCount: estimatedDob,
        unknownDobCount: unknownDob,
        rows: populationByAgeRows,
      },
      birthHistory: {
        totalKiddings: filteredBirths.length,
        totalKidsBorn,
        liveKidsCount,
        stillbornCount,
        confirmedBirthTimeCount,
        unknownBirthTimeCount,
        knownSireCount,
        unknownOrExternalSireCount,
        byDeliveryType: Array.from(deliveryCountMap.entries()).map(
          ([deliveryType, count]) => ({ deliveryType, count })
        ),
        byBirthType: Array.from(birthTypeCountMap.entries()).map(
          ([birthType, count]) => ({ birthType, count })
        ),
        rows: filteredBirths.map((b) => ({
          id: b.id,
          kiddingDate: toIsoDate(b.kiddingDate),
          birthTime: b.birthTime,
          motherId: b.motherId,
          motherTagNumber: b.motherTagNumber,
          motherName: b.motherName,
          fatherTagNumber: b.fatherTagNumber,
          birthType: b.birthType,
          deliveryType: b.deliveryType,
          totalKidsBorn: b.totalKidsBorn,
          liveKidsCount: b.liveKidsCount,
          stillbornCount: b.stillbornCount,
          complications: b.complications,
          certaintyLabel:
            b.birthTime && b.fatherId
              ? 'CONFIRMED'
              : 'PARTIAL_UNKNOWN_DETAILS',
        })),
      },
      deathHistory: {
        totalDeaths: deathRows.length,
        necropsyConfirmedCount,
        clinicalUnconfirmedCount,
        unknownCauseCount,
        totalEstimatedLossEtb,
        byCause: Array.from(deathCauseMap.entries())
          .map(([causeCategory, v]) => ({
            causeCategory,
            count: v.count,
            necropsyCount: v.necropsy,
          }))
          .sort((a, b) => b.count - a.count),
        rows: deathRows,
      },
      pregnancyHistory: {
        totalChecks: pregRows.length,
        confirmedCount: confirmedPregCount,
        suspectedOrEstimatedCount: suspectedOrEstPregCount,
        unknownMethodCount: unknownMethodPregCount,
        miscarriedCount: miscarriedPregCount,
        completedCount: completedPregCount,
        byStatus: Array.from(pregStatusMap.entries()).map(
          ([status, count]) => ({ status, count })
        ),
        byMethod: Array.from(pregMethodMap.entries()).map(
          ([method, count]) => ({ method, count })
        ),
        rows: pregRows,
      },
      pregnancyLosses: {
        totalLossEvents: lossRows.length,
        miscarriagesCount,
        stillbirthsCount: stillbirthsLossCount,
        neonatalDeathsCount,
        documentedCauseCount: documentedLossCause,
        unknownCauseCount: unknownLossCause,
        rows: lossRows,
      },
      motherReproductivePerformance: {
        mothersEvaluatedCount: motherRows.length,
        averageLiveKidsPerBirth:
          totalMotherBirths > 0
            ? round2(totalMotherLive / totalMotherBirths)
            : 0,
        overallBirthSuccessRatePct:
          totalMotherKids > 0
            ? round1((totalMotherLive / totalMotherKids) * 100)
            : 0,
        rows: motherRows,
      },
      kidSurvivalRate: {
        totalKidsBorn: kidTotalBorn,
        aliveAtBirthCount: kidAliveAtBirth,
        stillbornCount: kidStillborn,
        diedNeonatalCount: kidDiedNeonatal,
        postNeonatalDeceasedCount: kidPostNeonatalDeceased,
        currentlySurvivingCount: kidCurrentlySurviving,
        unlinkedOutcomeCount: kidUnlinkedOutcome,
        birthSurvivalRatePct:
          kidTotalBorn > 0 ? round1((kidAliveAtBirth / kidTotalBorn) * 100) : 0,
        overallConfirmedSurvivalRatePct:
          kidTotalBorn > 0
            ? round1((kidCurrentlySurviving / kidTotalBorn) * 100)
            : 0,
        byBirthType: Array.from(byBirthTypeSurv.entries()).map(
          ([birthType, b]) => ({
            birthType,
            totalKids: b.total,
            survivingKids: b.surviving,
            survivalRatePct:
              b.total > 0 ? round1((b.surviving / b.total) * 100) : 0,
          })
        ),
        byDeliveryType: Array.from(byDeliveryTypeSurv.entries()).map(
          ([deliveryType, d]) => ({
            deliveryType,
            totalKids: d.total,
            survivingKids: d.surviving,
            survivalRatePct:
              d.total > 0 ? round1((d.surviving / d.total) * 100) : 0,
          })
        ),
        rows: kidRows,
      },
      vaccinationHistory: {
        totalDoses: vaxRows.length,
        uniqueGoatsVaccinated: vaxGoatsSet.size,
        protocolScheduledCount: vaxScheduled,
        unscheduledOrManualCount: vaxManual,
        overdueBoostersCount: vaxOverdue,
        totalRecordedCostEtb: vaxTotalCost,
        unpricedDosesCount: vaxUnpriced,
        byDiseaseTarget: Array.from(vaxDiseaseMap.entries())
          .map(([diseaseTarget, doses]) => ({ diseaseTarget, doses }))
          .sort((a, b) => b.doses - a.doses),
        rows: vaxRows,
      },
      diseaseHistory: {
        totalCases: diseaseRows.length,
        vetConfirmedDiagnosisCount: vetConfirmedDiag,
        presumptiveOrUndiagnosedCount: presumptiveDiag,
        quarantinedCasesCount: quarantinedCases,
        openCasesCount: openCases,
        recoveredCasesCount: recoveredCases,
        fatalCasesCount: fatalCases,
        byDiagnosis: Array.from(diseaseAggMap.entries())
          .map(([diagnosis, d]) => ({
            diagnosis,
            cases: d.cases,
            vetConfirmedCount: d.vetConfirmed,
            unconfirmedCount: d.unconfirmed,
          }))
          .sort((a, b) => b.cases - a.cases),
        rows: diseaseRows,
      },
      weightDevelopment: {
        totalMeasurements: filteredWeights.length,
        trackedGoatsCount: weightOverview.stats.weighedGoatsCount,
        measuredScaleOrTapeCount,
        estimatedMethodCount,
        averageWeightKg: weightOverview.stats.averageCurrentWeightKg,
        averageDailyGainGrams: weightOverview.stats.averageDailyGainGrams,
        unexpectedLossAlertsCount:
          weightOverview.stats.unexpectedLossAlertsCount,
        cohorts: weightOverview.reports.herdGrowth.cohorts,
        individualRows: individualWeightRows,
      },
      feedingExpenses: {
        totalFeedingLogs: feedingRows.length,
        logsWithRecordedCost,
        unpricedLogsCount,
        totalFeedingLogCostEtb,
        standaloneFeedTransactionsEtb,
        combinedActualFeedExpenseEtb: round2(
          totalFeedingLogCostEtb + standaloneFeedTransactionsEtb
        ),
        byFeedType: Array.from(feedTypeAgg.entries())
          .map(([feedType, f]) => ({
            feedType,
            entriesCount: f.entriesCount,
            recordedCostEtb: f.recordedCostEtb,
            unpricedCount: f.unpricedCount,
            unitSummary: Array.from(f.units.entries())
              .map(([u, q]) => `${q} ${u}`)
              .join(' + '),
          }))
          .sort((a, b) => b.entriesCount - a.entriesCount),
        byMonth: Array.from(feedMonthAgg.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([month, m]) => ({
            month,
            entriesCount: m.entriesCount,
            recordedCostEtb: m.recordedCostEtb,
          })),
        rows: feedingRows,
      },
      monthlyExpenses,
      annualFinancialPerformance,
    },
  };
}
