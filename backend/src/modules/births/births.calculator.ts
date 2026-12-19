const MS_PER_DAY = 86_400_000;
export const WEAK_KID_WEIGHT_THRESHOLD_KG = 1.5;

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

export interface BirthKidSourceRow {
  id: string;
  kidTagNumber: string;
  kidGoatId: string | null;
  temporaryName: string | null;
  photoUrl: string | null;
  sex: string;
  birthWeightKg: number | null;
  birthStatus: 'ALIVE' | 'STILLBORN' | 'DIED_NEONATAL';
  healthCondition: string;
  requiresMonitoring: boolean;
  monitoringNotes: string | null;
  nursingStatus: string;
  fosterMotherId: string | null;
  fosterMotherTagNumber: string | null;
  fosterMotherName: string | null;
  colostrumGiven: boolean;
  notes: string | null;
}

export interface BirthRecordSourceRow {
  id: string;
  motherId: string;
  motherTagNumber: string;
  motherName: string | null;
  motherBreed: string;
  motherPhotoUrl: string | null;
  motherStatus: string;
  fatherId: string | null;
  fatherTagNumber: string | null;
  fatherName: string | null;
  kiddingDate: Date;
  kiddingTime: string | null;
  birthType: string;
  deliveryType: string;
  assistanceProvided: string | null;
  vetInvolved: boolean;
  vetName: string | null;
  motherCondition: string;
  motherPostDeliveryCheckDone: boolean;
  motherInsufficientMilk: boolean;
  postDeliveryNotes: string | null;
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
  notes: string | null;
  attendedByName: string | null;
  kids: BirthKidSourceRow[];
}

export interface BirthKidDto {
  id: string;
  birthRecordId: string;
  kidTagNumber: string;
  kidGoatId: string | null;
  name: string | null;
  photoUrl: string | null;
  sex: string;
  birthWeightKg: number | null;
  birthStatus: string;
  healthCondition: string;
  requiresMonitoring: boolean;
  monitoringNotes: string | null;
  nursingStatus: string;
  biologicalMotherId: string;
  biologicalMotherTagNumber: string;
  biologicalMotherName: string | null;
  fatherId: string | null;
  fatherTagNumber: string | null;
  fosterMotherId: string | null;
  fosterMotherTagNumber: string | null;
  fosterMotherName: string | null;
  colostrumGiven: boolean;
  kiddingDate: string;
  notes: string | null;
}

export interface BirthRecordDto {
  id: string;
  motherId: string;
  motherTagNumber: string;
  motherName: string | null;
  motherBreed: string;
  motherPhotoUrl: string | null;
  motherStatus: string;
  fatherId: string | null;
  fatherTagNumber: string | null;
  fatherName: string | null;
  kiddingDate: string;
  kiddingTime: string | null;
  birthType: string;
  deliveryType: string;
  assistanceProvided: string | null;
  vetInvolved: boolean;
  vetName: string | null;
  motherCondition: string;
  motherPostDeliveryCheckDone: boolean;
  motherInsufficientMilk: boolean;
  postDeliveryNotes: string | null;
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
  notes: string | null;
  attendedByName: string | null;
  kids: BirthKidDto[];
}

export interface MotherReproductiveSummaryDto {
  motherId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  totalBirths: number;
  successfulBirths: number;
  totalOffspring: number;
  liveOffspring: number;
  stillbornCount: number;
  latestBirthDate: string;
}

export interface MotherCheckAlertDto {
  birthRecordId: string;
  motherId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  kiddingDate: string;
  daysSinceBirth: number;
  motherCondition: string;
  deliveryType: string;
  vetInvolved: boolean;
  reason: string;
}

export interface KidMonitoringAlertDto {
  kidRecordId: string;
  kidGoatId: string | null;
  kidTagNumber: string;
  name: string | null;
  photoUrl: string | null;
  motherId: string;
  motherTagNumber: string;
  kiddingDate: string;
  healthCondition: string;
  nursingStatus: string;
  birthWeightKg: number | null;
  reason: string;
}

export interface InsufficientMilkAlertDto {
  birthRecordId: string;
  motherId: string;
  tagNumber: string;
  name: string | null;
  photoUrl: string | null;
  kiddingDate: string;
  liveKidsCount: number;
  kidsWithoutFosterCount: number;
  postDeliveryNotes: string | null;
}

