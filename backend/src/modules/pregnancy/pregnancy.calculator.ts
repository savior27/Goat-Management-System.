export const DEFAULT_GESTATION_DAYS = 150;
export const DEFAULT_PREGNANCY_CHECK_LEAD_DAYS = 35;
const MS_PER_DAY = 86_400_000;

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
    (startOfUtcDay(target).getTime() - startOfUtcDay(base).getTime()) / MS_PER_DAY
  );
}

export function calculateExpectedDueDateFromMating(
  breedingDate: Date,
  gestationDays = DEFAULT_GESTATION_DAYS
): Date {
  return addUtcDays(breedingDate, gestationDays);
}

export interface PregnancyMonitorGoatInput {
  id: string;
  tagNumber: string;
  name: string | null;
  breed: string;
  status: string;
  primaryPhotoUrl: string | null;
}

export interface PregnancyMonitorBreedingInput {
  id: string;
  doeId: string;
  doeTagNumber: string;
  doeName: string | null;
  doeBreed: string;
  doePhotoUrl: string | null;
  sireId: string | null;
  sireTagNumber: string | null;
  sireName: string | null;
  sireExternalInfo: string | null;
  breedingMethod: string;
  breedingDate: Date;
  expectedCheckDate: Date | null;
  expectedDueDate: Date | null;
  outcome: string;
  notes: string | null;
}

export interface PregnancyMonitorRecordInput {
  id: string;
  goatId: string;
  goatTagNumber: string;
  goatName: string | null;
  goatBreed: string;
  goatStatus: string;
  goatPhotoUrl: string | null;
  breedingRecordId: string | null;
  matingDate: Date | null;
  sireTagNumber: string | null;
  sireName: string | null;
  checkDate: Date;
  confirmationMethod: string;
  status: 'SUSPECTED' | 'CONFIRMED' | 'NOT_PREGNANT' | 'MISCARRIED' | 'COMPLETED';
  estimatedFetusCount: number | null;
  expectedKiddingDate: Date | null;
  isVetExam: boolean;
  examinerName: string | null;
  complicationsObserved: boolean;
  complicationNotes: string | null;
  dueDateAdjustedReason: string | null;
  vetAdjustedAt: Date | null;
  checkedByName: string | null;
  notes: string | null;
  createdAt: Date;
}

export interface PregnancyMonitorBirthInput {
  id: string;
  motherId: string;
  motherTagNumber: string;
  motherName: string | null;
  kiddingDate: Date;
  birthType: string;
  deliveryType: string;
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
}

export interface PregnantGoatCardDto {
  pregnancyRecordId: string;
  goatId: string;
  tagNumber: string;
  name: string | null;
  breed: string;
  primaryPhotoUrl: string | null;
  status: 'CONFIRMED' | 'SUSPECTED';
  matingDate: string | null;
  sireTagNumber: string | null;
  sireName: string | null;
  estimatedDeliveryDate: string | null;
  defaultEstimatedDeliveryDate: string | null;
  isVetAdjusted: boolean;
  dueDateAdjustedReason: string | null;
  daysPregnant: number | null;
  daysRemaining: number | null;
  isOverdue: boolean;
  estimatedFetusCount: number | null;
  confirmationMethod: string;
  checkDate: string;
  isVetExam: boolean;
  examinerName: string | null;
  complicationsObserved: boolean;
  complicationNotes: string | null;
  notes: string | null;
}

export interface PregnancyExamAlertDto {
  breedingRecordId: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  primaryPhotoUrl: string | null;
  breedingDate: string;
  expectedCheckDate: string;
  daysUntilDue: number;
  isOverdue: boolean;
  currentCheckStatus: string | null;
}

export interface DeliveryAlertDto {
  pregnancyRecordId: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  primaryPhotoUrl: string | null;
  matingDate: string | null;
  estimatedDeliveryDate: string;
  daysRemaining: number;
  daysOverdue: number;
  status: string;
  fetusCount: number | null;
  confirmationMethod: string;
  isVetAdjusted: boolean;
}

export interface PregnancyComplicationAlertDto {
  id: string;
  sourceType: 'PREGNANCY_COMPLICATION' | 'PREGNANCY_LOSS' | 'BIRTH_COMPLICATION';
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  eventDate: string;
  summary: string;
  isVetExam: boolean;
}

export type PregnancyCalendarEventType =
  | 'MATING'
  | 'PREGNANCY_CHECK'
  | 'VET_EXAM'
  | 'EXPECTED_DELIVERY'
  | 'OVERDUE_DELIVERY'
  | 'PREGNANCY_LOSS';

