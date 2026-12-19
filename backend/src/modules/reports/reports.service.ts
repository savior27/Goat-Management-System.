import type { UserRole } from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { hasPermission } from '../../config/rbac.js';
import { AppError, forbidden } from '../../utils/appError.js';
import {
  computeReportsOverview,
  type ReportsDataset,
  type ReportsFilters,
  type ReportsOverviewDto,
} from './reports.calculator.js';
import {
  buildPdfReportBuffer,
  buildXlsxWorkbookBuffer,
} from './reports.exporter.js';
import type { ReportKey } from './reports.schema.js';

function ensureDbReady(): void {
  if (!isDatabaseConfigured()) {
    throw new AppError(
      'PostgreSQL credentials are not yet configured in backend/.env',
      503,
      'DATABASE_UNCONFIGURED'
    );
  }
}

export interface ReportsServiceDeps {
  getOverview: (
    role: UserRole,
    filters?: ReportsFilters,
    asOf?: Date
  ) => Promise<ReportsOverviewDto>;
  exportReport: (
    role: UserRole,
    options: {
      format: 'pdf' | 'excel' | 'xlsx';
      reportKey: ReportKey;
      filters?: ReportsFilters;
    },
    asOf?: Date
  ) => Promise<{
    buffer: Buffer;
    contentType: string;
    fileName: string;
  }>;
}

