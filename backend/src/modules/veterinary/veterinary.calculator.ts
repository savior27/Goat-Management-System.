const MS_PER_DAY = 86_400_000;
const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);

export function startOfUtcDay(date: Date): Date {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
}

export function addUtcDays(date: Date, days: number): Date {
  const next = startOfUtcDay(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function toIsoDate(date: Date): string {
  return startOfUtcDay(date).toISOString().slice(0, 10);
}

export function diffDaysUtc(target: Date, base: Date): number {
  return Math.floor(
    (startOfUtcDay(target).getTime() - startOfUtcDay(base).getTime()) /
      MS_PER_DAY
  );
}

export interface VetProtocolDto {
  id: string;
  name: string;
  category: string;
  diseaseTarget: string;
  medicationName: string;
  activeIngredient: string | null;
  approvedDosageSpec: string;
  defaultRoute: string;
  standardDurationDays: number | null;
  defaultWithdrawalDays: number | null;
  scheduleIntervalDays: number | null;
  approvedByVetName: string;
  isApproved: boolean;
  isActive: boolean;
  notes: string | null;
}

export interface HealthExamSource {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatBreed: string;
  goatStatus: string;
  goatPhotoUrl: string | null;
  parentHealthRecordId: string | null;
  examinationType: string;
  recordedAt: Date;
  symptomSummary: string;
  diagnosis: string | null;
  severity: string;
  temperatureC: number | null;
  quarantineRequired: boolean;
  status: string;
  treatmentOutcome: string | null;
  followUpDate: Date | null;
  followUpCompleted: boolean;
  followUpNotes: string | null;
  isVetExam: boolean;
  examinerName: string | null;
  resolvedAt: Date | null;
  recordedByName: string | null;
  treatmentsCount: number;
  notes: string | null;
}

export interface TreatmentSource {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatStatus: string;
  healthRecordId: string | null;
  protocolId: string | null;
  protocolName: string | null;
  medicationName: string;
  activeIngredient: string | null;
  dosage: string;
  route: string;
  frequency: string | null;
  durationDays: number | null;
  startDate: Date;
  endDate: Date | null;
  withdrawalDays: number | null;
  withdrawalUntil: Date | null;
  outcome: string;
  prescribedByVetName: string | null;
  followUpDate: Date | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface VaccinationSource {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatStatus: string;
  protocolId: string | null;
  protocolName: string | null;
  vaccineName: string;
  diseaseTarget: string;
  batchNumber: string | null;
  manufacturer: string | null;
  dosage: string | null;
  administeredDate: Date;
  nextDueDate: Date | null;
  campaignName: string | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface DewormingSource {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatStatus: string;
  protocolId: string | null;
  protocolName: string | null;
  productName: string;
  activeIngredient: string | null;
  parasiteTarget: string | null;
  dosage: string;
  famachaScore: number | null;
  bodyConditionScore: number | null;
  administeredDate: Date;
  nextDueDate: Date | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface DeathSource {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  deathDate: Date;
  causeCategory: string;
  causeDetail: string | null;
  necropsyPerformed: boolean;
  necropsyFindings: string | null;
}

export interface HealthExamDto {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatBreed: string;
  goatPhotoUrl: string | null;
  parentHealthRecordId: string | null;
  examinationType: string;
  recordedAt: string;
  symptomSummary: string;
  diagnosis: string | null;
  severity: string;
  temperatureC: number | null;
  quarantineRequired: boolean;
  status: string;
  treatmentOutcome: string | null;
  followUpDate: string | null;
  followUpCompleted: boolean;
  followUpNotes: string | null;
  isVetExam: boolean;
  examinerName: string | null;
  resolvedAt: string | null;
  recordedByName: string | null;
  treatmentsCount: number;
  notes: string | null;
}

export interface TreatmentDto {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  healthRecordId: string | null;
  protocolId: string | null;
  protocolName: string | null;
  medicationName: string;
  activeIngredient: string | null;
  dosage: string;
  route: string;
  frequency: string | null;
  durationDays: number | null;
  startDate: string;
  endDate: string | null;
  withdrawalDays: number | null;
  withdrawalUntil: string | null;
  withdrawalActive: boolean;
  outcome: string;
  prescribedByVetName: string | null;
  followUpDate: string | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface VaccinationDto {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  protocolId: string | null;
  protocolName: string | null;
  vaccineName: string;
  diseaseTarget: string;
  batchNumber: string | null;
  manufacturer: string | null;
  dosage: string | null;
  administeredDate: string;
  nextDueDate: string | null;
  scheduleStatus: 'OVERDUE' | 'DUE_SOON' | 'UP_TO_DATE' | 'NO_BOOSTER';
  daysUntilDue: number | null;
  campaignName: string | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface DewormingDto {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  protocolId: string | null;
  protocolName: string | null;
  productName: string;
  activeIngredient: string | null;
  parasiteTarget: string | null;
  dosage: string;
  famachaScore: number | null;
  bodyConditionScore: number | null;
  administeredDate: string;
  nextDueDate: string | null;
  scheduleStatus: 'OVERDUE' | 'DUE_SOON' | 'UP_TO_DATE' | 'NO_NEXT_DATE';
  daysUntilDue: number | null;
  costEtb: number | null;
  administeredByName: string | null;
  notes: string | null;
}

export interface CommonDiseaseReportRow {
  diseaseName: string;
  caseCount: number;
  recoveredCount: number;
  activeOrUnderTreatmentCount: number;
  fatalCount: number;
  latestDate: string;
}

export interface TreatmentReportRow {
  medicationName: string;
  coursesCount: number;
  recoveredOutcomeCount: number;
  ongoingOutcomeCount: number;
  adverseOrNoResponseCount: number;
  activeWithdrawalCount: number;
  totalCostEtb: number;
}

export interface MortalityCauseRow {
  causeCategory: string;
  count: number;
  necropsyCount: number;
}

export interface VeterinaryOverviewDto {
  asOfDate: string;
  reminderLeadDays: number;
  stats: {
    openCases: number;
    underTreatmentCases: number;
    quarantineCases: number;
    resolvedCases: number;
    activeTreatmentsCount: number;
    activeWithdrawalHolds: number;
    vaccinationsDueOrOverdue: number;
    dewormingsDueOrOverdue: number;
    followUpsDueOrOverdue: number;
    totalMortalityCount: number;
  };
  protocols: VetProtocolDto[];
  examinations: HealthExamDto[];
  treatments: TreatmentDto[];
  vaccinations: VaccinationDto[];
  dewormings: DewormingDto[];
  alerts: {
    sickAndOpenCases: Array<{
      healthRecordId: string;
      goatId: string;
      tagNumber: string;
      goatName: string | null;
      severity: string;
      diagnosis: string | null;
      symptomSummary: string;
      status: string;
      quarantineRequired: boolean;
      recordedAt: string;
    }>;
    followUpsDue: Array<{
      healthRecordId: string;
      goatId: string;
      tagNumber: string;
      goatName: string | null;
      diagnosis: string | null;
      followUpDate: string;
      daysUntilDue: number;
      isOverdue: boolean;
    }>;
    activeWithdrawals: Array<{
      treatmentId: string;
      goatId: string;
      tagNumber: string;
      goatName: string | null;
      medicationName: string;
      withdrawalUntil: string;
      daysRemaining: number;
    }>;
    vaccinationsDue: Array<{
      vaccinationId: string;
      goatId: string;
      tagNumber: string;
      goatName: string | null;
      vaccineName: string;
      diseaseTarget: string;
      nextDueDate: string;
      daysUntilDue: number;
      isOverdue: boolean;
    }>;
    dewormingsDue: Array<{
      dewormingId: string;
      goatId: string;
      tagNumber: string;
      goatName: string | null;
      productName: string;
      parasiteTarget: string | null;
      nextDueDate: string;
      daysUntilDue: number;
      isOverdue: boolean;
    }>;
  };
  reports: {
    commonDiseases: CommonDiseaseReportRow[];
    treatmentsSummary: TreatmentReportRow[];
    mortalitySummary: {
      totalDeaths: number;
      necropsyCount: number;
      byCause: MortalityCauseRow[];
      recentDeaths: Array<{
        id: string;
        goatId: string;
        tagNumber: string;
        goatName: string | null;
        deathDate: string;
        causeCategory: string;
        causeDetail: string | null;
        necropsyPerformed: boolean;
      }>;
    };
  };
}

export function computeVeterinaryOverview(params: {
  asOf?: Date;
  reminderLeadDays?: number;
  protocols: VetProtocolDto[];
  examinations: HealthExamSource[];
  treatments: TreatmentSource[];
  vaccinations: VaccinationSource[];
  dewormings: DewormingSource[];
  deaths: DeathSource[];
}): VeterinaryOverviewDto {
  const asOfDay = startOfUtcDay(params.asOf ?? new Date());
  const leadDays = params.reminderLeadDays ?? 7;

  const sortedExams = [...params.examinations].sort(
    (a, b) => b.recordedAt.getTime() - a.recordedAt.getTime()
  );

  let openCases = 0;
  let underTreatmentCases = 0;
  let quarantineCases = 0;
  let resolvedCases = 0;

  const sickAndOpenCases: VeterinaryOverviewDto['alerts']['sickAndOpenCases'] =
    [];
  const followUpsDue: VeterinaryOverviewDto['alerts']['followUpsDue'] = [];
  const diseaseAgg = new Map<string, CommonDiseaseReportRow>();

  const examDtos: HealthExamDto[] = sortedExams.map((ex) => {
    const onFarm = !OFF_FARM_STATUSES.has(ex.goatStatus);
    const recIso = toIsoDate(ex.recordedAt);
    const followIso = ex.followUpDate ? toIsoDate(ex.followUpDate) : null;

    if (ex.status === 'OPEN') openCases += 1;
    else if (ex.status === 'UNDER_TREATMENT') underTreatmentCases += 1;
    else if (ex.status === 'RECOVERED') resolvedCases += 1;

    if (
      onFarm &&
      ex.quarantineRequired &&
      (ex.status === 'OPEN' || ex.status === 'UNDER_TREATMENT')
    ) {
      quarantineCases += 1;
    }

    if (onFarm && (ex.status === 'OPEN' || ex.status === 'UNDER_TREATMENT')) {
      sickAndOpenCases.push({
        healthRecordId: ex.id,
        goatId: ex.goatId,
        tagNumber: ex.goatTagNumber,
        goatName: ex.goatName,
        severity: ex.severity,
        diagnosis: ex.diagnosis,
        symptomSummary: ex.symptomSummary,
        status: ex.status,
        quarantineRequired: ex.quarantineRequired,
        recordedAt: recIso,
      });
    }

    if (onFarm && ex.followUpDate && !ex.followUpCompleted) {
      const daysUntilDue = diffDaysUtc(ex.followUpDate, asOfDay);
      if (daysUntilDue <= leadDays) {
        followUpsDue.push({
          healthRecordId: ex.id,
          goatId: ex.goatId,
          tagNumber: ex.goatTagNumber,
          goatName: ex.goatName,
          diagnosis: ex.diagnosis,
          followUpDate: toIsoDate(ex.followUpDate),
          daysUntilDue,
          isOverdue: daysUntilDue < 0,
        });
      }
    }

    const diseaseLabel = (ex.diagnosis?.trim() || 'Undiagnosed / Clinical Signs');
    const prevDis = diseaseAgg.get(diseaseLabel);
    if (prevDis) {
      prevDis.caseCount += 1;
      if (ex.status === 'RECOVERED') prevDis.recoveredCount += 1;
      else if (ex.status === 'FATAL') prevDis.fatalCount += 1;
      else prevDis.activeOrUnderTreatmentCount += 1;
      if (recIso > prevDis.latestDate) prevDis.latestDate = recIso;
    } else {
      diseaseAgg.set(diseaseLabel, {
        diseaseName: diseaseLabel,
        caseCount: 1,
        recoveredCount: ex.status === 'RECOVERED' ? 1 : 0,
        activeOrUnderTreatmentCount:
          ex.status === 'RECOVERED' || ex.status === 'FATAL' ? 0 : 1,
        fatalCount: ex.status === 'FATAL' ? 1 : 0,
        latestDate: recIso,
      });
    }

    return {
      id: ex.id,
      goatId: ex.goatId,
      goatTagNumber: ex.goatTagNumber,
      goatName: ex.goatName,
      goatBreed: ex.goatBreed,
      goatPhotoUrl: ex.goatPhotoUrl,
      parentHealthRecordId: ex.parentHealthRecordId,
      examinationType: ex.examinationType,
      recordedAt: recIso,
      symptomSummary: ex.symptomSummary,
      diagnosis: ex.diagnosis,
      severity: ex.severity,
      temperatureC: ex.temperatureC,
      quarantineRequired: ex.quarantineRequired,
      status: ex.status,
      treatmentOutcome: ex.treatmentOutcome,
      followUpDate: followIso,
      followUpCompleted: ex.followUpCompleted,
      followUpNotes: ex.followUpNotes,
      isVetExam: ex.isVetExam,
      examinerName: ex.examinerName,
      resolvedAt: ex.resolvedAt ? toIsoDate(ex.resolvedAt) : null,
      recordedByName: ex.recordedByName,
      treatmentsCount: ex.treatmentsCount,
      notes: ex.notes,
    };
  });
  followUpsDue.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  // Treatments & Withdrawal Holds + Treatment Report
  const sortedTreatments = [...params.treatments].sort(
    (a, b) => b.startDate.getTime() - a.startDate.getTime()
  );

  let activeTreatmentsCount = 0;
  const activeWithdrawals: VeterinaryOverviewDto['alerts']['activeWithdrawals'] =
    [];
  const treatmentAgg = new Map<string, TreatmentReportRow>();

  const treatmentDtos: TreatmentDto[] = sortedTreatments.map((tr) => {
    const onFarm = !OFF_FARM_STATUSES.has(tr.goatStatus);
    const withdrawalUntilIso = tr.withdrawalUntil
      ? toIsoDate(tr.withdrawalUntil)
      : null;
    const withdrawalDaysRem = tr.withdrawalUntil
      ? diffDaysUtc(tr.withdrawalUntil, asOfDay)
      : null;
    const withdrawalActive = Boolean(
      onFarm && withdrawalDaysRem !== null && withdrawalDaysRem >= 0
    );

    if (tr.outcome === 'ONGOING') {
      activeTreatmentsCount += 1;
    }

    if (withdrawalActive && withdrawalUntilIso && withdrawalDaysRem !== null) {
      activeWithdrawals.push({
        treatmentId: tr.id,
        goatId: tr.goatId,
        tagNumber: tr.goatTagNumber,
        goatName: tr.goatName,
        medicationName: tr.medicationName,
        withdrawalUntil: withdrawalUntilIso,
        daysRemaining: withdrawalDaysRem,
      });
    }

    const medKey = tr.medicationName.trim();
    const prevMed = treatmentAgg.get(medKey);
    const isRecovered = tr.outcome === 'RECOVERED';
    const isAdverseOrFail =
      tr.outcome === 'NO_RESPONSE' || tr.outcome === 'ADVERSE_REACTION';
    if (prevMed) {
      prevMed.coursesCount += 1;
      if (isRecovered) prevMed.recoveredOutcomeCount += 1;
      else if (isAdverseOrFail) prevMed.adverseOrNoResponseCount += 1;
      else prevMed.ongoingOutcomeCount += 1;
      if (withdrawalActive) prevMed.activeWithdrawalCount += 1;
      prevMed.totalCostEtb =
        Math.round((prevMed.totalCostEtb + (tr.costEtb ?? 0)) * 100) / 100;
    } else {
      treatmentAgg.set(medKey, {
        medicationName: medKey,
        coursesCount: 1,
        recoveredOutcomeCount: isRecovered ? 1 : 0,
        ongoingOutcomeCount: !isRecovered && !isAdverseOrFail ? 1 : 0,
        adverseOrNoResponseCount: isAdverseOrFail ? 1 : 0,
        activeWithdrawalCount: withdrawalActive ? 1 : 0,
        totalCostEtb: Math.round((tr.costEtb ?? 0) * 100) / 100,
      });
    }

    return {
      id: tr.id,
      goatId: tr.goatId,
      goatTagNumber: tr.goatTagNumber,
      goatName: tr.goatName,
      healthRecordId: tr.healthRecordId,
      protocolId: tr.protocolId,
      protocolName: tr.protocolName,
      medicationName: tr.medicationName,
      activeIngredient: tr.activeIngredient,
      dosage: tr.dosage,
      route: tr.route,
      frequency: tr.frequency,
      durationDays: tr.durationDays,
      startDate: toIsoDate(tr.startDate),
      endDate: tr.endDate ? toIsoDate(tr.endDate) : null,
      withdrawalDays: tr.withdrawalDays,
      withdrawalUntil: withdrawalUntilIso,
      withdrawalActive,
      outcome: tr.outcome,
      prescribedByVetName: tr.prescribedByVetName,
      followUpDate: tr.followUpDate ? toIsoDate(tr.followUpDate) : null,
      costEtb: tr.costEtb,
      administeredByName: tr.administeredByName,
      notes: tr.notes,
    };
  });
  activeWithdrawals.sort((a, b) => a.daysRemaining - b.daysRemaining);

  // Vaccinations + deduplicated alerts per (goatId, diseaseTarget)
  const sortedVax = [...params.vaccinations].sort(
    (a, b) => b.administeredDate.getTime() - a.administeredDate.getTime()
  );
  const latestVaxByKey = new Map<string, VaccinationSource>();
  for (const v of sortedVax) {
    if (OFF_FARM_STATUSES.has(v.goatStatus)) continue;
    const key = `${v.goatId}::${v.diseaseTarget.trim().toLowerCase()}`;
    if (!latestVaxByKey.has(key)) latestVaxByKey.set(key, v);
  }

  const vaccinationsDue: VeterinaryOverviewDto['alerts']['vaccinationsDue'] = [];
  for (const latest of latestVaxByKey.values()) {
    if (!latest.nextDueDate) continue;
    const daysUntil = diffDaysUtc(latest.nextDueDate, asOfDay);
    if (daysUntil <= leadDays) {
      vaccinationsDue.push({
        vaccinationId: latest.id,
        goatId: latest.goatId,
        tagNumber: latest.goatTagNumber,
        goatName: latest.goatName,
        vaccineName: latest.vaccineName,
        diseaseTarget: latest.diseaseTarget,
        nextDueDate: toIsoDate(latest.nextDueDate),
        daysUntilDue: daysUntil,
        isOverdue: daysUntil < 0,
      });
    }
  }
  vaccinationsDue.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const vaccinationDtos: VaccinationDto[] = sortedVax.map((v) => {
    const daysUntilDue = v.nextDueDate
      ? diffDaysUtc(v.nextDueDate, asOfDay)
      : null;
    const scheduleStatus =
      daysUntilDue === null
        ? 'NO_BOOSTER'
        : daysUntilDue < 0
          ? 'OVERDUE'
          : daysUntilDue <= leadDays
            ? 'DUE_SOON'
            : 'UP_TO_DATE';

    return {
      id: v.id,
      goatId: v.goatId,
      goatTagNumber: v.goatTagNumber,
      goatName: v.goatName,
      protocolId: v.protocolId,
      protocolName: v.protocolName,
      vaccineName: v.vaccineName,
      diseaseTarget: v.diseaseTarget,
      batchNumber: v.batchNumber,
      manufacturer: v.manufacturer,
      dosage: v.dosage,
      administeredDate: toIsoDate(v.administeredDate),
      nextDueDate: v.nextDueDate ? toIsoDate(v.nextDueDate) : null,
      scheduleStatus,
      daysUntilDue,
      campaignName: v.campaignName,
      costEtb: v.costEtb,
      administeredByName: v.administeredByName,
      notes: v.notes,
    };
  });

  // Dewormings + deduplicated alerts per (goatId, parasiteTarget)
  const sortedDeworm = [...params.dewormings].sort(
    (a, b) => b.administeredDate.getTime() - a.administeredDate.getTime()
  );
  const latestDewormByKey = new Map<string, DewormingSource>();
  for (const d of sortedDeworm) {
    if (OFF_FARM_STATUSES.has(d.goatStatus)) continue;
    const key = `${d.goatId}::${(d.parasiteTarget || 'general').trim().toLowerCase()}`;
    if (!latestDewormByKey.has(key)) latestDewormByKey.set(key, d);
  }

  const dewormingsDue: VeterinaryOverviewDto['alerts']['dewormingsDue'] = [];
  for (const latest of latestDewormByKey.values()) {
    if (!latest.nextDueDate) continue;
    const daysUntil = diffDaysUtc(latest.nextDueDate, asOfDay);
    if (daysUntil <= leadDays) {
      dewormingsDue.push({
        dewormingId: latest.id,
        goatId: latest.goatId,
        tagNumber: latest.goatTagNumber,
        goatName: latest.goatName,
        productName: latest.productName,
        parasiteTarget: latest.parasiteTarget,
        nextDueDate: toIsoDate(latest.nextDueDate),
        daysUntilDue: daysUntil,
        isOverdue: daysUntil < 0,
      });
    }
  }
  dewormingsDue.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  const dewormingDtos: DewormingDto[] = sortedDeworm.map((d) => {
    const daysUntilDue = d.nextDueDate
      ? diffDaysUtc(d.nextDueDate, asOfDay)
      : null;
    const scheduleStatus =
      daysUntilDue === null
        ? 'NO_NEXT_DATE'
        : daysUntilDue < 0
          ? 'OVERDUE'
          : daysUntilDue <= leadDays
            ? 'DUE_SOON'
            : 'UP_TO_DATE';

    return {
      id: d.id,
      goatId: d.goatId,
      goatTagNumber: d.goatTagNumber,
      goatName: d.goatName,
      protocolId: d.protocolId,
      protocolName: d.protocolName,
      productName: d.productName,
      activeIngredient: d.activeIngredient,
      parasiteTarget: d.parasiteTarget,
      dosage: d.dosage,
      famachaScore: d.famachaScore,
      bodyConditionScore: d.bodyConditionScore,
      administeredDate: toIsoDate(d.administeredDate),
      nextDueDate: d.nextDueDate ? toIsoDate(d.nextDueDate) : null,
      scheduleStatus,
      daysUntilDue,
      costEtb: d.costEtb,
      administeredByName: d.administeredByName,
      notes: d.notes,
    };
  });

  // Mortality Summary Report
  const sortedDeaths = [...params.deaths].sort(
    (a, b) => b.deathDate.getTime() - a.deathDate.getTime()
  );
  const mortalityByCause = new Map<string, MortalityCauseRow>();
  let necropsyCount = 0;

  for (const d of sortedDeaths) {
    if (d.necropsyPerformed) necropsyCount += 1;
    const prevCause = mortalityByCause.get(d.causeCategory);
    if (prevCause) {
      prevCause.count += 1;
      if (d.necropsyPerformed) prevCause.necropsyCount += 1;
    } else {
      mortalityByCause.set(d.causeCategory, {
        causeCategory: d.causeCategory,
        count: 1,
        necropsyCount: d.necropsyPerformed ? 1 : 0,
      });
    }
  }

  const commonDiseases = Array.from(diseaseAgg.values()).sort(
    (a, b) => b.caseCount - a.caseCount
  );
  const treatmentsSummary = Array.from(treatmentAgg.values()).sort(
    (a, b) => b.coursesCount - a.coursesCount
  );
  const byCause = Array.from(mortalityByCause.values()).sort(
    (a, b) => b.count - a.count
  );

  return {
    asOfDate: toIsoDate(asOfDay),
    reminderLeadDays: leadDays,
    stats: {
      openCases,
      underTreatmentCases,
      quarantineCases,
      resolvedCases,
      activeTreatmentsCount,
      activeWithdrawalHolds: activeWithdrawals.length,
      vaccinationsDueOrOverdue: vaccinationsDue.length,
      dewormingsDueOrOverdue: dewormingsDue.length,
      followUpsDueOrOverdue: followUpsDue.length,
      totalMortalityCount: sortedDeaths.length,
    },
    protocols: params.protocols,
    examinations: examDtos,
    treatments: treatmentDtos,
    vaccinations: vaccinationDtos,
    dewormings: dewormingDtos,
    alerts: {
      sickAndOpenCases,
      followUpsDue,
      activeWithdrawals,
      vaccinationsDue,
      dewormingsDue,
    },
    reports: {
      commonDiseases,
      treatmentsSummary,
      mortalitySummary: {
        totalDeaths: sortedDeaths.length,
        necropsyCount,
        byCause,
        recentDeaths: sortedDeaths.map((d) => ({
          id: d.id,
          goatId: d.goatId,
          tagNumber: d.goatTagNumber,
          goatName: d.goatName,
          deathDate: toIsoDate(d.deathDate),
          causeCategory: d.causeCategory,
          causeDetail: d.causeDetail,
          necropsyPerformed: d.necropsyPerformed,
        })),
      },
    },
  };
}
