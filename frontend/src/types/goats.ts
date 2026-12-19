export type GoatSexValue = 'FEMALE' | 'MALE' | 'CASTRATED' | 'UNKNOWN';

export type GoatStatusValue =
  | 'ACTIVE'
  | 'PREGNANT'
  | 'LACTATING'
  | 'SICK'
  | 'QUARANTINE'
  | 'SOLD'
  | 'DECEASED'
  | 'MISSING'
  | 'CULLED';

export type AcquisitionSourceValue =
  | 'BORN_ON_FARM'
  | 'PURCHASED'
  | 'GIFT'
  | 'EXCHANGE'
  | 'GOVERNMENT_PROGRAM'
  | 'UNKNOWN';

export interface GoatSummary {
  id: string;
  tagNumber: string;
  name: string | null;
  primaryPhotoUrl: string | null;
  sex: GoatSexValue;
  breed: string;
  dateOfBirth: string | null;
  isBirthDateEstimated: boolean;
  ageDisplay: string;
  ageMonths: number | null;
  acquisitionDate: string | null;
  acquisitionSource: AcquisitionSourceValue;
  acquisitionSourceDetail: string | null;
  acquisitionPriceEtb: number | null;
  initialWeightKg: number | null;
  currentWeightKg: number | null;
  status: GoatStatusValue;
  penName: string | null;
  motherId: string | null;
  motherTagNumber: string | null;
  motherName: string | null;
  fatherId: string | null;
  fatherTagNumber: string | null;
  fatherName: string | null;
  fosterMotherId: string | null;
  fosterMotherTagNumber: string | null;
  fosterMotherName: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GoatListResponse {
  items: GoatSummary[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  facets: {
    breeds: string[];
    pens: string[];
  };
}

export interface GoatParentRef {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: GoatSexValue;
  breed: string;
  status: GoatStatusValue;
  primaryPhotoUrl: string | null;
}

export interface ParentOptionsResponse {
  does: GoatParentRef[];
  bucks: GoatParentRef[];
}

export interface GoatProfileResponse {
  goat: GoatSummary & {
    soldAt: string | null;
    deceasedAt: string | null;
  };
  photos: Array<{
    id: string;
    photoUrl: string;
    caption: string | null;
    isPrimary: boolean;
    takenAt: string | null;
    createdAt: string;
    uploadedByName: string | null;
  }>;
  family: {
    mother: GoatParentRef | null;
    father: GoatParentRef | null;
    fosterMother: GoatParentRef | null;
    grandparents: {
      maternalGrandmother: GoatParentRef | null;
      maternalGrandfather: GoatParentRef | null;
      paternalGrandmother: GoatParentRef | null;
      paternalGrandfather: GoatParentRef | null;
    };
    offspring: Array<
      GoatParentRef & {
        dateOfBirth: string | null;
        relationRole: 'MATERNAL' | 'PATERNAL';
        birthStatus?: string | null;
      }
    >;
    birthKids: Array<{
      id: string;
      kidTagNumber: string;
      kidGoatId: string | null;
      name: string | null;
      sex: string;
      birthDate: string;
      birthWeightKg: number | null;
      birthStatus: string;
      currentStatus: string | null;
      primaryPhotoUrl: string | null;
    }>;
    fosteredKids: Array<
      GoatParentRef & {
        dateOfBirth: string | null;
        biologicalMotherTagNumber: string | null;
      }
    >;
    siblings: Array<
      GoatParentRef & {
        dateOfBirth: string | null;
        sharedParent: 'BOTH' | 'MOTHER' | 'FATHER';
      }
    >;
    originBirth: {
      birthRecordId: string;
      kiddingDate: string;
      birthWeightKg: number | null;
      birthStatus: string;
      colostrumGiven: boolean;
      weaningDate: string | null;
      weaningWeightKg: number | null;
    } | null;
  };
  breedingHistory: Array<{
    id: string;
    roleInMating: 'DOE' | 'SIRE';
    mate: GoatParentRef | null;
    sireExternalInfo: string | null;
    breedingMethod: string;
    breedingDate: string;
    expectedCheckDate: string | null;
    expectedDueDate: string | null;
    outcome: string;
    recordedByName: string | null;
    notes: string | null;
  }>;
  pregnancyHistory: Array<{
    id: string;
    checkDate: string;
    confirmationMethod: string;
    status: string;
    estimatedFetusCount: number | null;
    expectedKiddingDate: string | null;
    breedingDate: string | null;
    checkedByName: string | null;
    notes: string | null;
  }>;
  birthHistory: {
    asParent: Array<{
      id: string;
      roleAsParent: 'MOTHER' | 'FATHER';
      otherParent: GoatParentRef | null;
      kiddingDate: string;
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
        temporaryName: string | null;
        sex: string;
        birthWeightKg: number | null;
        birthStatus: string;
        colostrumGiven: boolean;
      }>;
    }>;
    ownBirth: {
      birthRecordId: string;
      kiddingDate: string;
      birthType: string;
      deliveryType: string;
      mother: GoatParentRef | null;
      father: GoatParentRef | null;
      birthWeightKg: number | null;
      birthStatus: string;
      colostrumGiven: boolean;
      weaningDate: string | null;
      weaningWeightKg: number | null;
    } | null;
  };
  healthHistory: {
    clinicalCases: Array<{
      id: string;
      recordedAt: string;
      symptomSummary: string;
      diagnosis: string | null;
      severity: string;
      temperatureC: number | null;
      quarantineRequired: boolean;
      status: string;
      resolvedAt: string | null;
      recordedByName: string | null;
      notes: string | null;
    }>;
    treatments: Array<{
      id: string;
      healthRecordId: string | null;
      medicationName: string;
      activeIngredient: string | null;
      dosage: string;
      route: string;
      frequency: string | null;
      startDate: string;
      endDate: string | null;
      withdrawalDays: number | null;
      withdrawalUntil: string | null;
      costEtb: number | null;
      administeredByName: string | null;
      notes: string | null;
    }>;
    dewormings: Array<{
      id: string;
      productName: string;
      activeIngredient: string | null;
      parasiteTarget: string | null;
      dosage: string;
      famachaScore: number | null;
      bodyConditionScore: number | null;
      administeredDate: string;
      nextDueDate: string | null;
      costEtb: number | null;
      administeredByName: string | null;
      notes: string | null;
    }>;
  };
  vaccinationHistory: Array<{
    id: string;
    vaccineName: string;
    diseaseTarget: string;
    batchNumber: string | null;
    manufacturer: string | null;
    dosage: string | null;
    administeredDate: string;
    nextDueDate: string | null;
    campaignName: string | null;
    costEtb: number | null;
    administeredByName: string | null;
    notes: string | null;
  }>;
  weightHistory: Array<{
    id: string;
    measuredAt: string;
    weightKg: number;
    bodyConditionScore: number | null;
    measurementMethod: string;
    changeKg: number | null;
    adgGramsPerDay: number | null;
    recordedByName: string | null;
    notes: string | null;
  }>;
  financialHistory: {
    currency: string;
    acquisitionPriceEtb: number | null;
    totalIncomeEtb: number;
    totalExpenseEtb: number;
    netEtb: number;
    transactions: Array<{
      id: string;
      transactionDate: string;
      type: string;
      category: string;
      classification?: string;
      amountEtb: number;
      paymentMethod: string;
      referenceNumber: string | null;
      counterparty: string | null;
      description: string;
      recordedByName: string | null;
      receiptUrl?: string | null;
      receiptFileName?: string | null;
      notes: string | null;
    }>;
  } | null;
  permissions: {
    canEdit: boolean;
    canViewFinance: boolean;
  };
}

export interface NewbornKidItemPayload {
  name?: string | null;
  sex: 'FEMALE' | 'MALE' | 'UNKNOWN';
  breed?: string | null;
  birthWeightKg?: number | null;
  birthStatus: 'ALIVE' | 'STILLBORN' | 'DIED_NEONATAL';
  colostrumGiven: boolean;
  photoDataUrl?: string | null;
  notes?: string | null;
}

export interface NewbornKidPayload {
  motherId: string;
  fatherId?: string | null;
  fosterMotherId?: string | null;
  birthDate: string;
  birthType?: 'SINGLE' | 'TWINS' | 'TRIPLETS' | 'QUADRUPLETS' | 'OTHER';
  deliveryType?: 'NORMAL' | 'ASSISTED' | 'CAESAREAN';
  penName?: string | null;
  notes?: string | null;
  kids: NewbornKidItemPayload[];
}

export interface NewbornKidResponse {
  birthRecordId: string;
  motherId: string;
  kids: Array<{
    kidRecordId: string;
    kidTagNumber: string;
    birthStatus: string;
    goat: GoatSummary | null;
  }>;
}

export type InbreedingRiskLevel = 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type KinshipRelationCode =
  | 'SELF_MATING'
  | 'FATHER_DAUGHTER'
  | 'MOTHER_SON'
  | 'FULL_SIBLINGS'
  | 'HALF_SIBLINGS'
  | 'GRANDPARENT_GRANDCHILD'
  | 'AVUNCULAR'
  | 'FIRST_COUSINS'
  | 'SHARED_ANCESTOR';

export interface KinshipWarningItem {
  code: KinshipRelationCode;
  severity: Exclude<InbreedingRiskLevel, 'NONE'>;
  title: string;
  message: string;
  sharedAncestorIds: string[];
  sharedAncestorTags: string[];
}

export interface BreedingSafetyResult {
  safe: boolean;
  riskLevel: InbreedingRiskLevel;
  inbreedingCoefficientPct: number;
  relationshipCoefficientPct: number;
  warnings: KinshipWarningItem[];
  sharedAncestors: Array<{
    id: string;
    tagNumber: string;
    name: string | null;
    doeDistance: number;
    sireDistance: number;
  }>;
}

export interface BreedingRecordItem {
  id: string;
  doe: {
    id: string;
    tagNumber: string;
    name: string | null;
    breed: string;
    primaryPhotoUrl?: string | null;
  };
  sire: {
    id: string;
    tagNumber: string;
    name: string | null;
    breed: string;
  } | null;
  sireExternalInfo: string | null;
  breedingMethod: string;
  breedingDate: string;
  heatObservedAt?: string | null;
  expectedCheckDate: string | null;
  expectedDueDate: string | null;
  outcome: string;
  latestPregnancy?: {
    id: string;
    status: string;
    checkDate: string;
    expectedKiddingDate: string | null;
  } | null;
  inbreedingRiskLevel: InbreedingRiskLevel | string | null;
  inbreedingWarningSummary: string | null;
  riskAcknowledged: boolean;
  riskOverrideReason: string | null;
  recordedByName: string | null;
  notes: string | null;
  createdAt: string;
}

export type PregnancyCheckMethodValue =
  | 'ULTRASOUND'
  | 'PALPATION'
  | 'BLOOD_TEST'
  | 'OBSERVATION'
  | 'UNKNOWN';

export type PregnancyStatusValue =
  | 'SUSPECTED'
  | 'CONFIRMED'
  | 'NOT_PREGNANT'
  | 'MISCARRIED'
  | 'COMPLETED';

export interface PregnantGoatCard {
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

export interface PregnancyExamAlert {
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

export interface DeliveryAlert {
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

export interface PregnancyComplicationAlert {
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

export interface PregnancyCalendarEvent {
  id: string;
  date: string;
  type: PregnancyCalendarEventType;
  goatId: string;
  tagNumber: string;
  goatName: string | null;
  title: string;
  detail: string;
}

export interface PregnancyExaminationItem {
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

export interface ReproductiveHistoryEvent {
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

export interface PregnancyMonitoringOverview {
  asOfDate: string;
  gestationDays: number;
  reminderLeadDays: number;
  pregnantGoats: PregnantGoatCard[];
  alerts: {
    pregnancyExamsDue: PregnancyExamAlert[];
    upcomingDeliveries: DeliveryAlert[];
    overdueDeliveries: DeliveryAlert[];
    pregnancyComplications: PregnancyComplicationAlert[];
  };
  calendarEvents: PregnancyCalendarEvent[];
  examinations: PregnancyExaminationItem[];
  reproductiveHistory: ReproductiveHistoryEvent[];
}

export type MotherConditionValue =
  | 'GOOD'
  | 'TIRED_RECOVERING'
  | 'NEEDS_MONITORING'
  | 'CRITICAL'
  | 'DECEASED';

export type KidHealthConditionValue =
  | 'HEALTHY'
  | 'WEAK'
  | 'HYPOTHERMIC'
  | 'INJURED'
  | 'NEEDS_VET_CARE'
  | 'CRITICAL';

export type KidNursingStatusValue =
  | 'NURSING_MOTHER'
  | 'FOSTER_MOTHER'
  | 'BOTTLE_FED'
  | 'MIXED_FEEDING'
  | 'UNABLE_TO_NURSE'
  | 'NOT_APPLICABLE';

export interface BirthKidItem {
  id: string;
  birthRecordId: string;
  kidTagNumber: string;
  kidGoatId: string | null;
  name: string | null;
  photoUrl: string | null;
  sex: string;
  birthWeightKg: number | null;
  birthStatus: string;
  healthCondition: KidHealthConditionValue | string;
  requiresMonitoring: boolean;
  monitoringNotes: string | null;
  nursingStatus: KidNursingStatusValue | string;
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

export interface BirthRecordItem {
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
  motherCondition: MotherConditionValue | string;
  motherPostDeliveryCheckDone: boolean;
  motherInsufficientMilk: boolean;
  postDeliveryNotes: string | null;
  totalKidsBorn: number;
  liveKidsCount: number;
  stillbornCount: number;
  complications: string | null;
  notes: string | null;
  attendedByName: string | null;
  kids: BirthKidItem[];
}

export interface MotherReproductiveSummary {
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

export interface MotherCheckAlert {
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

export interface KidMonitoringAlert {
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

export interface InsufficientMilkAlert {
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

export interface BirthOverviewResponse {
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
  births: BirthRecordItem[];
  motherSummaries: MotherReproductiveSummary[];
  alerts: {
    mothersRequiringPostDeliveryCheck: MotherCheckAlert[];
    kidsRequiringMonitoring: KidMonitoringAlert[];
    mothersWithInsufficientMilk: InsufficientMilkAlert[];
    weakNewbornKids: KidMonitoringAlert[];
  };
}

export type VetProtocolCategory = 'TREATMENT' | 'VACCINATION' | 'DEWORMING';

export interface VetProtocolItem {
  id: string;
  name: string;
  category: VetProtocolCategory | string;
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

export interface HealthExamItem {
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

export interface VetTreatmentItem {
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

export interface VetVaccinationItem {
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

export interface VetDewormingItem {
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

export interface VeterinaryOverviewResponse {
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
  protocols: VetProtocolItem[];
  examinations: HealthExamItem[];
  treatments: VetTreatmentItem[];
  vaccinations: VetVaccinationItem[];
  dewormings: VetDewormingItem[];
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
    commonDiseases: Array<{
      diseaseName: string;
      caseCount: number;
      recoveredCount: number;
      activeOrUnderTreatmentCount: number;
      fatalCount: number;
      latestDate: string;
    }>;
    treatmentsSummary: Array<{
      medicationName: string;
      coursesCount: number;
      recoveredOutcomeCount: number;
      ongoingOutcomeCount: number;
      adverseOrNoResponseCount: number;
      activeWithdrawalCount: number;
      totalCostEtb: number;
    }>;
    mortalitySummary: {
      totalDeaths: number;
      necropsyCount: number;
      byCause: Array<{
        causeCategory: string;
        count: number;
        necropsyCount: number;
      }>;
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

export type FeedTypeValue =
  | 'GREEN_GRASS'
  | 'TREE_LEAVES'
  | 'HAY'
  | 'CONCENTRATES'
  | 'MINERAL_SUPPLEMENTS'
  | 'CLEAN_WATER'
  | 'OTHER';

export type FeedUnitValue =
  | 'KG'
  | 'G'
  | 'LITERS'
  | 'BALES'
  | 'BUNDLES'
  | 'BUCKETS'
  | 'SCOOPS';

export interface FeedingRecordItem {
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
}

export interface FeedingOverviewResponse {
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
  records: FeedingRecordItem[];
}

export type WeightScheduleValue = 'INITIAL' | 'WEEKLY' | 'MONTHLY' | 'ROUTINE';

export interface WeightHistoryItem {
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

export interface UnexpectedWeightLossAlert {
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

export interface IndividualGrowthReportItem {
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

export interface KidDevelopmentReportItem {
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

export interface MotherRecoveryReportItem {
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

export interface WeightOverviewResponse {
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
  records: WeightHistoryItem[];
  unexpectedWeightLossAlerts: UnexpectedWeightLossAlert[];
  reports: {
    individualGrowth: IndividualGrowthReportItem[];
    kidDevelopment: KidDevelopmentReportItem[];
    motherRecovery: MotherRecoveryReportItem[];
    herdGrowth: {
      cohorts: Array<{
        cohort: string;
        goatCount: number;
        averageLatestWeightKg: number | null;
        averageGainKg: number | null;
        averageAdgGramsPerDay: number | null;
      }>;
    };
  };
}