export async function fetchReportsDatasetFromDb(
  canViewFinance: boolean,
  asOf = new Date()
): Promise<ReportsDataset> {
  ensureDbReady();

  const [
    farmSettings,
    goats,
    births,
    deaths,
    pregnancies,
    vaccinations,
    healthRecords,
    weightRecords,
    feedingRecords,
    financialTransactions,
  ] = await Promise.all([
    prisma.farmSetting.findUnique({
      where: { id: 'primary' },
      select: { currency: true, farmName: true, location: true },
    }),
    prisma.goat.findMany({
      orderBy: [{ tagNumber: 'asc' }],
      select: {
        id: true,
        tagNumber: true,
        name: true,
        sex: true,
        breed: true,
        dateOfBirth: true,
        isBirthDateEstimated: true,
        acquisitionDate: true,
        acquisitionSource: true,
        initialWeightKg: true,
        status: true,
        penName: true,
        soldAt: true,
        deceasedAt: true,
        createdAt: true,
        originKidRecord: { select: { id: true } },
        maternalBirths: {
          orderBy: [{ kiddingDate: 'desc' }],
          select: { kiddingDate: true },
        },
      },
    }),
    prisma.birthRecord.findMany({
      orderBy: [{ kiddingDate: 'desc' }],
      include: {
        mother: { select: { tagNumber: true, name: true } },
        father: { select: { tagNumber: true, name: true } },
        attendedBy: { select: { fullName: true } },
        kids: {
          include: {
            kidGoat: { select: { status: true } },
          },
        },
      },
    }),
    prisma.deathRecord.findMany({
      orderBy: [{ deathDate: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true, sex: true, breed: true } },
        recordedBy: { select: { fullName: true } },
      },
    }),
    prisma.pregnancyRecord.findMany({
      orderBy: [{ checkDate: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true } },
        checkedBy: { select: { fullName: true } },
      },
    }),
    prisma.vaccinationRecord.findMany({
      orderBy: [{ administeredDate: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true } },
        administeredBy: { select: { fullName: true } },
      },
    }),
    prisma.healthRecord.findMany({
      orderBy: [{ recordedAt: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true } },
        recordedBy: { select: { fullName: true } },
      },
    }),
    prisma.weightRecord.findMany({
      orderBy: [{ measuredAt: 'asc' }, { createdAt: 'asc' }],
      include: {
        recordedBy: { select: { fullName: true } },
      },
    }),
    prisma.feedingRecord.findMany({
      orderBy: [{ feedingDate: 'desc' }],
      include: {
        goat: { select: { tagNumber: true, name: true } },
        recordedBy: { select: { fullName: true } },
      },
    }),
    canViewFinance
      ? prisma.financialTransaction.findMany({
          orderBy: [{ transactionDate: 'desc' }],
          include: {
            goat: { select: { tagNumber: true, name: true } },
            recordedBy: { select: { fullName: true } },
          },
        })
      : prisma.financialTransaction.findMany({
          where: { category: 'FEED', feedingRecordId: null },
          orderBy: [{ transactionDate: 'desc' }],
          include: {
            goat: { select: { tagNumber: true, name: true } },
            recordedBy: { select: { fullName: true } },
          },
        }),
  ]);

  return {
    asOf,
    currency: farmSettings?.currency ?? 'ETB',
    farmName: farmSettings?.farmName ?? 'Agaro Highland Goat Farm',
    farmLocation:
      farmSettings?.location ?? 'Agaro, Jimma Zone, Oromia, Ethiopia',
    goats: goats.map((g) => ({
      id: g.id,
      tagNumber: g.tagNumber,
      name: g.name,
      sex: g.sex,
      breed: g.breed,
      dateOfBirth: g.dateOfBirth,
      isBirthDateEstimated: g.isBirthDateEstimated,
      acquisitionDate: g.acquisitionDate,
      acquisitionSource: g.acquisitionSource,
      initialWeightKg:
        g.initialWeightKg !== null ? Number(g.initialWeightKg) : null,
      status: g.status,
      penName: g.penName,
      soldAt: g.soldAt,
      deceasedAt: g.deceasedAt,
      createdAt: g.createdAt,
      hasBirthRecord: Boolean(g.originKidRecord),
      latestKiddingDate: g.maternalBirths[0]?.kiddingDate ?? null,
      birthCount: g.maternalBirths.length,
    })),
    births: births.map((b) => ({
      id: b.id,
      motherId: b.motherId,
      motherTagNumber: b.mother.tagNumber,
      motherName: b.mother.name,
      fatherId: b.fatherId,
      fatherTagNumber: b.father?.tagNumber ?? null,
      fatherName: b.father?.name ?? null,
      kiddingDate: b.kiddingDate,
      birthTime: b.kiddingTime,
      birthType: b.birthType,
      deliveryType: b.deliveryType,
      totalKidsBorn: b.totalKidsBorn,
      liveKidsCount: b.liveKidsCount,
      stillbornCount: b.stillbornCount,
      complications: b.complications,
      attendedByName: b.attendedBy?.fullName ?? null,
      kids: b.kids.map((k) => ({
        id: k.id,
        kidTagNumber: k.kidTagNumber,
        kidGoatId: k.kidGoatId,
        kidGoatStatus: k.kidGoat?.status ?? null,
        temporaryName: k.temporaryName,
        sex: k.sex,
        birthWeightKg: k.birthWeightKg !== null ? Number(k.birthWeightKg) : null,
        birthStatus: k.birthStatus,
        colostrumGiven: k.colostrumGiven,
      })),
    })),
    deaths: deaths.map((d) => ({
      id: d.id,
      goatId: d.goatId,
      tagNumber: d.goat.tagNumber,
      goatName: d.goat.name,
      goatSex: d.goat.sex,
      goatBreed: d.goat.breed,
      deathDate: d.deathDate,
      causeCategory: d.causeCategory,
      causeDetail: d.causeDetail,
      necropsyPerformed: d.necropsyPerformed,
      necropsyFindings: d.necropsyFindings,
      disposalMethod: d.disposalMethod,
      estimatedLossEtb:
        d.estimatedLossEtb !== null ? Number(d.estimatedLossEtb) : null,
      recordedByName: d.recordedBy?.fullName ?? null,
    })),
    pregnancies: pregnancies.map((p) => ({
      id: p.id,
      goatId: p.goatId,
      tagNumber: p.goat.tagNumber,
      goatName: p.goat.name,
      checkDate: p.checkDate,
      status: p.status,
      confirmationMethod: p.confirmationMethod,
      expectedKiddingDate: p.expectedKiddingDate,
      estimatedFetusCount: p.estimatedFetusCount,
      complicationsObserved: p.complicationsObserved,
      complicationNotes: p.complicationNotes,
      checkedByName: p.checkedBy?.fullName ?? null,
      notes: p.notes,
    })),
    vaccinations: vaccinations.map((v) => ({
      id: v.id,
      goatId: v.goatId,
      tagNumber: v.goat.tagNumber,
      goatName: v.goat.name,
      vaccineName: v.vaccineName,
      diseaseTarget: v.diseaseTarget,
      protocolId: v.protocolId,
      dosage: v.dosage,
      batchNumber: v.batchNumber,
      administeredDate: v.administeredDate,
      nextDueDate: v.nextDueDate,
      costEtb: v.costEtb !== null ? Number(v.costEtb) : null,
      administeredByName:
        v.administeredByName ?? v.administeredBy?.fullName ?? null,
    })),
    healthRecords: healthRecords.map((h) => ({
      id: h.id,
      goatId: h.goatId,
      tagNumber: h.goat.tagNumber,
      goatName: h.goat.name,
      recordedAt: h.recordedAt,
      examinationType: h.examinationType,
      symptomSummary: h.symptomSummary,
      diagnosis: h.diagnosis,
      severity: h.severity,
      temperatureC: h.temperatureC !== null ? Number(h.temperatureC) : null,
      quarantineRequired: h.quarantineRequired,
      status: h.status,
      treatmentOutcome: h.treatmentOutcome,
      isVetExam: h.isVetExam,
      examinerName: h.examinerName ?? h.recordedBy?.fullName ?? null,
    })),
    weightRecords: weightRecords.map((w) => ({
      id: w.id,
      goatId: w.goatId,
      measuredAt: w.measuredAt,
      weightKg: Number(w.weightKg),
      bodyConditionScore:
        w.bodyConditionScore !== null ? Number(w.bodyConditionScore) : null,
      measurementMethod: w.measurementMethod,
      measurementSchedule: w.measurementSchedule,
      recordedByName: w.recordedBy?.fullName ?? null,
      notes: w.notes,
    })),
    feedingRecords: feedingRecords.map((f) => ({
      id: f.id,
      goatId: f.goatId,
      goatTagNumber: f.goat?.tagNumber ?? null,
      goatName: f.goat?.name ?? null,
      penGroup: f.penGroup,
      feedingDate: f.feedingDate,
      feedType: f.feedType,
      forageSource: f.forageSource,
      concentrateType: f.concentrateType,
      quantity:
        f.quantity !== null ? Number(f.quantity) : Number(f.quantityKg),
      unit: f.unit,
      totalCostEtb: f.totalCostEtb !== null ? Number(f.totalCostEtb) : null,
      recordedByName: f.recordedBy?.fullName ?? null,
    })),
    financialTransactions: financialTransactions.map((tx) => ({
      id: tx.id,
      transactionDate: tx.transactionDate,
      type: tx.type,
      category: tx.category,
      classification: tx.classification,
      amountEtb: Number(tx.amountEtb),
      currency: tx.currency,
      paymentMethod: tx.paymentMethod,
      referenceNumber: tx.referenceNumber,
      counterparty: tx.counterparty,
      goatId: tx.goatId,
      goatTagNumber: tx.goat?.tagNumber ?? null,
      goatName: tx.goat?.name ?? null,
      treatmentId: tx.treatmentId,
      vaccinationId: tx.vaccinationId,
      dewormingId: tx.dewormingId,
      feedingRecordId: tx.feedingRecordId,
      recordedByName: tx.recordedBy?.fullName ?? null,
      description: tx.description,
      notes: tx.notes,
      receiptUrl: tx.receiptUrl,
      receiptFileName: tx.receiptFileName,
      receiptMimeType: tx.receiptMimeType,
    })),
  };
}

