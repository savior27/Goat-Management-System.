import type { UserRole } from '@prisma/client';
import { hasPermission } from '../../config/rbac.js';
import type {
  DashboardSummaryResponse,
  FinancialStats,
  MissingHealthRecordAlert,
  OverdueVaccinationAlert,
  PregnancyComplicationAlert,
  SickAnimalAlert,
  UpcomingDeliveryAlert,
} from './dashboard.types.js';

export interface DashboardGoatRow {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: 'FEMALE' | 'MALE' | 'CASTRATED' | 'UNKNOWN';
  dateOfBirth: Date | null;
  acquisitionDate: Date | null;
  status:
    | 'ACTIVE'
    | 'PREGNANT'
    | 'LACTATING'
    | 'SICK'
    | 'QUARANTINE'
    | 'SOLD'
    | 'DECEASED'
    | 'MISSING'
    | 'CULLED';
  penName: string | null;
  hasHealthActivity: boolean;
}

export interface DashboardPregnancyRow {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  status: 'SUSPECTED' | 'CONFIRMED' | 'NOT_PREGNANT' | 'MISCARRIED' | 'COMPLETED';
  checkDate: Date;
  expectedKiddingDate: Date | null;
  estimatedFetusCount: number | null;
  confirmationMethod: string;
  complicationsObserved?: boolean;
  complicationNotes?: string | null;
  notes: string | null;
}

export interface DashboardBirthRow {
  id: string;
  motherId: string;
  motherTagNumber: string;
  motherName: string | null;
  kiddingDate: Date;
  deliveryType: 'NORMAL' | 'ASSISTED' | 'CAESAREAN';
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
}

export interface DashboardHealthRow {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  recordedAt: Date;
  symptomSummary: string;
  diagnosis: string | null;
  severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
  quarantineRequired: boolean;
  status: 'OPEN' | 'UNDER_TREATMENT' | 'RECOVERED' | 'CHRONIC' | 'FATAL';
}

export interface DashboardTreatmentRow {
  id: string;
  goatId: string;
  startDate: Date;
  endDate: Date | null;
}

export interface DashboardVaccinationRow {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  vaccineName: string;
  diseaseTarget: string;
  administeredDate: Date;
  nextDueDate: Date | null;
}

export interface DashboardDewormingRow {
  id: string;
  goatId: string;
  parasiteTarget: string | null;
  administeredDate: Date;
  nextDueDate: Date | null;
}

export interface DashboardFinanceAggregateRow {
  type: 'INCOME' | 'EXPENSE';
  category: string;
  totalAmount: number;
}

export interface DashboardDataset {
  asOf: Date;
  reminderLeadDays: number;
  kidAgeThresholdDays?: number;
  currency?: string;
  goats: DashboardGoatRow[];
  pregnancies: DashboardPregnancyRow[];
  births: DashboardBirthRow[];
  healthRecords: DashboardHealthRow[];
  treatments: DashboardTreatmentRow[];
  vaccinations: DashboardVaccinationRow[];
  dewormings: DashboardDewormingRow[];
  financeAggregates: DashboardFinanceAggregateRow[];
}

const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);
const MS_PER_DAY = 86_400_000;
const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MODERATE: 2,
  LOW: 1,
};

function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

function toIsoDate(date: Date): string {
  return startOfUtcDay(date).toISOString().slice(0, 10);
}

