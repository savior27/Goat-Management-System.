export type ReportKeyValue =
  | 'all'
  | 'totalHerdPopulation'
  | 'populationBySex'
  | 'populationByAge'
  | 'birthHistory'
  | 'deathHistory'
  | 'pregnancyHistory'
  | 'pregnancyLosses'
  | 'motherReproductivePerformance'
  | 'kidSurvivalRate'
  | 'vaccinationHistory'
  | 'diseaseHistory'
  | 'weightDevelopment'
  | 'feedingExpenses'
  | 'monthlyExpenses'
  | 'annualFinancialPerformance';

export interface ReportsOverviewResponse {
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
