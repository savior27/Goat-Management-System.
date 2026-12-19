import type { UserRole } from '@prisma/client';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import { hasPermission } from '../../config/rbac.js';
import { AppError, forbidden } from '../../utils/appError.js';
import {
  calculateFinancialStats,
  computeDashboardSummary,
  type DashboardDataset,
} from './dashboard.calculator.js';

export interface DashboardRepository {
  ensureReady(): void;
  fetchDataset(includeFinance: boolean): Promise<DashboardDataset>;
}

const prismaDashboardRepository: DashboardRepository = {
  ensureReady() {
    if (!isDatabaseConfigured()) {
      throw new AppError(
        'PostgreSQL credentials are not yet configured in backend/.env',
        503,
        'DATABASE_UNCONFIGURED'
      );
    }
  },

  async fetchDataset(includeFinance: boolean): Promise<DashboardDataset> {
    const [
      farmSettings,
      goats,
      pregnancies,
      births,
      healthRecords,
      treatments,
      vaccinations,
      dewormings,
      financeGrouped,
    ] = await Promise.all([
      prisma.farmSetting.findUnique({
        where: { id: 'primary' },
        select: { currency: true, reminderLeadDays: true },
      }),
      prisma.goat.findMany({
        select: {
          id: true,
          tagNumber: true,
          name: true,
          sex: true,
          dateOfBirth: true,
          acquisitionDate: true,
          status: true,
          penName: true,
          _count: {
            select: {
              healthRecords: true,
              vaccinations: true,
              dewormings: true,
            },
          },
        },
      }),
      prisma.pregnancyRecord.findMany({
        select: {
          id: true,
          goatId: true,
          status: true,
          checkDate: true,
          expectedKiddingDate: true,
          estimatedFetusCount: true,
          confirmationMethod: true,
          complicationsObserved: true,
          complicationNotes: true,
          notes: true,
          goat: {
            select: { tagNumber: true, name: true },
          },
        },
      }),
      prisma.birthRecord.findMany({
        select: {
          id: true,
          motherId: true,
          kiddingDate: true,
          deliveryType: true,
          totalKidsBorn: true,
          liveKidsCount: true,
          stillbornCount: true,
          complications: true,
          mother: {
            select: { tagNumber: true, name: true },
          },
        },
      }),
      prisma.healthRecord.findMany({
        where: { status: { in: ['OPEN', 'UNDER_TREATMENT'] } },
        select: {
          id: true,
          goatId: true,
          recordedAt: true,
          symptomSummary: true,
          diagnosis: true,
          severity: true,
          quarantineRequired: true,
          status: true,
          goat: {
            select: { tagNumber: true, name: true },
          },
        },
      }),
      prisma.treatmentRecord.findMany({
        select: {
          id: true,
          goatId: true,
          startDate: true,
          endDate: true,
        },
      }),
      prisma.vaccinationRecord.findMany({
        select: {
          id: true,
          goatId: true,
          vaccineName: true,
          diseaseTarget: true,
          administeredDate: true,
          nextDueDate: true,
          goat: {
            select: { tagNumber: true, name: true },
          },
        },
      }),
      prisma.dewormingRecord.findMany({
        select: {
          id: true,
          goatId: true,
          parasiteTarget: true,
          administeredDate: true,
          nextDueDate: true,
        },
      }),
      includeFinance
        ? prisma.financialTransaction.groupBy({
            by: ['type', 'category'],
            _sum: { amountEtb: true },
          })
        : Promise.resolve([]),
    ]);

    return {
      asOf: new Date(),
      reminderLeadDays: farmSettings?.reminderLeadDays ?? 7,
      currency: farmSettings?.currency ?? 'ETB',
      goats: goats.map((g) => ({
        id: g.id,
        tagNumber: g.tagNumber,
        name: g.name,
        sex: g.sex,
        dateOfBirth: g.dateOfBirth,
        acquisitionDate: g.acquisitionDate,
        status: g.status,
        penName: g.penName,
        hasHealthActivity:
          g._count.healthRecords > 0 ||
          g._count.vaccinations > 0 ||
          g._count.dewormings > 0,
      })),
      pregnancies: pregnancies.map((p) => ({
        id: p.id,
        goatId: p.goatId,
        tagNumber: p.goat.tagNumber,
        goatName: p.goat.name,
        status: p.status,
        checkDate: p.checkDate,
        expectedKiddingDate: p.expectedKiddingDate,
        estimatedFetusCount: p.estimatedFetusCount,
        confirmationMethod: p.confirmationMethod,
        notes: p.notes,
      })),
      births: births.map((b) => ({
        id: b.id,
        motherId: b.motherId,
        motherTagNumber: b.mother.tagNumber,
        motherName: b.mother.name,
        kiddingDate: b.kiddingDate,
        deliveryType: b.deliveryType,
        totalKidsBorn: b.totalKidsBorn,
        liveKidsCount: b.liveKidsCount,
        stillbornCount: b.stillbornCount,
        complications: b.complications,
      })),
      healthRecords: healthRecords.map((h) => ({
        id: h.id,
        goatId: h.goatId,
        tagNumber: h.goat.tagNumber,
        goatName: h.goat.name,
        recordedAt: h.recordedAt,
        symptomSummary: h.symptomSummary,
        diagnosis: h.diagnosis,
        severity: h.severity,
        quarantineRequired: h.quarantineRequired,
        status: h.status,
      })),
      treatments,
      vaccinations: vaccinations.map((v) => ({
        id: v.id,
        goatId: v.goatId,
        tagNumber: v.goat.tagNumber,
        goatName: v.goat.name,
        vaccineName: v.vaccineName,
        diseaseTarget: v.diseaseTarget,
        administeredDate: v.administeredDate,
        nextDueDate: v.nextDueDate,
      })),
      dewormings,
      financeAggregates: financeGrouped.map((row) => ({
        type: row.type,
        category: row.category,
        totalAmount: Number(row._sum.amountEtb ?? 0),
      })),
    };
  },
};

export function createDashboardService(
  repo: DashboardRepository = prismaDashboardRepository
) {
  return {
    async getSummary(role: UserRole) {
      repo.ensureReady();
      const canViewFinance = hasPermission(role, 'finance:read');
      const dataset = await repo.fetchDataset(canViewFinance);
      return computeDashboardSummary(dataset, role);
    },

    async getFinanceOnly(role: UserRole) {
      if (!hasPermission(role, 'finance:read')) {
        throw forbidden('Your role does not permit viewing financial statistics');
      }
      repo.ensureReady();
      const dataset = await repo.fetchDataset(true);
      return calculateFinancialStats(
        dataset.financeAggregates,
        dataset.currency ?? 'ETB'
      );
    },
  };
}

export const defaultDashboardService = createDashboardService();
export { computeDashboardSummary, calculateFinancialStats };