export interface PregnancyCalendarEventDto {
  id: string;
  date: string;
  type: PregnancyCalendarEventType;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  title: string;
  detail: string;
}

export interface ReproductiveHistoryEventDto {
  id: string;
  eventType:
    | 'MATING'
    | 'PREGNANCY_EXAM'
    | 'PREGNANCY_CONFIRMATION'
    | 'PREGNANCY_LOSS'
    | 'BIRTH';
  eventDate: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  summary: string;
  detail: string | null;
  statusBadge: string;
  isVetExam: boolean;
  complicationsObserved: boolean;
}

export interface PregnancyExaminationDto {
  id: string;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  goatBreed: string;
  primaryPhotoUrl: string | null;
  breedingRecordId: string | null;
  matingDate: string | null;
  sireTagNumber: string | null;
  checkDate: string;
  confirmationMethod: string;
  status: string;
  estimatedFetusCount: number | null;
  expectedKiddingDate: string | null;
  defaultEstimatedDeliveryDate: string | null;
  isVetAdjusted: boolean;
  isVetExam: boolean;
  examinerName: string | null;
  complicationsObserved: boolean;
  complicationNotes: string | null;
  dueDateAdjustedReason: string | null;
  vetAdjustedAt: string | null;
  checkedByName: string | null;
  notes: string | null;
}

export interface PregnancyMonitoringOverviewDto {
  asOfDate: string;
  gestationDays: number;
  reminderLeadDays: number;
  pregnantGoats: PregnantGoatCardDto[];
  alerts: {
    pregnancyExamsDue: PregnancyExamAlertDto[];
    upcomingDeliveries: DeliveryAlertDto[];
    overdueDeliveries: DeliveryAlertDto[];
    pregnancyComplications: PregnancyComplicationAlertDto[];
  };
  calendarEvents: PregnancyCalendarEventDto[];
  examinations: PregnancyExaminationDto[];
  reproductiveHistory: ReproductiveHistoryEventDto[];
}

const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);