function diffDaysUtc(target: Date, base: Date): number {
  return Math.floor(
    (startOfUtcDay(target).getTime() - startOfUtcDay(base).getTime()) / MS_PER_DAY
  );
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateFinancialStats(
  aggregates: DashboardFinanceAggregateRow[],
  currency = 'ETB'
): FinancialStats {
  let totalIncome = 0;
  let totalExpenses = 0;
  let veterinaryExpenses = 0;
  let feedingExpenses = 0;

  for (const row of aggregates) {
    const amount = Number(row.totalAmount) || 0;
    if (row.type === 'INCOME') {
      totalIncome += amount;
    } else if (row.type === 'EXPENSE') {
      totalExpenses += amount;
      if (
        row.category === 'VETERINARY' ||
        row.category === 'MEDICINE' ||
        row.category === 'VACCINE' ||
        row.category === 'DEWORMER'
      ) {
        veterinaryExpenses += amount;
      } else if (row.category === 'FEED') {
        feedingExpenses += amount;
      }
    }
  }

  totalIncome = roundMoney(totalIncome);
  totalExpenses = roundMoney(totalExpenses);
  veterinaryExpenses = roundMoney(veterinaryExpenses);
  feedingExpenses = roundMoney(feedingExpenses);
  const netProfitOrLoss = roundMoney(totalIncome - totalExpenses);

  return {
    currency,
    totalIncome,
    totalExpenses,
    veterinaryExpenses,
    feedingExpenses,
    netProfitOrLoss,
    netStatus:
      netProfitOrLoss > 0
        ? 'PROFIT'
        : netProfitOrLoss < 0
          ? 'LOSS'
          : 'BREAK_EVEN',
  };
}

/**
 * Pure dashboard computation engine operating on real database records.
 */
export function computeDashboardSummary(
  dataset: DashboardDataset,
  role: UserRole
): DashboardSummaryResponse {
  const asOfDay = startOfUtcDay(dataset.asOf);
  const kidAgeThresholdDays = dataset.kidAgeThresholdDays ?? 180;
  const kidDobCutoffMs = asOfDay.getTime() - kidAgeThresholdDays * MS_PER_DAY;
  const leadDays = dataset.reminderLeadDays;

  const activeGoats = dataset.goats.filter(
    (g) => !OFF_FARM_STATUSES.has(g.status)
  );
  const onFarmGoatMap = new Map(activeGoats.map((g) => [g.id, g]));

  // 1. Herd demographics
  let adultFemales = 0;
  let adultMales = 0;
  let femaleKids = 0;
  let maleKids = 0;
  let unknownDemographicsCount = 0;
  let nursingMothers = 0;

  for (const goat of activeGoats) {
    const isKid =
      goat.dateOfBirth !== null &&
      startOfUtcDay(goat.dateOfBirth).getTime() > kidDobCutoffMs;

    if (goat.sex === 'FEMALE') {
      if (isKid) femaleKids += 1;
      else adultFemales += 1;
    } else if (goat.sex === 'MALE' || goat.sex === 'CASTRATED') {
      if (isKid) maleKids += 1;
      else adultMales += 1;
    } else {
      unknownDemographicsCount += 1;
    }

    if (goat.status === 'LACTATING') {
      nursingMothers += 1;
    }
  }

  const soldCount = dataset.goats.filter((g) => g.status === 'SOLD').length;
  const deceasedCount = dataset.goats.filter(
    (g) => g.status === 'DECEASED'
  ).length;

  // Active pregnancies (deduplicate pregnant goats across Goat.status and PregnancyRecord)
  const activePregnancies = dataset.pregnancies.filter(
    (p) =>
      onFarmGoatMap.has(p.goatId) &&
      (p.status === 'CONFIRMED' || p.status === 'SUSPECTED')
  );
  const pregnantGoatIds = new Set<string>();
  for (const goat of activeGoats) {
    if (goat.status === 'PREGNANT') pregnantGoatIds.add(goat.id);
  }
  for (const preg of activePregnancies) {
    pregnantGoatIds.add(preg.goatId);
  }

  // 2. Health statistics & Sick Animals alert
  const sickGoatIds = new Set<string>();
  const quarantinedGoatIds = new Set<string>();
  const sickAlertMap = new Map<string, SickAnimalAlert>();

  for (const goat of activeGoats) {
    if (goat.status === 'SICK' || goat.status === 'QUARANTINE') {
      sickGoatIds.add(goat.id);
      if (goat.status === 'QUARANTINE') {
        quarantinedGoatIds.add(goat.id);
      }
      sickAlertMap.set(goat.id, {
        id: `goat-status-${goat.id}`,
        goatId: goat.id,
        tagNumber: goat.tagNumber,
        goatName: goat.name,
        status: goat.status,
        severity: goat.status === 'QUARANTINE' ? 'HIGH' : 'MODERATE',
        diagnosis: null,
        symptomSummary:
          goat.status === 'QUARANTINE'
            ? 'Animal placed in quarantine pen'
            : 'Animal marked sick on herd registry',
        quarantineRequired: goat.status === 'QUARANTINE',
        recordedAt: toIsoDate(asOfDay),
      });
    }
  }

  const underTreatmentGoatIds = new Set<string>();
  for (const hr of dataset.healthRecords) {
    if (!onFarmGoatMap.has(hr.goatId)) continue;
    if (hr.status === 'OPEN' || hr.status === 'UNDER_TREATMENT') {
      sickGoatIds.add(hr.goatId);
      if (hr.quarantineRequired) quarantinedGoatIds.add(hr.goatId);
      if (hr.status === 'UNDER_TREATMENT') underTreatmentGoatIds.add(hr.goatId);

      const existing = sickAlertMap.get(hr.goatId);
      if (
        !existing ||
        existing.id.startsWith('goat-status-') ||
        (SEVERITY_RANK[hr.severity] ?? 0) >
          (SEVERITY_RANK[existing.severity] ?? 0)
      ) {
        sickAlertMap.set(hr.goatId, {
          id: hr.id,
          goatId: hr.goatId,
          tagNumber: hr.tagNumber,
          goatName: hr.goatName,
          status: hr.status,
          severity: hr.severity,
          diagnosis: hr.diagnosis,
          symptomSummary: hr.symptomSummary,
          quarantineRequired: hr.quarantineRequired,
          recordedAt: toIsoDate(hr.recordedAt),
        });
      }
    }
  }

  for (const tr of dataset.treatments) {
    if (!onFarmGoatMap.has(tr.goatId)) continue;
    const startsOk = startOfUtcDay(tr.startDate).getTime() <= asOfDay.getTime();
    const endsOk =
      tr.endDate === null ||
      startOfUtcDay(tr.endDate).getTime() >= asOfDay.getTime();
    if (startsOk && endsOk) {
      underTreatmentGoatIds.add(tr.goatId);
    }
  }

  // Latest vaccination per (goatId, diseaseTarget) so newer boosters clear older due dates
  const latestVaxByKey = new Map<string, DashboardVaccinationRow>();
  for (const vax of dataset.vaccinations) {
    if (!onFarmGoatMap.has(vax.goatId)) continue;
    const key = `${vax.goatId}::${vax.diseaseTarget.trim().toLowerCase()}`;
    const prev = latestVaxByKey.get(key);
    if (
      !prev ||
      vax.administeredDate.getTime() > prev.administeredDate.getTime()
    ) {
      latestVaxByKey.set(key, vax);
    }
  }

  let vaccinationsDue = 0;
  let vaccinationsOverdue = 0;
  const overdueVaccinations: OverdueVaccinationAlert[] = [];

  for (const vax of latestVaxByKey.values()) {
    if (!vax.nextDueDate) continue;
    const daysDiff = diffDaysUtc(vax.nextDueDate, asOfDay);
    if (daysDiff < 0) {
      vaccinationsOverdue += 1;
      vaccinationsDue += 1;
      overdueVaccinations.push({
        id: vax.id,
        goatId: vax.goatId,
        tagNumber: vax.tagNumber,
        goatName: vax.goatName,
        vaccineName: vax.vaccineName,
        diseaseTarget: vax.diseaseTarget,
        nextDueDate: toIsoDate(vax.nextDueDate),
        daysOverdue: Math.abs(daysDiff),
      });
    } else if (daysDiff <= leadDays) {
      vaccinationsDue += 1;
    }
  }
  overdueVaccinations.sort((a, b) => b.daysOverdue - a.daysOverdue);

  // Latest deworming per (goatId, parasiteTarget)
  const latestDewormByKey = new Map<string, DashboardDewormingRow>();
  for (const dew of dataset.dewormings) {
    if (!onFarmGoatMap.has(dew.goatId)) continue;
    const key = `${dew.goatId}::${(dew.parasiteTarget || 'general').trim().toLowerCase()}`;
    const prev = latestDewormByKey.get(key);
    if (
      !prev ||
      dew.administeredDate.getTime() > prev.administeredDate.getTime()
    ) {
      latestDewormByKey.set(key, dew);
    }
  }

  let dewormingsDue = 0;
  let dewormingsOverdue = 0;
  for (const dew of latestDewormByKey.values()) {
    if (!dew.nextDueDate) continue;
    const daysDiff = diffDaysUtc(dew.nextDueDate, asOfDay);
    if (daysDiff < 0) {
      dewormingsOverdue += 1;
      dewormingsDue += 1;
    } else if (daysDiff <= leadDays) {
      dewormingsDue += 1;
    }
  }

  // 3. Reproduction statistics
  let successfulBirths = 0;
  let totalLiveKidsBorn = 0;
  let stillbirths = 0;
  for (const birth of dataset.births) {
    if (birth.liveKidsCount > 0) successfulBirths += 1;
    totalLiveKidsBorn += birth.liveKidsCount;
    stillbirths += birth.stillbornCount;
  }
  const pregnancyLosses = dataset.pregnancies.filter(
    (p) => p.status === 'MISCARRIED'
  ).length;

  // 4. Alerts
  const upcomingDeliveries: UpcomingDeliveryAlert[] = activePregnancies
    .filter((p) => p.expectedKiddingDate !== null)
    .map((p) => ({
      id: p.id,
      goatId: p.goatId,
      tagNumber: p.tagNumber,
      goatName: p.goatName,
      expectedDate: toIsoDate(p.expectedKiddingDate!),
      daysUntil: diffDaysUtc(p.expectedKiddingDate!, asOfDay),
      fetusCount: p.estimatedFetusCount,
      confirmationMethod: p.confirmationMethod,
    }))
    .filter((item) => item.daysUntil <= 30)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const sickAnimals = Array.from(sickAlertMap.values()).sort(
    (a, b) =>
      (SEVERITY_RANK[b.severity] ?? 0) - (SEVERITY_RANK[a.severity] ?? 0)
  );

  const recentCutoffMs = asOfDay.getTime() - 180 * MS_PER_DAY;
  const pregnancyComplications: PregnancyComplicationAlert[] = [];

  for (const p of dataset.pregnancies) {
    if (
      (p.status === 'MISCARRIED' || p.complicationsObserved) &&
      startOfUtcDay(p.checkDate).getTime() >= recentCutoffMs
    ) {
      pregnancyComplications.push({
        id: p.id,
        sourceType: 'PREGNANCY_LOSS',
        goatId: p.goatId,
        tagNumber: p.tagNumber,
        goatName: p.goatName,
        eventDate: toIsoDate(p.checkDate),
        summary:
          p.complicationNotes?.trim() ||
          p.notes ||
          (p.status === 'MISCARRIED'
            ? 'Miscarriage / pregnancy loss recorded'
            : 'Pregnancy complication observed'),
        stillbornCount: 0,
      });
    }
  }

  for (const b of dataset.births) {
    const hasComplication =
      b.stillbornCount > 0 ||
      b.deliveryType !== 'NORMAL' ||
      Boolean(b.complications?.trim());
    if (
      hasComplication &&
      startOfUtcDay(b.kiddingDate).getTime() >= recentCutoffMs
    ) {
      pregnancyComplications.push({
        id: b.id,
        sourceType: 'BIRTH_COMPLICATION',
        goatId: b.motherId,
        tagNumber: b.motherTagNumber,
        goatName: b.motherName,
        eventDate: toIsoDate(b.kiddingDate),
        summary:
          b.complications?.trim() ||
          `${b.deliveryType} delivery (${b.stillbornCount} stillborn)`,
        stillbornCount: b.stillbornCount,
      });
    }
  }
  pregnancyComplications.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  const missingHealthRecords: MissingHealthRecordAlert[] = activeGoats
    .filter((g) => !g.hasHealthActivity)
    .map((g) => ({
      goatId: g.id,
      tagNumber: g.tagNumber,
      goatName: g.name,
      penName: g.penName,
      acquisitionDate: g.acquisitionDate ? toIsoDate(g.acquisitionDate) : null,
      status: g.status,
    }))
    .sort((a, b) => a.tagNumber.localeCompare(b.tagNumber));

  // 5. Financial statistics (strictly gated by finance:read permission)
  const canViewFinance = hasPermission(role, 'finance:read');
  const finance = canViewFinance
    ? calculateFinancialStats(dataset.financeAggregates, dataset.currency ?? 'ETB')
    : null;

  const totals = {
    upcomingDeliveries: upcomingDeliveries.length,
    overdueVaccinations: overdueVaccinations.length,
    sickAnimals: sickAnimals.length,
    pregnancyComplications: pregnancyComplications.length,
    missingHealthRecords: missingHealthRecords.length,
    totalAlerts:
      upcomingDeliveries.length +
      overdueVaccinations.length +
      sickAnimals.length +
      pregnancyComplications.length +
      missingHealthRecords.length,
  };

  return {
    generatedAt: new Date().toISOString(),
    asOfDate: toIsoDate(asOfDay),
    herd: {
      totalGoats: activeGoats.length,
      adultFemales,
      adultMales,
      femaleKids,
      maleKids,
      pregnantGoats: pregnantGoatIds.size,
      nursingMothers,
      unknownDemographicsCount,
      soldCount,
      deceasedCount,
      kidAgeThresholdDays,
    },
    health: {
      sickGoats: sickGoatIds.size,
      goatsUnderTreatment: underTreatmentGoatIds.size,
      quarantinedGoats: quarantinedGoatIds.size,
      vaccinationsDue,
      vaccinationsOverdue,
      dewormingsDue,
      dewormingsOverdue,
    },
    reproduction: {
      expectedDeliveries: activePregnancies.length,
      successfulBirths,
      totalLiveKidsBorn,
      stillbirths,
      pregnancyLosses,
    },
    finance,
    alerts: {
      upcomingDeliveries: upcomingDeliveries.slice(0, 50),
      overdueVaccinations: overdueVaccinations.slice(0, 50),
      sickAnimals: sickAnimals.slice(0, 50),
      pregnancyComplications: pregnancyComplications.slice(0, 50),
      missingHealthRecords: missingHealthRecords.slice(0, 50),
      totals,
    },
    permissions: {
      canViewFinance,
      canManageHealth: hasPermission(role, 'health:write'),
      canManageUsers: hasPermission(role, 'users:manage'),
    },
  };
}
