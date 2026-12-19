import {
  computeWeightOverview,
  type WeightGoatSource,
  type WeightRecordSource,
} from '../nutrition/nutrition.calculator.js';
import type {
  NotificationAlertTypeValue,
  NotificationPriorityValue,
} from './notifications.schema.js';

const MS_PER_DAY = 86_400_000;
const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);

export const PRIORITY_WEIGHT: Record<NotificationPriorityValue, number> = {
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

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

export interface NotificationPreferenceConfig {
  showOnDashboard: boolean;
  minPriority: NotificationPriorityValue;
  deliveryLeadDays: number;
  vaccinationLeadDays: number;
  dewormingLeadDays: number;
  healthExamLeadDays: number;
  enableExpectedDelivery: boolean;
  enableUpcomingVaccination: boolean;
  enableUpcomingDeworming: boolean;
  enableScheduledHealthExam: boolean;
  enableMissedTreatmentFollowup: boolean;
  enableUnusualWeightLoss: boolean;
  enableSickGoat: boolean;
  enablePregnancyComplication: boolean;
  enableNewbornMonitoring: boolean;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferenceConfig = {
  showOnDashboard: true,
  minPriority: 'LOW',
  deliveryLeadDays: 14,
  vaccinationLeadDays: 7,
  dewormingLeadDays: 7,
  healthExamLeadDays: 7,
  enableExpectedDelivery: true,
  enableUpcomingVaccination: true,
  enableUpcomingDeworming: true,
  enableScheduledHealthExam: true,
  enableMissedTreatmentFollowup: true,
  enableUnusualWeightLoss: true,
  enableSickGoat: true,
  enablePregnancyComplication: true,
  enableNewbornMonitoring: true,
};

export interface SmartNotificationsDataset {
  asOf: Date;
  goats: Array<
    WeightGoatSource & {
      healthActivityCount: number;
    }
  >;
  pregnancies: Array<{
    id: string;
    goatId: string;
    tagNumber: string;
    goatName: string | null;
    status: string;
    checkDate: Date;
    expectedKiddingDate: Date | null;
    estimatedFetusCount: number | null;
    confirmationMethod: string;
    complicationsObserved: boolean;
    complicationNotes: string | null;
    notes: string | null;
  }>;
  births: Array<{
    id: string;
    motherId: string;
    motherTagNumber: string;
    motherName: string | null;
    kiddingDate: Date;
    deliveryType: string;
    stillbornCount: number;
    motherInsufficientMilk: boolean;
    complications: string | null;
    kids: Array<{
      id: string;
      kidTagNumber: string;
      kidGoatId: string | null;
      kidGoatStatus: string | null;
      temporaryName: string | null;
      birthWeightKg: number | null;
      birthStatus: string;
      healthCondition: string;
      requiresMonitoring: boolean;
      monitoringNotes: string | null;
      colostrumGiven: boolean;
    }>;
  }>;
  vaccinations: Array<{
    id: string;
    goatId: string;
    tagNumber: string;
    goatName: string | null;
    vaccineName: string;
    diseaseTarget: string;
    administeredDate: Date;
    nextDueDate: Date | null;
  }>;
  dewormings: Array<{
    id: string;
    goatId: string;
    tagNumber: string;
    goatName: string | null;
    productName: string;
    parasiteTarget: string | null;
    administeredDate: Date;
    nextDueDate: Date | null;
  }>;
  healthRecords: Array<{
    id: string;
    goatId: string;
    tagNumber: string;
    goatName: string | null;
    recordedAt: Date;
    symptomSummary: string;
    diagnosis: string | null;
    severity: string;
    quarantineRequired: boolean;
    status: string;
    followUpDate: Date | null;
    followUpCompleted: boolean;
    isVetExam: boolean;
  }>;
  treatments: Array<{
    id: string;
    goatId: string;
    tagNumber: string;
    goatName: string | null;
    medicationName: string;
    startDate: Date;
    followUpDate: Date | null;
    outcome: string;
  }>;
  weightRecords: WeightRecordSource[];
}

export interface GeneratedAlertCandidate {
  alertKey: string;
  alertType: NotificationAlertTypeValue;
  priority: NotificationPriorityValue;
  title: string;
  titleAm: string;
  message: string;
  messageAm: string;
  goatId: string | null;
  sourceTable: string;
  sourceRecordId: string;
  dueDate: Date | null;
}

export function isAlertCategoryEnabled(
  alertType: NotificationAlertTypeValue,
  prefs: NotificationPreferenceConfig
): boolean {
  switch (alertType) {
    case 'EXPECTED_DELIVERY':
      return prefs.enableExpectedDelivery;
    case 'UPCOMING_VACCINATION':
      return prefs.enableUpcomingVaccination;
    case 'UPCOMING_DEWORMING':
      return prefs.enableUpcomingDeworming;
    case 'SCHEDULED_HEALTH_EXAM':
      return prefs.enableScheduledHealthExam;
    case 'MISSED_TREATMENT_FOLLOWUP':
      return prefs.enableMissedTreatmentFollowup;
    case 'UNUSUAL_WEIGHT_LOSS':
      return prefs.enableUnusualWeightLoss;
    case 'SICK_GOAT':
      return prefs.enableSickGoat;
    case 'PREGNANCY_COMPLICATION':
      return prefs.enablePregnancyComplication;
    case 'NEWBORN_MONITORING':
      return prefs.enableNewbornMonitoring;
  }
}

/**
 * Generates active smart farm notifications from real database records across all 9 alert types.
 * Safety rule: Never automatically diagnoses or speculates on diseases — reports observed symptoms,
 * statuses, weights, and clinician-recorded diagnoses only.
 */
export function generateSmartNotifications(
  dataset: SmartNotificationsDataset,
  prefs: NotificationPreferenceConfig = DEFAULT_NOTIFICATION_PREFERENCES
): GeneratedAlertCandidate[] {
  const asOfDay = startOfUtcDay(dataset.asOf);
  const candidates: GeneratedAlertCandidate[] = [];
  const onFarmGoats = dataset.goats.filter(
    (g) => !OFF_FARM_STATUSES.has(g.status)
  );
  const onFarmMap = new Map(onFarmGoats.map((g) => [g.id, g]));

  // 1. Expected Goat Deliveries
  for (const p of dataset.pregnancies) {
    if (!onFarmMap.has(p.goatId)) continue;
    if (p.status !== 'CONFIRMED' && p.status !== 'SUSPECTED') continue;
    if (!p.expectedKiddingDate) continue;

    const daysUntil = diffDaysUtc(p.expectedKiddingDate, asOfDay);
    if (daysUntil > prefs.deliveryLeadDays) continue;

    const dueIso = toIsoDate(p.expectedKiddingDate);
    const goatLabel = `${p.tagNumber}${p.goatName ? ` (${p.goatName})` : ''}`;
    const priority: NotificationPriorityValue =
      daysUntil <= 0 ? 'URGENT' : daysUntil <= 3 ? 'HIGH' : 'MEDIUM';

    candidates.push({
      alertKey: `EXPECTED_DELIVERY:${p.id}`,
      alertType: 'EXPECTED_DELIVERY',
      priority,
      title:
        daysUntil < 0
          ? `Overdue expected delivery for ${goatLabel}`
          : daysUntil === 0
            ? `Expected delivery due today for ${goatLabel}`
            : `Upcoming delivery in ${daysUntil} day(s) for ${goatLabel}`,
      titleAm: `ለፍየል ${goatLabel} የሚጠበቅ የወሊድ ቀን (${dueIso})`,
      message: `Expected kidding date ${dueIso} (${p.status} via ${p.confirmationMethod}). Prepare clean maternity pen and monitor labor signs.`,
      messageAm: `የሚጠበቀው የወሊድ ቀን ${dueIso} (${p.confirmationMethod})። የመውለጃ ቦታ ያዘጋጁ።`,
      goatId: p.goatId,
      sourceTable: 'pregnancy_records',
      sourceRecordId: p.id,
      dueDate: p.expectedKiddingDate,
    });
  }

  // 2. Upcoming / Overdue Vaccination (deduplicated per goat + diseaseTarget)
  const latestVaxByGoatTarget = new Map<
    string,
    SmartNotificationsDataset['vaccinations'][number]
  >();
  for (const v of dataset.vaccinations) {
    if (!onFarmMap.has(v.goatId)) continue;
    const key = `${v.goatId}::${v.diseaseTarget.trim().toLowerCase()}`;
    const existing = latestVaxByGoatTarget.get(key);
    if (
      !existing ||
      v.administeredDate.getTime() > existing.administeredDate.getTime()
    ) {
      latestVaxByGoatTarget.set(key, v);
    }
  }
  for (const v of latestVaxByGoatTarget.values()) {
    if (!v.nextDueDate) continue;
    const daysUntil = diffDaysUtc(v.nextDueDate, asOfDay);
    if (daysUntil > prefs.vaccinationLeadDays) continue;

    const dueIso = toIsoDate(v.nextDueDate);
    const goatLabel = `${v.tagNumber}${v.goatName ? ` (${v.goatName})` : ''}`;
    const priority: NotificationPriorityValue =
      daysUntil <= -7 ? 'URGENT' : daysUntil < 0 ? 'HIGH' : 'MEDIUM';

    candidates.push({
      alertKey: `UPCOMING_VACCINATION:${v.id}`,
      alertType: 'UPCOMING_VACCINATION',
      priority,
      title:
        daysUntil < 0
          ? `Overdue ${v.diseaseTarget} vaccination for ${goatLabel}`
          : `Upcoming ${v.diseaseTarget} vaccination for ${goatLabel}`,
      titleAm: `ለፍየል ${goatLabel} የ${v.diseaseTarget} ክትባት (${dueIso})`,
      message: `${v.vaccineName} booster due ${dueIso} (${daysUntil < 0 ? `${Math.abs(daysUntil)} day(s) overdue` : `in ${daysUntil} day(s)`}).`,
      messageAm: `${v.vaccineName} የክትባት ቀን ${dueIso}።`,
      goatId: v.goatId,
      sourceTable: 'vaccinations',
      sourceRecordId: v.id,
      dueDate: v.nextDueDate,
    });
  }

  // 3. Upcoming / Overdue Deworming (deduplicated per goat + target)
  const latestDewormByGoatTarget = new Map<
    string,
    SmartNotificationsDataset['dewormings'][number]
  >();
  for (const dw of dataset.dewormings) {
    if (!onFarmMap.has(dw.goatId)) continue;
    const key = `${dw.goatId}::${(dw.parasiteTarget || dw.productName).trim().toLowerCase()}`;
    const existing = latestDewormByGoatTarget.get(key);
    if (
      !existing ||
      dw.administeredDate.getTime() > existing.administeredDate.getTime()
    ) {
      latestDewormByGoatTarget.set(key, dw);
    }
  }
  for (const dw of latestDewormByGoatTarget.values()) {
    if (!dw.nextDueDate) continue;
    const daysUntil = diffDaysUtc(dw.nextDueDate, asOfDay);
    if (daysUntil > prefs.dewormingLeadDays) continue;

    const dueIso = toIsoDate(dw.nextDueDate);
    const goatLabel = `${dw.tagNumber}${dw.goatName ? ` (${dw.goatName})` : ''}`;
    const priority: NotificationPriorityValue =
      daysUntil <= -7 ? 'HIGH' : daysUntil < 0 ? 'MEDIUM' : 'LOW';

    candidates.push({
      alertKey: `UPCOMING_DEWORMING:${dw.id}`,
      alertType: 'UPCOMING_DEWORMING',
      priority,
      title:
        daysUntil < 0
          ? `Overdue deworming for ${goatLabel}`
          : `Upcoming deworming for ${goatLabel}`,
      titleAm: `ለፍየል ${goatLabel} የትል መድኃኒት (${dueIso})`,
      message: `${dw.productName}${dw.parasiteTarget ? ` (${dw.parasiteTarget})` : ''} scheduled for ${dueIso}.`,
      messageAm: `${dw.productName} የትል መድኃኒት ቀን ${dueIso}።`,
      goatId: dw.goatId,
      sourceTable: 'dewormings',
      sourceRecordId: dw.id,
      dueDate: dw.nextDueDate,
    });
  }

  // 4. Scheduled Health Examinations & 5. Missed Treatment Follow-ups
  for (const hr of dataset.healthRecords) {
    if (!onFarmMap.has(hr.goatId)) continue;
    if (!hr.followUpDate || hr.followUpCompleted) continue;

    const daysUntil = diffDaysUtc(hr.followUpDate, asOfDay);
    const dueIso = toIsoDate(hr.followUpDate);
    const goatLabel = `${hr.tagNumber}${hr.goatName ? ` (${hr.goatName})` : ''}`;

    if (daysUntil < 0) {
      const overdueDays = Math.abs(daysUntil);
      candidates.push({
        alertKey: `MISSED_TREATMENT_FOLLOWUP:hr:${hr.id}`,
        alertType: 'MISSED_TREATMENT_FOLLOWUP',
        priority: overdueDays >= 3 ? 'URGENT' : 'HIGH',
        title: `Missed health/treatment follow-up for ${goatLabel}`,
        titleAm: `ለፍየል ${goatLabel} ያለፈ የድጋሚ ሕክምና ምርመራ`,
        message: `Follow-up examination scheduled for ${dueIso} is ${overdueDays} day(s) overdue. Clinical re-check needed (reported signs: ${hr.symptomSummary}).`,
        messageAm: `ለ${dueIso} የተቀጠረው የድጋሚ ምርመራ ${overdueDays} ቀን አልፎታል።`,
        goatId: hr.goatId,
        sourceTable: 'health_records',
        sourceRecordId: hr.id,
        dueDate: hr.followUpDate,
      });
    } else if (daysUntil <= prefs.healthExamLeadDays) {
      candidates.push({
        alertKey: `SCHEDULED_HEALTH_EXAM:hr:${hr.id}`,
        alertType: 'SCHEDULED_HEALTH_EXAM',
        priority: daysUntil <= 1 ? 'HIGH' : 'MEDIUM',
        title: `Scheduled health examination for ${goatLabel}`,
        titleAm: `ለፍየል ${goatLabel} የታቀደ የጤና ምርመራ`,
        message: `Scheduled examination due ${dueIso} (${daysUntil === 0 ? 'today' : `in ${daysUntil} day(s)`}).`,
        messageAm: `የጤና ምርመራ ቀን ${dueIso}።`,
        goatId: hr.goatId,
        sourceTable: 'health_records',
        sourceRecordId: hr.id,
        dueDate: hr.followUpDate,
      });
    }
  }

  // Also check ongoing TreatmentRecord follow-up dates that weren't already covered
  for (const tr of dataset.treatments) {
    if (!onFarmMap.has(tr.goatId)) continue;
    if (!tr.followUpDate || tr.outcome === 'RECOVERED') continue;
    const daysUntil = diffDaysUtc(tr.followUpDate, asOfDay);
    const dueIso = toIsoDate(tr.followUpDate);
    const goatLabel = `${tr.tagNumber}${tr.goatName ? ` (${tr.goatName})` : ''}`;

    if (daysUntil < 0) {
      candidates.push({
        alertKey: `MISSED_TREATMENT_FOLLOWUP:tr:${tr.id}`,
        alertType: 'MISSED_TREATMENT_FOLLOWUP',
        priority: Math.abs(daysUntil) >= 3 ? 'URGENT' : 'HIGH',
        title: `Missed treatment follow-up (${tr.medicationName}) for ${goatLabel}`,
        titleAm: `ለፍየል ${goatLabel} ያለፈ የመድኃኒት ክትትል`,
        message: `Treatment follow-up for ${tr.medicationName} due ${dueIso} is ${Math.abs(daysUntil)} day(s) overdue. Request clinician reassessment.`,
        messageAm: `የ${tr.medicationName} ሕክምና ክትትል ቀን ${dueIso} አልፏል።`,
        goatId: tr.goatId,
        sourceTable: 'treatments',
        sourceRecordId: tr.id,
        dueDate: tr.followUpDate,
      });
    }
  }

  // Baseline health screening reminders for goats with zero health/vax/deworming activity
  for (const g of onFarmGoats) {
    if (g.healthActivityCount === 0) {
      const goatLabel = `${g.tagNumber}${g.name ? ` (${g.name})` : ''}`;
      candidates.push({
        alertKey: `SCHEDULED_HEALTH_EXAM:baseline:${g.id}`,
        alertType: 'SCHEDULED_HEALTH_EXAM',
        priority: 'LOW',
        title: `Initial health examination needed for ${goatLabel}`,
        titleAm: `ለፍየል ${goatLabel} የመጀመሪያ የጤና ምርመራ ያስፈልጋል`,
        message: `${goatLabel} has no recorded health examination, vaccination, or deworming entry yet.`,
        messageAm: `ለ${goatLabel} እስካሁን የጤና፣ የክትባት ወይም የትል መድኃኒት መዝገብ የለም።`,
        goatId: g.id,
        sourceTable: 'goats',
        sourceRecordId: g.id,
        dueDate: null,
      });
    }
  }

  // 6. Unusual Weight Loss (strictly non-diagnostic!)
  const weightOverview = computeWeightOverview({
    asOf: asOfDay,
    goats: onFarmGoats,
    weights: dataset.weightRecords,
  });

  for (const alert of weightOverview.unexpectedWeightLossAlerts) {
    const goatLabel = `${alert.tagNumber}${alert.name ? ` (${alert.name})` : ''}`;
    candidates.push({
      alertKey: `UNUSUAL_WEIGHT_LOSS:${alert.goatId}:${alert.measuredAt}`,
      alertType: 'UNUSUAL_WEIGHT_LOSS',
      priority: alert.severity === 'CRITICAL' ? 'URGENT' : 'HIGH',
      title: `Unusual weight loss detected for ${goatLabel}`,
      titleAm: `በፍየል ${goatLabel} ላይ ያልተጠበቀ የክብደት መቀነስ`,
      message: `${alert.reason}. Inspect feed intake, hydration, and schedule a veterinary physical exam (no automated diagnosis assumed).`,
      messageAm: `${alert.reason}። የመኖ አወሳሰድን ይፈትሹ እና የእንስሳት ሐኪም ምርመራ ያድርጉ።`,
      goatId: alert.goatId,
      sourceTable: 'weight_records',
      sourceRecordId: alert.goatId,
      dueDate: new Date(`${alert.measuredAt}T00:00:00.000Z`),
    });
  }

  // 7. Sick Goats (strictly non-diagnostic! Report recorded status/symptoms or clinician-entered diagnosis only)
  const sickCoveredGoats = new Set<string>();
  for (const hr of dataset.healthRecords) {
    if (!onFarmMap.has(hr.goatId)) continue;
    if (hr.status !== 'OPEN' && hr.status !== 'UNDER_TREATMENT') continue;
    if (sickCoveredGoats.has(hr.goatId)) continue;
    sickCoveredGoats.add(hr.goatId);

    const goatLabel = `${hr.tagNumber}${hr.goatName ? ` (${hr.goatName})` : ''}`;
    const priority: NotificationPriorityValue =
      hr.severity === 'CRITICAL' || hr.quarantineRequired
        ? 'URGENT'
        : hr.severity === 'HIGH'
          ? 'HIGH'
          : 'MEDIUM';

    const recordedInfo = hr.diagnosis
      ? `Clinician-recorded diagnosis: ${hr.diagnosis}.`
      : `Awaiting veterinary diagnosis.`;

    candidates.push({
      alertKey: `SICK_GOAT:hr:${hr.id}`,
      alertType: 'SICK_GOAT',
      priority,
      title: hr.quarantineRequired
        ? `Quarantined / sick goat alert: ${goatLabel}`
        : `Sick goat under observation: ${goatLabel}`,
      titleAm: `የታመመ / ለይቶ ማቆያ ውስጥ ያለ ፍየል: ${goatLabel}`,
      message: `Reported signs: ${hr.symptomSummary}. ${recordedInfo} (Status: ${hr.status}, Severity: ${hr.severity}).`,
      messageAm: `ምልክቶች: ${hr.symptomSummary}። ሁኔታ: ${hr.status}።`,
      goatId: hr.goatId,
      sourceTable: 'health_records',
      sourceRecordId: hr.id,
      dueDate: hr.recordedAt,
    });
  }

  for (const g of onFarmGoats) {
    if (
      (g.status === 'SICK' || g.status === 'QUARANTINE') &&
      !sickCoveredGoats.has(g.id)
    ) {
      const goatLabel = `${g.tagNumber}${g.name ? ` (${g.name})` : ''}`;
      candidates.push({
        alertKey: `SICK_GOAT:goat:${g.id}`,
        alertType: 'SICK_GOAT',
        priority: g.status === 'QUARANTINE' ? 'URGENT' : 'HIGH',
        title: `Goat marked ${g.status}: ${goatLabel}`,
        titleAm: `ፍየል ${goatLabel} በ${g.status} ሁኔታ ላይ ነው`,
        message: `${goatLabel} has herd status ${g.status} without an active open examination record. Veterinary physical examination recommended.`,
        messageAm: `${goatLabel} በ${g.status} ሁኔታ ላይ ስለሆነ የሐኪም ምርመራ ያስፈልጋል።`,
        goatId: g.id,
        sourceTable: 'goats',
        sourceRecordId: g.id,
        dueDate: null,
      });
    }
  }

  // 8. Pregnancy Complications (recent 180 days miscarriages, pregnancy complications, or assisted/stillborn births)
  const cutoffMs = asOfDay.getTime() - 180 * MS_PER_DAY;
  for (const p of dataset.pregnancies) {
    if (
      (p.status === 'MISCARRIED' || p.complicationsObserved) &&
      startOfUtcDay(p.checkDate).getTime() >= cutoffMs
    ) {
      const goatLabel = `${p.tagNumber}${p.goatName ? ` (${p.goatName})` : ''}`;
      candidates.push({
        alertKey: `PREGNANCY_COMPLICATION:preg:${p.id}`,
        alertType: 'PREGNANCY_COMPLICATION',
        priority: p.status === 'MISCARRIED' ? 'HIGH' : 'MEDIUM',
        title: `Pregnancy complication / loss recorded for ${goatLabel}`,
        titleAm: `በፍየል ${goatLabel} ላይ የእርግዝና ችግር ተመዝግቧል`,
        message:
          p.complicationNotes?.trim() ||
          p.notes?.trim() ||
          `Pregnancy status: ${p.status} on ${toIsoDate(p.checkDate)}.`,
        messageAm: `የእርግዝና ሁኔታ (${p.status}) በ${toIsoDate(p.checkDate)} ተመዝግቧል።`,
        goatId: p.goatId,
        sourceTable: 'pregnancy_records',
        sourceRecordId: p.id,
        dueDate: p.checkDate,
      });
    }
  }

  for (const b of dataset.births) {
    const hasComp =
      b.stillbornCount > 0 ||
      b.deliveryType !== 'NORMAL' ||
      Boolean(b.complications?.trim());
    if (hasComp && startOfUtcDay(b.kiddingDate).getTime() >= cutoffMs) {
      const goatLabel = `${b.motherTagNumber}${b.motherName ? ` (${b.motherName})` : ''}`;
      candidates.push({
        alertKey: `PREGNANCY_COMPLICATION:birth:${b.id}`,
        alertType: 'PREGNANCY_COMPLICATION',
        priority: b.stillbornCount > 0 ? 'HIGH' : 'MEDIUM',
        title: `Birth complication alert for mother ${goatLabel}`,
        titleAm: `ለእናት ፍየል ${goatLabel} የወሊድ ችግር ማንቂያ`,
        message:
          b.complications?.trim() ||
          `${b.deliveryType} delivery on ${toIsoDate(b.kiddingDate)} (${b.stillbornCount} stillborn). Monitor mother postpartum recovery.`,
        messageAm: `በ${toIsoDate(b.kiddingDate)} የወሊድ ችግር / ${b.deliveryType} ወሊድ ተመዝግቧል።`,
        goatId: b.motherId,
        sourceTable: 'birth_records',
        sourceRecordId: b.id,
        dueDate: b.kiddingDate,
      });
    }
  }

  // 9. Newborn Monitoring (kids <= 60 days old needing special monitoring, missed colostrum, low weight < 2.2 kg, or mother insufficient milk)
  const newbornCutoffMs = asOfDay.getTime() - 60 * MS_PER_DAY;
  for (const b of dataset.births) {
    if (startOfUtcDay(b.kiddingDate).getTime() < newbornCutoffMs) continue;
    for (const k of b.kids) {
      if (k.birthStatus !== 'ALIVE') continue;
      if (k.kidGoatStatus && OFF_FARM_STATUSES.has(k.kidGoatStatus)) continue;

      const lowWeight = k.birthWeightKg !== null && k.birthWeightKg < 2.2;
      const needsWatch =
        k.requiresMonitoring ||
        !k.colostrumGiven ||
        lowWeight ||
        b.motherInsufficientMilk ||
        k.healthCondition !== 'HEALTHY';

      if (!needsWatch) continue;

      const reasons: string[] = [];
      if (k.requiresMonitoring) reasons.push('flagged for close monitoring');
      if (!k.colostrumGiven) reasons.push('colostrum not confirmed');
      if (lowWeight) reasons.push(`low birth weight (${k.birthWeightKg} kg)`);
      if (b.motherInsufficientMilk) reasons.push('mother insufficient milk');
      if (k.healthCondition !== 'HEALTHY') {
        reasons.push(`condition: ${k.healthCondition}`);
      }
      if (k.monitoringNotes) reasons.push(k.monitoringNotes);

      const priority: NotificationPriorityValue =
        !k.colostrumGiven || lowWeight || b.motherInsufficientMilk
          ? 'URGENT'
          : 'HIGH';

      candidates.push({
        alertKey: `NEWBORN_MONITORING:kid:${k.id}`,
        alertType: 'NEWBORN_MONITORING',
        priority,
        title: `Newborn monitoring needed for kid ${k.kidTagNumber}`,
        titleAm: `ለአዲስ ግልገል ${k.kidTagNumber} ልዩ ክትትል ያስፈልጋል`,
        message: `Dam ${b.motherTagNumber} (born ${toIsoDate(b.kiddingDate)}): ${reasons.join('; ')}.`,
        messageAm: `እናት ${b.motherTagNumber} (ልደት ${toIsoDate(b.kiddingDate)}): ${reasons.join('; ')}።`,
        goatId: k.kidGoatId ?? b.motherId,
        sourceTable: 'kid_records',
        sourceRecordId: k.id,
        dueDate: b.kiddingDate,
      });
    }
  }

  return candidates.sort(
    (a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]
  );
}