export interface BirthOverviewDto {
  asOfDate: string;
  stats: {
    totalBirthEvents: number;
    successfulBirths: number;
    totalKidsBorn: number;
    liveKidsBorn: number;
    stillbirths: number;
    neonatalDeaths: number;
    singleBirths: number;
    twinBirths: number;
    tripletBirths: number;
    multipleBirths: number;
    vetAssistedCount: number;
  };
  births: BirthRecordDto[];
  motherSummaries: MotherReproductiveSummaryDto[];
  alerts: {
    mothersRequiringPostDeliveryCheck: MotherCheckAlertDto[];
    kidsRequiringMonitoring: KidMonitoringAlertDto[];
    mothersWithInsufficientMilk: InsufficientMilkAlertDto[];
    weakNewbornKids: KidMonitoringAlertDto[];
  };
}

const OFF_FARM_STATUSES = new Set(['SOLD', 'DECEASED', 'CULLED', 'MISSING']);
const CONCERNING_KID_HEALTH = new Set([
  'WEAK',
  'HYPOTHERMIC',
  'INJURED',
  'NEEDS_VET_CARE',
  'CRITICAL',
]);

export function computeBirthOverview(params: {
  asOf?: Date;
  births: BirthRecordSourceRow[];
  weakWeightThresholdKg?: number;
}): BirthOverviewDto {
  const asOfDay = startOfUtcDay(params.asOf ?? new Date());
  const weakWeightKg =
    params.weakWeightThresholdKg ?? WEAK_KID_WEIGHT_THRESHOLD_KG;

  const sortedBirths = [...params.births].sort(
    (a, b) => b.kiddingDate.getTime() - a.kiddingDate.getTime()
  );

  let successfulBirths = 0;
  let totalKidsBorn = 0;
  let liveKidsBorn = 0;
  let stillbirths = 0;
  let neonatalDeaths = 0;
  let singleBirths = 0;
  let twinBirths = 0;
  let tripletBirths = 0;
  let multipleBirths = 0;
  let vetAssistedCount = 0;

  const motherAgg = new Map<string, MotherReproductiveSummaryDto>();
  const mothersRequiringPostDeliveryCheck: MotherCheckAlertDto[] = [];
  const kidsRequiringMonitoring: KidMonitoringAlertDto[] = [];
  const mothersWithInsufficientMilk: InsufficientMilkAlertDto[] = [];
  const weakNewbornKids: KidMonitoringAlertDto[] = [];

  const birthDtos: BirthRecordDto[] = sortedBirths.map((b) => {
    const kiddingIso = toIsoDate(b.kiddingDate);
    const daysSinceBirth = Math.max(0, diffDaysUtc(asOfDay, b.kiddingDate));

    if (b.liveKidsCount > 0) successfulBirths += 1;
    totalKidsBorn += b.totalKidsBorn;
    liveKidsBorn += b.liveKidsCount;
    stillbirths += b.stillbornCount;
    neonatalDeaths += b.kids.filter(
      (k) => k.birthStatus === 'DIED_NEONATAL'
    ).length;

    if (b.birthType === 'SINGLE') singleBirths += 1;
    else if (b.birthType === 'TWINS') twinBirths += 1;
    else if (b.birthType === 'TRIPLETS') {
      tripletBirths += 1;
      multipleBirths += 1;
    } else if (
      b.birthType === 'QUADRUPLETS' ||
      b.birthType === 'OTHER' ||
      b.totalKidsBorn >= 3
    ) {
      multipleBirths += 1;
    }

    if (b.vetInvolved || b.deliveryType !== 'NORMAL') {
      vetAssistedCount += 1;
    }

    // Update mother's cumulative reproductive totals
    const prevMother = motherAgg.get(b.motherId);
    if (prevMother) {
      prevMother.totalBirths += 1;
      if (b.liveKidsCount > 0) prevMother.successfulBirths += 1;
      prevMother.totalOffspring += b.totalKidsBorn;
      prevMother.liveOffspring += b.liveKidsCount;
      prevMother.stillbornCount += b.stillbornCount;
      if (kiddingIso > prevMother.latestBirthDate) {
        prevMother.latestBirthDate = kiddingIso;
      }
    } else {
      motherAgg.set(b.motherId, {
        motherId: b.motherId,
        tagNumber: b.motherTagNumber,
        name: b.motherName,
        photoUrl: b.motherPhotoUrl,
        totalBirths: 1,
        successfulBirths: b.liveKidsCount > 0 ? 1 : 0,
        totalOffspring: b.totalKidsBorn,
        liveOffspring: b.liveKidsCount,
        stillbornCount: b.stillbornCount,
        latestBirthDate: kiddingIso,
      });
    }

    const motherOnFarm = !OFF_FARM_STATUSES.has(b.motherStatus);

    // Alert 1: Mothers requiring post-delivery checks
    if (
      motherOnFarm &&
      !b.motherPostDeliveryCheckDone &&
      daysSinceBirth <= 30 &&
      (b.motherCondition !== 'GOOD' ||
        b.deliveryType !== 'NORMAL' ||
        b.vetInvolved ||
        b.stillbornCount > 0 ||
        Boolean(b.complications?.trim()) ||
        daysSinceBirth <= 7)
    ) {
      const reasons: string[] = [];
      if (b.motherCondition !== 'GOOD') {
        reasons.push(`Condition: ${b.motherCondition}`);
      }
      if (b.deliveryType !== 'NORMAL') {
        reasons.push(`${b.deliveryType} delivery`);
      }
      if (b.stillbornCount > 0) {
        reasons.push(`${b.stillbornCount} stillborn`);
      }
      if (b.complications) {
        reasons.push(b.complications);
      }
      if (reasons.length === 0) {
        reasons.push('Routine 7-day post-delivery check pending');
      }

      mothersRequiringPostDeliveryCheck.push({
        birthRecordId: b.id,
        motherId: b.motherId,
        tagNumber: b.motherTagNumber,
        name: b.motherName,
        photoUrl: b.motherPhotoUrl,
        kiddingDate: kiddingIso,
        daysSinceBirth,
        motherCondition: b.motherCondition,
        deliveryType: b.deliveryType,
        vetInvolved: b.vetInvolved,
        reason: reasons.join(' • '),
      });
    }

    // Alert 3: Mothers with insufficient milk
    if (motherOnFarm && b.motherInsufficientMilk && daysSinceBirth <= 90) {
      const kidsWithoutFoster = b.kids.filter(
        (k) =>
          k.birthStatus === 'ALIVE' &&
          !k.fosterMotherId &&
          k.nursingStatus !== 'BOTTLE_FED'
      ).length;

      mothersWithInsufficientMilk.push({
        birthRecordId: b.id,
        motherId: b.motherId,
        tagNumber: b.motherTagNumber,
        name: b.motherName,
        photoUrl: b.motherPhotoUrl,
        kiddingDate: kiddingIso,
        liveKidsCount: b.liveKidsCount,
        kidsWithoutFosterCount: kidsWithoutFoster,
        postDeliveryNotes: b.postDeliveryNotes,
      });
    }

    const kidDtos: BirthKidDto[] = b.kids.map((k) => {
      const isWeak =
        k.birthStatus === 'ALIVE' &&
        (k.healthCondition === 'WEAK' ||
          k.healthCondition === 'HYPOTHERMIC' ||
          k.healthCondition === 'CRITICAL' ||
          (k.birthWeightKg !== null && k.birthWeightKg < weakWeightKg));

      const needsMonitoring =
        k.birthStatus === 'ALIVE' &&
        (k.requiresMonitoring ||
          CONCERNING_KID_HEALTH.has(k.healthCondition) ||
          (!k.colostrumGiven && daysSinceBirth <= 7) ||
          k.nursingStatus === 'UNABLE_TO_NURSE' ||
          (k.nursingStatus === 'BOTTLE_FED' && daysSinceBirth <= 14));

      if (isWeak) {
        const weakReasons: string[] = [];
        if (k.healthCondition !== 'HEALTHY') {
          weakReasons.push(`Health: ${k.healthCondition}`);
        }
        if (k.birthWeightKg !== null && k.birthWeightKg < weakWeightKg) {
          weakReasons.push(`Low birth weight (${k.birthWeightKg} kg)`);
        }
        weakNewbornKids.push({
          kidRecordId: k.id,
          kidGoatId: k.kidGoatId,
          kidTagNumber: k.kidTagNumber,
          name: k.temporaryName,
          photoUrl: k.photoUrl,
          motherId: b.motherId,
          motherTagNumber: b.motherTagNumber,
          kiddingDate: kiddingIso,
          healthCondition: k.healthCondition,
          nursingStatus: k.nursingStatus,
          birthWeightKg: k.birthWeightKg,
          reason: weakReasons.join(' • '),
        });
      }

      if (needsMonitoring) {
        const monReasons: string[] = [];
        if (k.requiresMonitoring && k.monitoringNotes) {
          monReasons.push(k.monitoringNotes);
        }
        if (CONCERNING_KID_HEALTH.has(k.healthCondition)) {
          monReasons.push(`Health: ${k.healthCondition}`);
        }
        if (!k.colostrumGiven && daysSinceBirth <= 7) {
          monReasons.push('No colostrum recorded yet');
        }
        if (
          k.nursingStatus === 'UNABLE_TO_NURSE' ||
          k.nursingStatus === 'BOTTLE_FED'
        ) {
          monReasons.push(`Nursing: ${k.nursingStatus}`);
        }
        if (monReasons.length === 0) {
          monReasons.push('Flagged for additional newborn monitoring');
        }
        kidsRequiringMonitoring.push({
          kidRecordId: k.id,
          kidGoatId: k.kidGoatId,
          kidTagNumber: k.kidTagNumber,
          name: k.temporaryName,
          photoUrl: k.photoUrl,
          motherId: b.motherId,
          motherTagNumber: b.motherTagNumber,
          kiddingDate: kiddingIso,
          healthCondition: k.healthCondition,
          nursingStatus: k.nursingStatus,
          birthWeightKg: k.birthWeightKg,
          reason: monReasons.join(' • '),
        });
      }

      return {
        id: k.id,
        birthRecordId: b.id,
        kidTagNumber: k.kidTagNumber,
        kidGoatId: k.kidGoatId,
        name: k.temporaryName,
        photoUrl: k.photoUrl,
        sex: k.sex,
        birthWeightKg: k.birthWeightKg,
        birthStatus: k.birthStatus,
        healthCondition: k.healthCondition,
        requiresMonitoring: k.requiresMonitoring,
        monitoringNotes: k.monitoringNotes,
        nursingStatus: k.nursingStatus,
        biologicalMotherId: b.motherId,
        biologicalMotherTagNumber: b.motherTagNumber,
        biologicalMotherName: b.motherName,
        fatherId: b.fatherId,
        fatherTagNumber: b.fatherTagNumber,
        fosterMotherId: k.fosterMotherId,
        fosterMotherTagNumber: k.fosterMotherTagNumber,
        fosterMotherName: k.fosterMotherName,
        colostrumGiven: k.colostrumGiven,
        kiddingDate: kiddingIso,
        notes: k.notes,
      };
    });

    return {
      id: b.id,
      motherId: b.motherId,
      motherTagNumber: b.motherTagNumber,
      motherName: b.motherName,
      motherBreed: b.motherBreed,
      motherPhotoUrl: b.motherPhotoUrl,
      motherStatus: b.motherStatus,
      fatherId: b.fatherId,
      fatherTagNumber: b.fatherTagNumber,
      fatherName: b.fatherName,
      kiddingDate: kiddingIso,
      kiddingTime: b.kiddingTime,
      birthType: b.birthType,
      deliveryType: b.deliveryType,
      assistanceProvided: b.assistanceProvided,
      vetInvolved: b.vetInvolved,
      vetName: b.vetName,
      motherCondition: b.motherCondition,
      motherPostDeliveryCheckDone: b.motherPostDeliveryCheckDone,
      motherInsufficientMilk: b.motherInsufficientMilk,
      postDeliveryNotes: b.postDeliveryNotes,
      totalKidsBorn: b.totalKidsBorn,
      liveKidsCount: b.liveKidsCount,
      stillbornCount: b.stillbornCount,
      complications: b.complications,
      notes: b.notes,
      attendedByName: b.attendedByName,
      kids: kidDtos,
    };
  });

  const motherSummaries = Array.from(motherAgg.values()).sort((a, b) =>
    b.latestBirthDate.localeCompare(a.latestBirthDate)
  );

  return {
    asOfDate: toIsoDate(asOfDay),
    stats: {
      totalBirthEvents: sortedBirths.length,
      successfulBirths,
      totalKidsBorn,
      liveKidsBorn,
      stillbirths,
      neonatalDeaths,
      singleBirths,
      twinBirths,
      tripletBirths,
      multipleBirths,
      vetAssistedCount,
    },
    births: birthDtos,
    motherSummaries,
    alerts: {
      mothersRequiringPostDeliveryCheck,
      kidsRequiringMonitoring,
      mothersWithInsufficientMilk,
      weakNewbornKids,
    },
  };
}