export function computePregnancyMonitoringOverview(params: {
  asOf?: Date;
  gestationDays?: number;
  reminderLeadDays?: number;
  goats: PregnancyMonitorGoatInput[];
  breedings: PregnancyMonitorBreedingInput[];
  pregnancies: PregnancyMonitorRecordInput[];
  births: PregnancyMonitorBirthInput[];
}): PregnancyMonitoringOverviewDto {
  const asOfDay = startOfUtcDay(params.asOf ?? new Date());
  const gestationDays = params.gestationDays ?? DEFAULT_GESTATION_DAYS;
  const leadDays = params.reminderLeadDays ?? 14;

  const activeGoatMap = new Map(
    params.goats
      .filter((g) => !OFF_FARM_STATUSES.has(g.status))
      .map((g) => [g.id, g])
  );

  // Deduplicate active pregnancies: latest active CONFIRMED or SUSPECTED record per goat
  const activePregByGoat = new Map<string, PregnancyMonitorRecordInput>();
  const sortedPregnancies = [...params.pregnancies].sort(
    (a, b) =>
      b.checkDate.getTime() - a.checkDate.getTime() ||
      b.createdAt.getTime() - a.createdAt.getTime()
  );

  for (const p of sortedPregnancies) {
    if (!activeGoatMap.has(p.goatId)) continue;
    if (p.status !== 'CONFIRMED' && p.status !== 'SUSPECTED') continue;
    if (!activePregByGoat.has(p.goatId)) {
      activePregByGoat.set(p.goatId, p);
    }
  }

  const pregnantGoats: PregnantGoatCardDto[] = [];
  const upcomingDeliveries: DeliveryAlertDto[] = [];
  const overdueDeliveries: DeliveryAlertDto[] = [];
  const calendarEvents: PregnancyCalendarEventDto[] = [];

  for (const preg of activePregByGoat.values()) {
    const defaultEstDate = preg.matingDate
      ? calculateExpectedDueDateFromMating(preg.matingDate, gestationDays)
      : null;
    const estDate = preg.expectedKiddingDate ?? defaultEstDate;
    const estIso = estDate ? toIsoDate(estDate) : null;
    const defaultIso = defaultEstDate ? toIsoDate(defaultEstDate) : null;
    const isVetAdjusted = Boolean(
      preg.vetAdjustedAt ||
        preg.dueDateAdjustedReason ||
        (estIso && defaultIso && estIso !== defaultIso)
    );

    const daysPregnant = preg.matingDate
      ? Math.max(0, diffDaysUtc(asOfDay, preg.matingDate))
      : null;
    const daysRemaining = estDate ? diffDaysUtc(estDate, asOfDay) : null;
    const isOverdue = daysRemaining !== null && daysRemaining < 0;

    pregnantGoats.push({
      pregnancyRecordId: preg.id,
      goatId: preg.goatId,
      tagNumber: preg.goatTagNumber,
      name: preg.goatName,
      breed: preg.goatBreed,
      primaryPhotoUrl: preg.goatPhotoUrl,
      status: preg.status as 'CONFIRMED' | 'SUSPECTED',
      matingDate: preg.matingDate ? toIsoDate(preg.matingDate) : null,
      sireTagNumber: preg.sireTagNumber,
      sireName: preg.sireName,
      estimatedDeliveryDate: estIso,
      defaultEstimatedDeliveryDate: defaultIso,
      isVetAdjusted,
      dueDateAdjustedReason: preg.dueDateAdjustedReason,
      daysPregnant,
      daysRemaining,
      isOverdue,
      estimatedFetusCount: preg.estimatedFetusCount,
      confirmationMethod: preg.confirmationMethod,
      checkDate: toIsoDate(preg.checkDate),
      isVetExam: preg.isVetExam,
      examinerName: preg.examinerName,
      complicationsObserved: preg.complicationsObserved,
      complicationNotes: preg.complicationNotes,
      notes: preg.notes,
    });

    if (estIso && daysRemaining !== null) {
      const alertItem: DeliveryAlertDto = {
        pregnancyRecordId: preg.id,
        goatId: preg.goatId,
        tagNumber: preg.goatTagNumber,
        goatName: preg.goatName,
        primaryPhotoUrl: preg.goatPhotoUrl,
        matingDate: preg.matingDate ? toIsoDate(preg.matingDate) : null,
        estimatedDeliveryDate: estIso,
        daysRemaining,
        daysOverdue: daysRemaining < 0 ? Math.abs(daysRemaining) : 0,
        status: preg.status,
        fetusCount: preg.estimatedFetusCount,
        confirmationMethod: preg.confirmationMethod,
        isVetAdjusted,
      };

      if (daysRemaining < 0) {
        overdueDeliveries.push(alertItem);
        calendarEvents.push({
          id: `cal-overdue-${preg.id}`,
          date: estIso,
          type: 'OVERDUE_DELIVERY',
          goatId: preg.goatId,
          tagNumber: preg.goatTagNumber,
          goatName: preg.goatName,
          title: `Overdue Delivery (${Math.abs(daysRemaining)}d)`,
          detail: `${preg.goatTagNumber} expected ${estIso} (${preg.status})`,
        });
      } else {
        if (daysRemaining <= 30) {
          upcomingDeliveries.push(alertItem);
        }
        calendarEvents.push({
          id: `cal-due-${preg.id}`,
          date: estIso,
          type: 'EXPECTED_DELIVERY',
          goatId: preg.goatId,
          tagNumber: preg.goatTagNumber,
          goatName: preg.goatName,
          title: `Est. Delivery${isVetAdjusted ? ' (Vet)' : ''}`,
          detail: `${preg.goatTagNumber}${preg.estimatedFetusCount ? ` • ${preg.estimatedFetusCount} kid(s) est.` : ''}`,
        });
      }
    }
  }

  pregnantGoats.sort((a, b) =>
    (a.estimatedDeliveryDate ?? '9999').localeCompare(
      b.estimatedDeliveryDate ?? '9999'
    )
  );
  upcomingDeliveries.sort((a, b) => a.daysRemaining - b.daysRemaining);
  overdueDeliveries.sort((a, b) => b.daysOverdue - a.daysOverdue);

  // Map linked pregnancy checks by breedingRecordId
  const checksByBreedingId = new Map<string, PregnancyMonitorRecordInput[]>();
  for (const p of sortedPregnancies) {
    if (!p.breedingRecordId) continue;
    const list = checksByBreedingId.get(p.breedingRecordId) ?? [];
    list.push(p);
    checksByBreedingId.set(p.breedingRecordId, list);
  }

  // Pregnancy exam alerts: PENDING breedings awaiting confirmation (no final CONFIRMED/NOT_PREGNANT/MISCARRIED/COMPLETED check)
  const pregnancyExamsDue: PregnancyExamAlertDto[] = [];
  for (const b of params.breedings) {
    if (!activeGoatMap.has(b.doeId)) continue;
    const matingIso = toIsoDate(b.breedingDate);

    calendarEvents.push({
      id: `cal-mating-${b.id}`,
      date: matingIso,
      type: 'MATING',
      goatId: b.doeId,
      tagNumber: b.doeTagNumber,
      goatName: b.doeName,
      title: `Mating (${b.breedingMethod})`,
      detail: `${b.doeTagNumber} × ${b.sireTagNumber ?? b.sireExternalInfo ?? 'External Sire'}`,
    });

    if (b.outcome !== 'PENDING') continue;

    const linkedChecks = checksByBreedingId.get(b.id) ?? [];
    const latestCheck = linkedChecks[0] ?? null;
    if (
      latestCheck &&
      ['CONFIRMED', 'NOT_PREGNANT', 'MISCARRIED', 'COMPLETED'].includes(
        latestCheck.status
      )
    ) {
      continue;
    }

    const expectedCheck =
      b.expectedCheckDate ??
      addUtcDays(b.breedingDate, DEFAULT_PREGNANCY_CHECK_LEAD_DAYS);
    const daysUntil = diffDaysUtc(expectedCheck, asOfDay);

    calendarEvents.push({
      id: `cal-check-${b.id}`,
      date: toIsoDate(expectedCheck),
      type: 'PREGNANCY_CHECK',
      goatId: b.doeId,
      tagNumber: b.doeTagNumber,
      goatName: b.doeName,
      title: 'Pregnancy Exam Due',
      detail: `Mated ${matingIso} — confirm via palpation/ultrasound`,
    });

    if (daysUntil <= leadDays) {
      pregnancyExamsDue.push({
        breedingRecordId: b.id,
        goatId: b.doeId,
        tagNumber: b.doeTagNumber,
        goatName: b.doeName,
        primaryPhotoUrl: b.doePhotoUrl,
        breedingDate: matingIso,
        expectedCheckDate: toIsoDate(expectedCheck),
        daysUntilDue: daysUntil,
        isOverdue: daysUntil < 0,
        currentCheckStatus: latestCheck?.status ?? null,
      });
    }
  }
  pregnancyExamsDue.sort((a, b) => a.daysUntilDue - b.daysUntilDue);

  // Complications & losses alerts + vet exam/loss calendar markers
  const recentCutoffMs = asOfDay.getTime() - 180 * MS_PER_DAY;
  const pregnancyComplications: PregnancyComplicationAlertDto[] = [];

  for (const p of sortedPregnancies) {
    const checkIso = toIsoDate(p.checkDate);
    if (p.status === 'MISCARRIED') {
      calendarEvents.push({
        id: `cal-loss-${p.id}`,
        date: checkIso,
        type: 'PREGNANCY_LOSS',
        goatId: p.goatId,
        tagNumber: p.goatTagNumber,
        goatName: p.goatName,
        title: 'Pregnancy Loss',
        detail: p.complicationNotes || p.notes || 'Miscarriage / pregnancy loss',
      });
    } else if (p.isVetExam) {
      calendarEvents.push({
        id: `cal-vet-${p.id}`,
        date: checkIso,
        type: 'VET_EXAM',
        goatId: p.goatId,
        tagNumber: p.goatTagNumber,
        goatName: p.goatName,
        title: `Vet Exam (${p.confirmationMethod})`,
        detail: `${p.goatTagNumber}: ${p.status}${p.examinerName ? ` — ${p.examinerName}` : ''}`,
      });
    }

    if (
      (p.status === 'MISCARRIED' || p.complicationsObserved) &&
      startOfUtcDay(p.checkDate).getTime() >= recentCutoffMs
    ) {
      pregnancyComplications.push({
        id: p.id,
        sourceType:
          p.status === 'MISCARRIED'
            ? 'PREGNANCY_LOSS'
            : 'PREGNANCY_COMPLICATION',
        goatId: p.goatId,
        tagNumber: p.goatTagNumber,
        goatName: p.goatName,
        eventDate: checkIso,
        summary:
          p.complicationNotes?.trim() ||
          p.notes ||
          (p.status === 'MISCARRIED'
            ? 'Pregnancy loss / miscarriage recorded'
            : 'Veterinary pregnancy complication observed'),
        isVetExam: p.isVetExam,
      });
    }
  }

  for (const b of params.births) {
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
        isVetExam: false,
      });
    }
  }
  pregnancyComplications.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  // Build formatted examination rows & unified chronological reproductive history
  const examinations: PregnancyExaminationDto[] = sortedPregnancies.map((p) => {
    const defaultEst = p.matingDate
      ? toIsoDate(calculateExpectedDueDateFromMating(p.matingDate, gestationDays))
      : null;
    const currentEst = p.expectedKiddingDate
      ? toIsoDate(p.expectedKiddingDate)
      : null;

    return {
      id: p.id,
      goatId: p.goatId,
      tagNumber: p.goatTagNumber,
      goatName: p.goatName,
      goatBreed: p.goatBreed,
      primaryPhotoUrl: p.goatPhotoUrl,
      breedingRecordId: p.breedingRecordId,
      matingDate: p.matingDate ? toIsoDate(p.matingDate) : null,
      sireTagNumber: p.sireTagNumber,
      checkDate: toIsoDate(p.checkDate),
      confirmationMethod: p.confirmationMethod,
      status: p.status,
      estimatedFetusCount: p.estimatedFetusCount,
      expectedKiddingDate: currentEst,
      defaultEstimatedDeliveryDate: defaultEst,
      isVetAdjusted: Boolean(
        p.vetAdjustedAt ||
          p.dueDateAdjustedReason ||
          (currentEst && defaultEst && currentEst !== defaultEst)
      ),
      isVetExam: p.isVetExam,
      examinerName: p.examinerName,
      complicationsObserved: p.complicationsObserved,
      complicationNotes: p.complicationNotes,
      dueDateAdjustedReason: p.dueDateAdjustedReason,
      vetAdjustedAt: p.vetAdjustedAt ? p.vetAdjustedAt.toISOString() : null,
      checkedByName: p.checkedByName,
      notes: p.notes,
    };
  });

  const reproductiveHistory: ReproductiveHistoryEventDto[] = [];

  for (const b of params.breedings) {
    reproductiveHistory.push({
      id: `hist-br-${b.id}`,
      eventType: 'MATING',
      eventDate: toIsoDate(b.breedingDate),
      goatId: b.doeId,
      tagNumber: b.doeTagNumber,
      goatName: b.doeName,
      summary: `Mated with ${b.sireTagNumber ?? b.sireExternalInfo ?? 'External Sire'} (${b.breedingMethod})`,
      detail: b.notes,
      statusBadge: b.outcome,
      isVetExam: false,
      complicationsObserved: false,
    });
  }

  for (const p of sortedPregnancies) {
    const eventType =
      p.status === 'CONFIRMED'
        ? 'PREGNANCY_CONFIRMATION'
        : p.status === 'MISCARRIED'
          ? 'PREGNANCY_LOSS'
          : 'PREGNANCY_EXAM';
    reproductiveHistory.push({
      id: `hist-preg-${p.id}`,
      eventType,
      eventDate: toIsoDate(p.checkDate),
      goatId: p.goatId,
      tagNumber: p.goatTagNumber,
      goatName: p.goatName,
      summary: `${p.isVetExam ? 'Veterinary ' : ''}${p.confirmationMethod} check → ${p.status}${p.estimatedFetusCount !== null ? ` (${p.estimatedFetusCount} fetus est.)` : ''}`,
      detail:
        p.complicationNotes || p.dueDateAdjustedReason || p.notes || null,
      statusBadge: p.status,
      isVetExam: p.isVetExam,
      complicationsObserved: p.complicationsObserved,
    });
  }

  for (const birth of params.births) {
    reproductiveHistory.push({
      id: `hist-birth-${birth.id}`,
      eventType: 'BIRTH',
      eventDate: toIsoDate(birth.kiddingDate),
      goatId: birth.motherId,
      tagNumber: birth.motherTagNumber,
      goatName: birth.motherName,
      summary: `Delivered ${birth.totalKidsBorn} kid(s) — ${birth.liveKidsCount} live, ${birth.stillbornCount} stillborn (${birth.birthType}, ${birth.deliveryType})`,
      detail: birth.complications,
      statusBadge: birth.deliveryType,
      isVetExam: birth.deliveryType === 'CAESAREAN',
      complicationsObserved:
        birth.stillbornCount > 0 || Boolean(birth.complications),
    });
  }

  reproductiveHistory.sort((a, b) => b.eventDate.localeCompare(a.eventDate));

  return {
    asOfDate: toIsoDate(asOfDay),
    gestationDays,
    reminderLeadDays: leadDays,
    pregnantGoats,
    alerts: {
      pregnancyExamsDue,
      upcomingDeliveries,
      overdueDeliveries,
      pregnancyComplications,
    },
    calendarEvents,
    examinations,
    reproductiveHistory,
  };
}
