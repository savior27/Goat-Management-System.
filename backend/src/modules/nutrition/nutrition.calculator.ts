import { calculateAgeSummary } from '../goats/goats.service.js';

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

function diffDaysUtc(later: Date, earlier: Date): number {
  return Math.floor(
    (startOfUtcDay(later).getTime() - startOfUtcDay(earlier).getTime()) /
      MS_PER_DAY
  );
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round1(n: number): number {
  return Math.round((n + Number.EPSILON) * 10) / 10;
}

export function normalizeFeedToKgApproximation(
  quantity: number,
  unit: string
): number {
  if (unit === 'G') {
    return Math.max(0.01, round2(quantity / 1000));
  }
  return Math.max(0.01, round2(quantity));
}

/* ------------------------------------------------------------------ */
/* Feeding Overview Computation                                        */
/* ------------------------------------------------------------------ */

export interface FeedingSourceRow {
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
  notes: string | null;
}

export interface FeedingOverviewDto {
  asOfDate: string;
  stats: {
    totalRecords: number;
    entriesLast30Days: number;
    totalCostEtb: number;
    waterLogsCount: number;
    distinctGroupsCount: number;
    individualGoatsFedCount: number;
  };
  byFeedType: Array<{
    feedType: string;
    entriesCount: number;
    totalCostEtb: number;
    unitBreakdown: string;
  }>;
  records: Array<{
    id: string;
    feedingDate: string;
    feedType: string;
    forageSource: string | null;
    concentrateType: string | null;
    quantity: number;
    unit: string;
    estimatedCostEtb: number | null;
    targetType: 'INDIVIDUAL' | 'GROUP';
    goatId: string | null;
    goatTagNumber: string | null;
    goatName: string | null;
    penGroup: string | null;
    recordedByName: string | null;
    notes: string | null;
  }>;
}

export function computeFeedingOverview(params: {
  asOf?: Date;
  records: FeedingSourceRow[];
}): FeedingOverviewDto {
  const asOfDay = startOfUtcDay(params.asOf ?? new Date());
  const thirtyDaysAgoMs = asOfDay.getTime() - 30 * MS_PER_DAY;

  const sorted = [...params.records].sort(
    (a, b) => b.feedingDate.getTime() - a.feedingDate.getTime()
  );

  let entriesLast30Days = 0;
  let totalCostEtb = 0;
  let waterLogsCount = 0;
  const groupsSet = new Set<string>();
  const goatsSet = new Set<string>();

  const feedAgg = new Map<
    string,
    { entriesCount: number; cost: number; units: Map<string, number> }
  >();

  const formatted = sorted.map((r) => {
    const fDateMs = startOfUtcDay(r.feedingDate).getTime();
    if (fDateMs >= thirtyDaysAgoMs) entriesLast30Days += 1;

    const cost = r.totalCostEtb ?? 0;
    totalCostEtb = round2(totalCostEtb + cost);

    if (r.feedType === 'CLEAN_WATER') waterLogsCount += 1;
    if (r.penGroup) groupsSet.add(r.penGroup.trim());
    if (r.goatId) goatsSet.add(r.goatId);

    const bucket = feedAgg.get(r.feedType) ?? {
      entriesCount: 0,
      cost: 0,
      units: new Map<string, number>(),
    };
    bucket.entriesCount += 1;
    bucket.cost = round2(bucket.cost + cost);
    bucket.units.set(r.unit, round2((bucket.units.get(r.unit) ?? 0) + r.quantity));
    feedAgg.set(r.feedType, bucket);

    return {
      id: r.id,
      feedingDate: toIsoDate(r.feedingDate),
      feedType: r.feedType,
      forageSource: r.forageSource,
      concentrateType: r.concentrateType,
      quantity: r.quantity,
      unit: r.unit,
      estimatedCostEtb: r.totalCostEtb,
      targetType: (r.goatId ? 'INDIVIDUAL' : 'GROUP') as 'INDIVIDUAL' | 'GROUP',
      goatId: r.goatId,
      goatTagNumber: r.goatTagNumber,
      goatName: r.goatName,
      penGroup: r.penGroup,
      recordedByName: r.recordedByName,
      notes: r.notes,
    };
  });

  const byFeedType = Array.from(feedAgg.entries())
    .map(([feedType, agg]) => ({
      feedType,
      entriesCount: agg.entriesCount,
      totalCostEtb: agg.cost,
      unitBreakdown: Array.from(agg.units.entries())
        .map(([u, qty]) => `${qty} ${u}`)
        .join(' + '),
    }))
    .sort((a, b) => b.entriesCount - a.entriesCount);

  return {
    asOfDate: toIsoDate(asOfDay),
    stats: {
      totalRecords: formatted.length,
      entriesLast30Days,
      totalCostEtb,
      waterLogsCount,
      distinctGroupsCount: groupsSet.size,
      individualGoatsFedCount: goatsSet.size,
    },
    byFeedType,
    records: formatted,
  };
}

/* ------------------------------------------------------------------ */
/* Weight & Growth Analytics Computation                               */
/* ------------------------------------------------------------------ */

export interface WeightGoatSource {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: string;
  breed: string;
  status: string;
  penName: string | null;
  primaryPhotoUrl: string | null;
  dateOfBirth: Date | null;
  acquisitionDate: Date | null;
  initialWeightKg: number | null;
  hasBirthRecord: boolean;
  birthCount: number;
  latestKiddingDate: Date | null;
}

export interface WeightRecordSource {
  id: string;
  goatId: string;
  measuredAt: Date;
  weightKg: number;
  bodyConditionScore: number | null;
  measurementMethod: string;
  measurementSchedule?: string;
  recordedByName: string | null;
  notes: string | null;
}

export interface WeightHistoryEntryDto {
  id: string;
  goatId: string;
  tagNumber: string;
  name: string | null;
  measuredAt: string;
  weightKg: number;
  previousWeightKg: number | null;
  changeKg: number | null;
  changePct: number | null;
  adgGramsPerDay: number | null;
  bodyConditionScore: number | null;
  measurementMethod: string;
  measurementSchedule: string;
  isUnexpectedLoss: boolean;
  recordedByName: string | null;
  notes: string | null;
}

export interface UnexpectedWeightLossAlertDto {
  goatId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  previousWeightKg: number;
  currentWeightKg: number;
  lossKg: number;
  lossPct: number;
  previousDate: string;
  measuredAt: string;
  severity: 'MODERATE' | 'CRITICAL';
  reason: string;
}

export interface IndividualGrowthReportRow {
  goatId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  sex: string;
  breed: string;
  status: string;
  ageDisplay: string;
  ageMonths: number | null;
  initialWeightKg: number | null;
  latestWeightKg: number | null;
  latestMeasuredAt: string | null;
  totalGainKg: number | null;
  totalGainPct: number | null;
  overallAdgGramsPerDay: number | null;
  lastChangeKg: number | null;
  measurementCount: number;
  trend: 'GAINING' | 'STABLE' | 'LOSING' | 'SINGLE_RECORD';
  series: Array<{
    date: string;
    weightKg: number;
    changeKg: number | null;
    bcs: number | null;
  }>;
}

export interface KidDevelopmentReportRow {
  goatId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  sex: string;
  breed: string;
  ageDisplay: string;
  birthOrInitialWeightKg: number | null;
  latestWeightKg: number | null;
  totalGainKg: number | null;
  adgGramsPerDay: number | null;
  developmentStatus:
    | 'THRIVING'
    | 'SLOW_GAIN'
    | 'WEIGHT_LOSS'
    | 'INSUFFICIENT_DATA';
}

export interface MotherRecoveryReportRow {
  goatId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  status: string;
  latestKiddingDate: string | null;
  preOrInitialWeightKg: number | null;
  postBirthWeightKg: number | null;
  latestWeightKg: number | null;
  recoveryChangeKg: number | null;
  recoveryStatus:
    | 'RECOVERING_GAINING'
    | 'STABLE'
    | 'LOSING_WEIGHT_ALERT'
    | 'NEEDS_WEIGHING';
}

export interface HerdGrowthBreakdownRow {
  cohort: string;
  goatCount: number;
  averageLatestWeightKg: number | null;
  averageGainKg: number | null;
  averageAdgGramsPerDay: number | null;
}

export interface WeightOverviewDto {
  asOfDate: string;
  stats: {
    weighedGoatsCount: number;
    totalWeightRecordsCount: number;
    averageCurrentWeightKg: number | null;
    averageDailyGainGrams: number | null;
    gainingCount: number;
    losingCount: number;
    unexpectedLossAlertsCount: number;
  };
  records: WeightHistoryEntryDto[];
  unexpectedWeightLossAlerts: UnexpectedWeightLossAlertDto[];
  reports: {
    individualGrowth: IndividualGrowthReportRow[];
    kidDevelopment: KidDevelopmentReportRow[];
    motherRecovery: MotherRecoveryReportRow[];
    herdGrowth: {
      cohorts: HerdGrowthBreakdownRow[];
    };
  };
}

export function computeWeightOverview(params: {
  asOf?: Date;
  goats: WeightGoatSource[];
  weights: WeightRecordSource[];
}): WeightOverviewDto {
  const asOfDay = startOfUtcDay(params.asOf ?? new Date());

  const weightsByGoat = new Map<string, WeightRecordSource[]>();
  for (const w of params.weights) {
    const arr = weightsByGoat.get(w.goatId) ?? [];
    arr.push(w);
    weightsByGoat.set(w.goatId, arr);
  }
  for (const arr of weightsByGoat.values()) {
    arr.sort((a, b) => a.measuredAt.getTime() - b.measuredAt.getTime());
  }

  const allEntries: WeightHistoryEntryDto[] = [];
  const unexpectedLossAlerts: UnexpectedWeightLossAlertDto[] = [];
  const individualGrowth: IndividualGrowthReportRow[] = [];
  const kidDevelopment: KidDevelopmentReportRow[] = [];
  const motherRecovery: MotherRecoveryReportRow[] = [];

  const adgValues: number[] = [];
  const latestWeights: number[] = [];
  let gainingCount = 0;
  let losingCount = 0;

  for (const goat of params.goats) {
    const onFarm = !OFF_FARM_STATUSES.has(goat.status);
    const goatWeights = weightsByGoat.get(goat.id) ?? [];
    const { ageDisplay, ageMonths } = calculateAgeSummary(
      goat.dateOfBirth,
      asOfDay
    );

    const series: IndividualGrowthReportRow['series'] = [];
    let lastChangeKg: number | null = null;
    let latestLossInfo: UnexpectedWeightLossAlertDto | null = null;

    for (let i = 0; i < goatWeights.length; i += 1) {
      const cur = goatWeights[i];
      const prev = i > 0 ? goatWeights[i - 1] : null;
      const baselineWeight = prev ? prev.weightKg : goat.initialWeightKg;
      const baselineDate = prev
        ? prev.measuredAt
        : goat.dateOfBirth ?? goat.acquisitionDate;

      const changeKg =
        baselineWeight !== null ? round2(cur.weightKg - baselineWeight) : null;
      const changePct =
        baselineWeight !== null && baselineWeight > 0 && changeKg !== null
          ? round1((changeKg / baselineWeight) * 100)
          : null;

      let adgGramsPerDay: number | null = null;
      if (changeKg !== null && baselineDate) {
        const days = diffDaysUtc(cur.measuredAt, baselineDate);
        if (days > 0) {
          adgGramsPerDay = round1((changeKg * 1000) / days);
        }
      }

      // Check for unexpected weight loss vs previous weight record or initial baseline (>= 4% or >= 0.5 kg loss)
      let isUnexpectedLoss = false;
      if (
        baselineWeight !== null &&
        changeKg !== null &&
        changePct !== null &&
        (changeKg <= -0.5 || changePct <= -4)
      ) {
        // Check if this single drop happened right across a kidding event (normal kidding loss up to 14%)
        const isImmediateNormalKiddingDrop =
          goat.latestKiddingDate !== null &&
          (baselineDate === null ||
            baselineDate.getTime() <= goat.latestKiddingDate.getTime()) &&
          cur.measuredAt.getTime() >= goat.latestKiddingDate.getTime() &&
          diffDaysUtc(cur.measuredAt, goat.latestKiddingDate) <= 7 &&
          Math.abs(changePct) <= 14;

        if (!isImmediateNormalKiddingDrop) {
          isUnexpectedLoss = true;
          const prevDateStr = toIsoDate(baselineDate ?? cur.measuredAt);
          const severity: 'MODERATE' | 'CRITICAL' =
            Math.abs(changePct) >= 10 || Math.abs(changeKg) >= 3
              ? 'CRITICAL'
              : 'MODERATE';

          latestLossInfo = {
            goatId: goat.id,
            tagNumber: goat.tagNumber,
            name: goat.name,
            photoUrl: goat.primaryPhotoUrl,
            previousWeightKg: baselineWeight,
            currentWeightKg: cur.weightKg,
            lossKg: Math.abs(changeKg),
            lossPct: Math.abs(changePct),
            previousDate: prevDateStr,
            measuredAt: toIsoDate(cur.measuredAt),
            severity,
            reason: `Dropped ${Math.abs(changeKg)} kg (-${Math.abs(changePct)}%) since ${prevDateStr}`,
          };
        }
      }

      lastChangeKg = changeKg;
      const curIso = toIsoDate(cur.measuredAt);

      series.push({
        date: curIso,
        weightKg: cur.weightKg,
        changeKg,
        bcs: cur.bodyConditionScore,
      });

      allEntries.push({
        id: cur.id,
        goatId: goat.id,
        tagNumber: goat.tagNumber,
        name: goat.name,
        measuredAt: curIso,
        weightKg: cur.weightKg,
        previousWeightKg: baselineWeight,
        changeKg,
        changePct,
        adgGramsPerDay,
        bodyConditionScore: cur.bodyConditionScore,
        measurementMethod: cur.measurementMethod,
        measurementSchedule: cur.measurementSchedule ?? 'ROUTINE',
        isUnexpectedLoss,
        recordedByName: cur.recordedByName,
        notes: cur.notes,
      });
    }

    if (goat.initialWeightKg !== null && series.length > 0) {
      const refDate = goat.dateOfBirth ?? goat.acquisitionDate;
      if (refDate) {
        const refIso = toIsoDate(refDate);
        if (refIso < series[0].date) {
          series.unshift({
            date: refIso,
            weightKg: goat.initialWeightKg,
            changeKg: null,
            bcs: null,
          });
        }
      }
    }

    if (onFarm && latestLossInfo) {
      // Only raise alert if the LATEST measurement shows unexpected weight loss
      const latestRecord = goatWeights[goatWeights.length - 1];
      if (latestRecord && toIsoDate(latestRecord.measuredAt) === latestLossInfo.measuredAt) {
        unexpectedLossAlerts.push(latestLossInfo);
      }
    }

    const latestRec =
      goatWeights.length > 0 ? goatWeights[goatWeights.length - 1] : null;
    const earliestRec = goatWeights.length > 0 ? goatWeights[0] : null;
    const startWeight = goat.initialWeightKg ?? earliestRec?.weightKg ?? null;
    const latestWeightKg = latestRec?.weightKg ?? goat.initialWeightKg ?? null;

    if (onFarm && latestWeightKg !== null) {
      latestWeights.push(latestWeightKg);
    }

    let totalGainKg: number | null = null;
    let totalGainPct: number | null = null;
    let overallAdgGramsPerDay: number | null = null;

    if (latestRec && startWeight !== null) {
      totalGainKg = round2(latestRec.weightKg - startWeight);
      if (startWeight > 0) {
        totalGainPct = round1((totalGainKg / startWeight) * 100);
      }
      const refStartDate =
        goat.initialWeightKg !== null
          ? goat.dateOfBirth ?? goat.acquisitionDate ?? earliestRec?.measuredAt
          : earliestRec?.measuredAt;

      if (refStartDate) {
        const spanDays = diffDaysUtc(latestRec.measuredAt, refStartDate);
        if (spanDays > 0) {
          overallAdgGramsPerDay = round1((totalGainKg * 1000) / spanDays);
          if (onFarm) adgValues.push(overallAdgGramsPerDay);
        }
      }
    }

    let trend: IndividualGrowthReportRow['trend'] = 'SINGLE_RECORD';
    if (lastChangeKg !== null) {
      if (lastChangeKg >= 0.25) {
        trend = 'GAINING';
        if (onFarm) gainingCount += 1;
      } else if (lastChangeKg <= -0.5) {
        trend = 'LOSING';
        if (onFarm) losingCount += 1;
      } else {
        trend = 'STABLE';
      }
    }

    individualGrowth.push({
      goatId: goat.id,
      tagNumber: goat.tagNumber,
      name: goat.name,
      photoUrl: goat.primaryPhotoUrl,
      sex: goat.sex,
      breed: goat.breed,
      status: goat.status,
      ageDisplay,
      ageMonths,
      initialWeightKg: goat.initialWeightKg,
      latestWeightKg,
      latestMeasuredAt: latestRec ? toIsoDate(latestRec.measuredAt) : null,
      totalGainKg,
      totalGainPct,
      overallAdgGramsPerDay,
      lastChangeKg,
      measurementCount: goatWeights.length,
      trend,
      series,
    });

    // Kid Development Report: kids (< 12 months or KID- tag or birth-origin)
    const isKid =
      (ageMonths !== null && ageMonths < 12) ||
      goat.tagNumber.toUpperCase().startsWith('KID-') ||
      goat.hasBirthRecord;

    if (onFarm && isKid) {
      let devStatus: KidDevelopmentReportRow['developmentStatus'] =
        'INSUFFICIENT_DATA';
      if (goatWeights.length >= 2 || (goat.initialWeightKg !== null && latestRec)) {
        if (totalGainKg !== null && totalGainKg < -0.2) {
          devStatus = 'WEIGHT_LOSS';
        } else if (
          overallAdgGramsPerDay !== null &&
          overallAdgGramsPerDay < 45
        ) {
          devStatus = 'SLOW_GAIN';
        } else if (totalGainKg !== null && totalGainKg >= 0) {
          devStatus = 'THRIVING';
        }
      }

      kidDevelopment.push({
        goatId: goat.id,
        tagNumber: goat.tagNumber,
        name: goat.name,
        photoUrl: goat.primaryPhotoUrl,
        sex: goat.sex,
        breed: goat.breed,
        ageDisplay,
        birthOrInitialWeightKg: goat.initialWeightKg,
        latestWeightKg,
        totalGainKg,
        adgGramsPerDay: overallAdgGramsPerDay,
        developmentStatus: devStatus,
      });
    }

    // Mother Recovery Report: females with births or LACTATING status
    if (
      onFarm &&
      goat.sex === 'FEMALE' &&
      (goat.birthCount > 0 || goat.status === 'LACTATING')
    ) {
      let postBirthWeightKg: number | null = null;
      let recoveryChangeKg: number | null = null;
      let recoveryStatus: MotherRecoveryReportRow['recoveryStatus'] =
        'NEEDS_WEIGHING';

      if (goat.latestKiddingDate) {
        const postKiddingWeights = goatWeights.filter(
          (w) => w.measuredAt.getTime() >= goat.latestKiddingDate!.getTime()
        );
        if (postKiddingWeights.length > 0) {
          postBirthWeightKg = postKiddingWeights[0].weightKg;
          const latestPost = postKiddingWeights[postKiddingWeights.length - 1];
          if (postKiddingWeights.length >= 2) {
            recoveryChangeKg = round2(latestPost.weightKg - postBirthWeightKg);
            if (recoveryChangeKg <= -0.5) {
              recoveryStatus = 'LOSING_WEIGHT_ALERT';
            } else if (recoveryChangeKg >= 0.3) {
              recoveryStatus = 'RECOVERING_GAINING';
            } else {
              recoveryStatus = 'STABLE';
            }
          } else {
            recoveryStatus = 'STABLE';
          }
        }
      } else if (latestRec && lastChangeKg !== null) {
        recoveryChangeKg = lastChangeKg;
        recoveryStatus =
          lastChangeKg <= -0.5
            ? 'LOSING_WEIGHT_ALERT'
            : lastChangeKg >= 0.3
              ? 'RECOVERING_GAINING'
              : 'STABLE';
      }

      motherRecovery.push({
        goatId: goat.id,
        tagNumber: goat.tagNumber,
        name: goat.name,
        photoUrl: goat.primaryPhotoUrl,
        status: goat.status,
        latestKiddingDate: goat.latestKiddingDate
          ? toIsoDate(goat.latestKiddingDate)
          : null,
        preOrInitialWeightKg: goat.initialWeightKg,
        postBirthWeightKg,
        latestWeightKg,
        recoveryChangeKg,
        recoveryStatus,
      });
    }
  }

  allEntries.sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  unexpectedLossAlerts.sort((a, b) => b.lossPct - a.lossPct);

  // Herd Growth Cohort Breakdown
  const cohortMap = new Map<
    string,
    { count: number; weights: number[]; gains: number[]; adgs: number[] }
  >();
  for (const row of individualGrowth) {
    if (OFF_FARM_STATUSES.has(row.status)) continue;
    const cohort =
      row.ageMonths !== null && row.ageMonths < 12
        ? 'Kids (< 12 months)'
        : row.sex === 'FEMALE'
          ? 'Adult Does'
          : row.sex === 'MALE'
            ? 'Adult Bucks'
            : 'Other / Castrated';

    const bucket = cohortMap.get(cohort) ?? {
      count: 0,
      weights: [],
      gains: [],
      adgs: [],
    };
    bucket.count += 1;
    if (row.latestWeightKg !== null) bucket.weights.push(row.latestWeightKg);
    if (row.totalGainKg !== null) bucket.gains.push(row.totalGainKg);
    if (row.overallAdgGramsPerDay !== null) {
      bucket.adgs.push(row.overallAdgGramsPerDay);
    }
    cohortMap.set(cohort, bucket);
  }

  const cohorts: HerdGrowthBreakdownRow[] = Array.from(cohortMap.entries()).map(
    ([cohort, b]) => ({
      cohort,
      goatCount: b.count,
      averageLatestWeightKg:
        b.weights.length > 0
          ? round2(b.weights.reduce((s, v) => s + v, 0) / b.weights.length)
          : null,
      averageGainKg:
        b.gains.length > 0
          ? round2(b.gains.reduce((s, v) => s + v, 0) / b.gains.length)
          : null,
      averageAdgGramsPerDay:
        b.adgs.length > 0
          ? round1(b.adgs.reduce((s, v) => s + v, 0) / b.adgs.length)
          : null,
    })
  );

  const avgCurrentWeight =
    latestWeights.length > 0
      ? round2(latestWeights.reduce((s, v) => s + v, 0) / latestWeights.length)
      : null;
  const avgAdg =
    adgValues.length > 0
      ? round1(adgValues.reduce((s, v) => s + v, 0) / adgValues.length)
      : null;

  return {
    asOfDate: toIsoDate(asOfDay),
    stats: {
      weighedGoatsCount: individualGrowth.filter(
        (g) => g.measurementCount > 0 || g.initialWeightKg !== null
      ).length,
      totalWeightRecordsCount: allEntries.length,
      averageCurrentWeightKg: avgCurrentWeight,
      averageDailyGainGrams: avgAdg,
      gainingCount,
      losingCount,
      unexpectedLossAlertsCount: unexpectedLossAlerts.length,
    },
    records: allEntries,
    unexpectedWeightLossAlerts: unexpectedLossAlerts,
    reports: {
      individualGrowth,
      kidDevelopment,
      motherRecovery,
      herdGrowth: { cohorts },
    },
  };
}
