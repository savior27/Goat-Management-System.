export interface GoatSummaryDto {
  id: string;
  tagNumber: string;
  name: string | null;
  primaryPhotoUrl: string | null;
  sex: string;
  breed: string;
  dateOfBirth: string | null;
  isBirthDateEstimated: boolean;
  ageDisplay: string;
  ageMonths: number | null;
  acquisitionDate: string | null;
  acquisitionSource: string;
  acquisitionSourceDetail: string | null;
  acquisitionPriceEtb: number | null;
  initialWeightKg: number | null;
  currentWeightKg: number | null;
  status: string;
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

export interface GoatParentRefDto {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: string;
  breed: string;
  status: string;
  primaryPhotoUrl: string | null;
}

export interface GoatProfileDto {
  goat: GoatSummaryDto & {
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
    mother: GoatParentRefDto | null;
    father: GoatParentRefDto | null;
    fosterMother: GoatParentRefDto | null;
    grandparents: {
      maternalGrandmother: GoatParentRefDto | null;
      maternalGrandfather: GoatParentRefDto | null;
      paternalGrandmother: GoatParentRefDto | null;
      paternalGrandfather: GoatParentRefDto | null;
    };
    offspring: Array<
      GoatParentRefDto & {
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
      GoatParentRefDto & {
        dateOfBirth: string | null;
        biologicalMotherTagNumber: string | null;
      }
    >;
    siblings: Array<
      GoatParentRefDto & {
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
    mate: GoatParentRefDto | null;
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
      otherParent: GoatParentRefDto | null;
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
      mother: GoatParentRefDto | null;
      father: GoatParentRefDto | null;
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
      classification: string;
      amountEtb: number;
      paymentMethod: string;
      referenceNumber: string | null;
      counterparty: string | null;
      description: string;
      recordedByName: string | null;
      receiptUrl: string | null;
      receiptFileName: string | null;
      notes: string | null;
    }>;
  } | null;
  permissions: {
    canEdit: boolean;
    canViewFinance: boolean;
  };
}