export function createReportsService(
  fetchDataset: (
    canViewFinance: boolean,
    asOf: Date
  ) => Promise<ReportsDataset> = fetchReportsDatasetFromDb
): ReportsServiceDeps {
  return {
    async getOverview(role, filters = {}, asOf = new Date()) {
      const canViewFinance = hasPermission(role, 'finance:read');
      const dataset = await fetchDataset(canViewFinance, asOf);
      return computeReportsOverview(dataset, filters, canViewFinance);
    },

    async exportReport(role, options, asOf = new Date()) {
      const canViewFinance = hasPermission(role, 'finance:read');
      if (
        (options.reportKey === 'monthlyExpenses' ||
          options.reportKey === 'annualFinancialPerformance') &&
        !canViewFinance
      ) {
        throw forbidden(
          'Your role does not permit exporting financial performance reports'
        );
      }

      const dataset = await fetchDataset(canViewFinance, asOf);
      const overview = computeReportsOverview(
        dataset,
        options.filters ?? {},
        canViewFinance
      );
      const dateSlug = overview.asOfDate;

      if (options.format === 'pdf') {
        const buffer = buildPdfReportBuffer(overview, options.reportKey);
        return {
          buffer,
          contentType: 'application/pdf',
          fileName: `agfms-report-${options.reportKey}-${dateSlug}.pdf`,
        };
      }

      const buffer = buildXlsxWorkbookBuffer(overview, options.reportKey);
      return {
        buffer,
        contentType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        fileName: `agfms-report-${options.reportKey}-${dateSlug}.xlsx`,
      };
    },
  };
}

export const prismaReportsService = createReportsService();
