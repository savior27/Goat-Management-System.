import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import test from 'node:test';
import { UserRole } from '@prisma/client';
import express from 'express';
import jwt from 'jsonwebtoken';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { hasPermission } from '../src/config/rbac.js';
import type { SessionVerifier } from '../src/middleware/auth.middleware.js';
import {
  addUtcDays,
  computeVeterinaryOverview,
  type DewormingSource,
  type HealthExamSource,
  type TreatmentSource,
  type VaccinationSource,
  type VetProtocolDto,
} from '../src/modules/veterinary/veterinary.calculator.js';
import { createVeterinaryRouter } from '../src/modules/veterinary/veterinary.routes.js';
import type { VeterinaryServiceDeps } from '../src/modules/veterinary/veterinary.service.js';
import { badRequest, forbidden, notFound } from '../src/utils/appError.js';

function utcDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

test('computeVeterinaryOverview builds disease, treatment, mortality reports and deduplicated veterinary alerts', () => {
  const overview = computeVeterinaryOverview({
    asOf: utcDate('2026-07-10'),
    reminderLeadDays: 7,
    protocols: [
      {
        id: 'proto-1',
        name: 'CCPP Vet Protocol',
        category: 'TREATMENT',
        diseaseTarget: 'CCPP',
        medicationName: 'Tylosin 20%',
        activeIngredient: 'Tylosin tartrate',
        approvedDosageSpec: 'Per Dr. Dawit clinical protocol',
        defaultRoute: 'INTRAMUSCULAR',
        standardDurationDays: 5,
        defaultWithdrawalDays: 14,
        scheduleIntervalDays: null,
        approvedByVetName: 'Dr. Dawit',
        isApproved: true,
        isActive: true,
        notes: null,
      },
    ],
    examinations: [
      {
        id: 'ex-1',
        goatId: 'g-1',
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatBreed: 'Hararghe',
        goatStatus: 'QUARANTINE',
        goatPhotoUrl: null,
        parentHealthRecordId: null,
        examinationType: 'INITIAL',
        recordedAt: utcDate('2026-07-06'),
        symptomSummary: 'Coughing, high fever',
        diagnosis: 'CCPP',
        severity: 'HIGH',
        temperatureC: 41.1,
        quarantineRequired: true,
        status: 'UNDER_TREATMENT',
        treatmentOutcome: 'Stabilizing',
        followUpDate: utcDate('2026-07-12'),
        followUpCompleted: false,
        followUpNotes: null,
        isVetExam: true,
        examinerName: 'Dr. Dawit',
        resolvedAt: null,
        recordedByName: 'Dr. Dawit',
        treatmentsCount: 1,
        notes: null,
      },
      {
        id: 'ex-2',
        goatId: 'g-2',
        goatTagNumber: 'GOAT-0002',
        goatName: 'Korme',
        goatBreed: 'Woyto-Guji',
        goatStatus: 'ACTIVE',
        goatPhotoUrl: null,
        parentHealthRecordId: null,
        examinationType: 'INITIAL',
        recordedAt: utcDate('2026-06-15'),
        symptomSummary: 'Swollen udder quarter',
        diagnosis: 'Mastitis',
        severity: 'MODERATE',
        temperatureC: 40.0,
        quarantineRequired: false,
        status: 'RECOVERED',
        treatmentOutcome: 'Full resolution',
        followUpDate: utcDate('2026-06-22'),
        followUpCompleted: true,
        followUpNotes: 'Normal milk flow resumed',
        isVetExam: true,
        examinerName: 'Dr. Dawit',
        resolvedAt: utcDate('2026-06-22'),
        recordedByName: 'Dr. Dawit',
        treatmentsCount: 1,
        notes: null,
      },
    ],
    treatments: [
      {
        id: 'tr-1',
        goatId: 'g-1',
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatStatus: 'QUARANTINE',
        healthRecordId: 'ex-1',
        protocolId: 'proto-1',
        protocolName: 'CCPP Vet Protocol',
        medicationName: 'Tylosin 20%',
        activeIngredient: 'Tylosin tartrate',
        dosage: '5 mL IM q24h',
        route: 'INTRAMUSCULAR',
        frequency: 'Once daily',
        durationDays: 5,
        startDate: utcDate('2026-07-06'),
        endDate: utcDate('2026-07-10'),
        withdrawalDays: 14,
        withdrawalUntil: utcDate('2026-07-24'), // 14 days remaining from Jul 10
        outcome: 'ONGOING',
        prescribedByVetName: 'Dr. Dawit',
        followUpDate: utcDate('2026-07-12'),
        costEtb: 450,
        administeredByName: 'Dr. Dawit',
        notes: null,
      },
    ],
    vaccinations: [
      // Older overdue PPR dose cleared by newer 2026-06-01 booster!
      {
        id: 'vax-old',
        goatId: 'g-2',
        goatTagNumber: 'GOAT-0002',
        goatName: 'Korme',
        goatStatus: 'ACTIVE',
        protocolId: null,
        protocolName: null,
        vaccineName: 'NVI PPR',
        diseaseTarget: 'PPR',
        batchNumber: 'PPR-2025',
        manufacturer: 'NVI',
        dosage: '1 mL',
        administeredDate: utcDate('2025-12-01'),
        nextDueDate: utcDate('2026-06-01'),
        campaignName: null,
        costEtb: 30,
        administeredByName: 'Dr. Dawit',
        notes: null,
      },
      {
        id: 'vax-new',
        goatId: 'g-2',
        goatTagNumber: 'GOAT-0002',
        goatName: 'Korme',
        goatStatus: 'ACTIVE',
        protocolId: null,
        protocolName: null,
        vaccineName: 'NVI PPR',
        diseaseTarget: 'PPR',
        batchNumber: 'PPR-2026',
        manufacturer: 'NVI',
        dosage: '1 mL',
        administeredDate: utcDate('2026-06-01'),
        nextDueDate: utcDate('2026-12-01'),
        campaignName: null,
        costEtb: 35,
        administeredByName: 'Dr. Dawit',
        notes: null,
      },
      // Overdue Pasteurellosis for g-1
      {
        id: 'vax-due',
        goatId: 'g-1',
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatStatus: 'QUARANTINE',
        protocolId: null,
        protocolName: null,
        vaccineName: 'Pasteurella Ovis',
        diseaseTarget: 'Pasteurellosis',
        batchNumber: 'PAS-1',
        manufacturer: 'NVI',
        dosage: '2 mL',
        administeredDate: utcDate('2026-01-01'),
        nextDueDate: utcDate('2026-07-05'), // 5d overdue
        campaignName: null,
        costEtb: 40,
        administeredByName: 'Dr. Dawit',
        notes: null,
      },
    ],
    dewormings: [
      {
        id: 'dew-1',
        goatId: 'g-2',
        goatTagNumber: 'GOAT-0002',
        goatName: 'Korme',
        goatStatus: 'ACTIVE',
        protocolId: null,
        protocolName: null,
        productName: 'Albendazole 300mg',
        activeIngredient: 'Albendazole',
        parasiteTarget: 'Haemonchus',
        dosage: '1 bolus PO',
        famachaScore: 3,
        bodyConditionScore: 3.0,
        administeredDate: utcDate('2026-04-01'),
        nextDueDate: utcDate('2026-07-14'), // Due in 4 days (within 7d lead)
        costEtb: 25,
        administeredByName: 'Dr. Dawit',
        notes: null,
      },
    ],
    deaths: [
      {
        id: 'd-1',
        goatId: 'g-dead',
        goatTagNumber: 'GOAT-0009',
        goatName: 'Tola',
        deathDate: utcDate('2026-05-12'),
        causeCategory: 'DISEASE',
        causeDetail: 'Severe pneumonia prior to quarantine',
        necropsyPerformed: true,
        necropsyFindings: 'Pleural adhesions',
      },
    ],
  });

  // Alerts accuracy & booster deduplication
  assert.equal(overview.alerts.sickAndOpenCases.length, 1);
  assert.equal(overview.alerts.followUpsDue.length, 1);
  assert.equal(overview.alerts.followUpsDue[0].daysUntilDue, 2);
  assert.equal(overview.alerts.activeWithdrawals.length, 1);
  assert.equal(overview.alerts.activeWithdrawals[0].daysRemaining, 14);
  assert.equal(overview.alerts.vaccinationsDue.length, 1); // Newer PPR booster cleared old due date
  assert.equal(overview.alerts.vaccinationsDue[0].diseaseTarget, 'Pasteurellosis');
  assert.equal(overview.alerts.dewormingsDue.length, 1);

  // Reports
  assert.equal(overview.reports.commonDiseases.length, 2);
  assert.equal(overview.reports.treatmentsSummary.length, 1);
  assert.equal(overview.reports.treatmentsSummary[0].totalCostEtb, 450);
  assert.equal(overview.reports.mortalitySummary.totalDeaths, 1);
  assert.equal(overview.reports.mortalitySummary.necropsyCount, 1);
  assert.equal(overview.reports.mortalitySummary.byCause[0].causeCategory, 'DISEASE');
});

test('veterinary routes enforce vet-only protocol config & non-prescribing safety while supporting full exam, treatment, schedule, and follow-up flow', async () => {
  const protocols = new Map<string, VetProtocolDto>();
  const exams = new Map<string, HealthExamSource>();
  const treatments = new Map<string, TreatmentSource>();
  const vaccinations = new Map<string, VaccinationSource>();
  const dewormings = new Map<string, DewormingSource>();

  const service: VeterinaryServiceDeps = {
    async getOverview() {
      return computeVeterinaryOverview({
        asOf: utcDate('2026-07-10'),
        reminderLeadDays: 7,
        protocols: Array.from(protocols.values()),
        examinations: Array.from(exams.values()),
        treatments: Array.from(treatments.values()),
        vaccinations: Array.from(vaccinations.values()),
        dewormings: Array.from(dewormings.values()),
        deaths: [],
      });
    },

    async createProtocol(input, _userId, role) {
      if (!hasPermission(role, 'health:schedule')) {
        throw forbidden('Only Veterinarian/Admin may configure protocols');
      }
      const p: VetProtocolDto = {
        id: `proto-${randomUUID()}`,
        name: input.name,
        category: input.category,
        diseaseTarget: input.diseaseTarget,
        medicationName: input.medicationName,
        activeIngredient: input.activeIngredient ?? null,
        approvedDosageSpec: input.approvedDosageSpec,
        defaultRoute: input.defaultRoute,
        standardDurationDays: input.standardDurationDays ?? null,
        defaultWithdrawalDays: input.defaultWithdrawalDays ?? null,
        scheduleIntervalDays: input.scheduleIntervalDays ?? null,
        approvedByVetName: input.approvedByVetName,
        isApproved: input.isApproved,
        isActive: input.isActive,
        notes: input.notes ?? null,
      };
      protocols.set(p.id, p);
      return p;
    },

    async updateProtocol(id, input, _userId, role) {
      if (!hasPermission(role, 'health:schedule')) throw forbidden('Forbidden');
      const existing = protocols.get(id);
      if (!existing) throw notFound('Protocol not found');
      if (input.isApproved !== undefined) existing.isApproved = input.isApproved;
      if (input.isActive !== undefined) existing.isActive = input.isActive;
      return existing;
    },

    async createHealthExam(input, _userId, role) {
      if (input.diagnosis && !hasPermission(role, 'health:prescribe')) {
        throw forbidden('Only Veterinarian/Admin may enter clinical diagnosis');
      }
      const id = `ex-${randomUUID()}`;
      const src: HealthExamSource = {
        id,
        goatId: input.goatId,
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatBreed: 'Hararghe',
        goatStatus: input.quarantineRequired ? 'QUARANTINE' : 'SICK',
        goatPhotoUrl: null,
        parentHealthRecordId: input.parentHealthRecordId ?? null,
        examinationType: input.examinationType,
        recordedAt: input.recordedAt ?? utcDate('2026-07-08'),
        symptomSummary: input.symptomSummary,
        diagnosis: input.diagnosis ?? null,
        severity: input.severity,
        temperatureC: input.temperatureC ?? null,
        quarantineRequired: input.quarantineRequired,
        status: input.status,
        treatmentOutcome: input.treatmentOutcome ?? null,
        followUpDate: input.followUpDate ?? null,
        followUpCompleted: input.followUpCompleted,
        followUpNotes: input.followUpNotes ?? null,
        isVetExam: input.isVetExam || role === UserRole.VETERINARIAN,
        examinerName: input.examinerName ?? null,
        resolvedAt: null,
        recordedByName: 'Vet',
        treatmentsCount: 0,
        notes: input.notes ?? null,
      };
      if (input.parentHealthRecordId && exams.has(input.parentHealthRecordId)) {
        const parent = exams.get(input.parentHealthRecordId)!;
        parent.followUpCompleted = true;
        parent.status = input.status;
      }
      exams.set(id, src);
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [src],
        treatments: [],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      }).examinations[0];
    },

    async updateHealthExam(id, input, _userId, role) {
      if (input.diagnosis !== undefined && !hasPermission(role, 'health:prescribe')) {
        throw forbidden('Only Veterinarian/Admin may modify diagnosis');
      }
      const existing = exams.get(id);
      if (!existing) throw notFound('Exam not found');
      if (input.status) existing.status = input.status;
      if (input.followUpCompleted !== undefined) {
        existing.followUpCompleted = input.followUpCompleted;
      }
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [existing],
        treatments: [],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      }).examinations[0];
    },

    async createTreatment(input, _userId, role) {
      const protocol = input.protocolId ? protocols.get(input.protocolId) : null;
      if (input.protocolId) {
        if (!protocol) throw notFound('Protocol not found');
        if (!protocol.isApproved || !protocol.isActive) {
          throw badRequest('Protocol is not approved or active');
        }
      } else {
        if (!hasPermission(role, 'health:prescribe')) {
          throw forbidden(
            'Cannot prescribe off-protocol medication without an approved veterinary protocol'
          );
        }
        if (!input.prescribedByVetName || input.prescribedByVetName.length < 2) {
          throw badRequest('Prescribing veterinarian name required');
        }
      }

      const endDate =
        input.endDate ??
        (input.durationDays
          ? addUtcDays(input.startDate, input.durationDays - 1)
          : null);
      const wDays = input.withdrawalDays ?? protocol?.defaultWithdrawalDays ?? null;
      const wUntil =
        wDays !== null && wDays > 0
          ? addUtcDays(endDate ?? input.startDate, wDays)
          : null;

      const src: TreatmentSource = {
        id: `tr-${randomUUID()}`,
        goatId: input.goatId,
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatStatus: 'QUARANTINE',
        healthRecordId: input.healthRecordId ?? null,
        protocolId: protocol?.id ?? null,
        protocolName: protocol?.name ?? null,
        medicationName: input.medicationName,
        activeIngredient: input.activeIngredient ?? null,
        dosage: input.dosage,
        route: input.route,
        frequency: input.frequency ?? null,
        durationDays: input.durationDays ?? null,
        startDate: input.startDate,
        endDate,
        withdrawalDays: wDays,
        withdrawalUntil: wUntil,
        outcome: input.outcome,
        prescribedByVetName:
          input.prescribedByVetName ?? protocol?.approvedByVetName ?? null,
        followUpDate: input.followUpDate ?? null,
        costEtb: input.costEtb ?? null,
        administeredByName: 'Clinician',
        notes: input.notes ?? null,
      };
      treatments.set(src.id, src);
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [src],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      }).treatments[0];
    },

    async updateTreatment(id, input) {
      const existing = treatments.get(id);
      if (!existing) throw notFound('Treatment not found');
      if (input.outcome) existing.outcome = input.outcome;
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [existing],
        vaccinations: [],
        dewormings: [],
        deaths: [],
      }).treatments[0];
    },

    async createVaccination(input, _userId, role) {
      const protocol = input.protocolId ? protocols.get(input.protocolId) : null;
      if (!input.protocolId && !hasPermission(role, 'health:prescribe')) {
        throw forbidden('Select veterinarian-configured vaccination schedule');
      }
      const nextDueDate =
        input.nextDueDate ??
        (protocol?.scheduleIntervalDays
          ? addUtcDays(input.administeredDate, protocol.scheduleIntervalDays)
          : null);
      const src: VaccinationSource = {
        id: `vax-${randomUUID()}`,
        goatId: input.goatId,
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatStatus: 'ACTIVE',
        protocolId: protocol?.id ?? null,
        protocolName: protocol?.name ?? null,
        vaccineName: input.vaccineName,
        diseaseTarget: input.diseaseTarget,
        batchNumber: input.batchNumber ?? null,
        manufacturer: input.manufacturer ?? null,
        dosage: input.dosage ?? null,
        administeredDate: input.administeredDate,
        nextDueDate,
        campaignName: input.campaignName ?? null,
        costEtb: input.costEtb ?? null,
        administeredByName: 'Vet',
        notes: input.notes ?? null,
      };
      vaccinations.set(src.id, src);
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [],
        vaccinations: [src],
        dewormings: [],
        deaths: [],
      }).vaccinations[0];
    },

    async createDeworming(input, _userId, role) {
      const protocol = input.protocolId ? protocols.get(input.protocolId) : null;
      if (!input.protocolId && !hasPermission(role, 'health:prescribe')) {
        throw forbidden('Select veterinarian-configured deworming schedule');
      }
      const nextDueDate =
        input.nextDueDate ??
        (protocol?.scheduleIntervalDays
          ? addUtcDays(input.administeredDate, protocol.scheduleIntervalDays)
          : null);
      const src: DewormingSource = {
        id: `dew-${randomUUID()}`,
        goatId: input.goatId,
        goatTagNumber: 'GOAT-0001',
        goatName: 'Biftu',
        goatStatus: 'ACTIVE',
        protocolId: protocol?.id ?? null,
        protocolName: protocol?.name ?? null,
        productName: input.productName,
        activeIngredient: input.activeIngredient ?? null,
        parasiteTarget: input.parasiteTarget ?? null,
        dosage: input.dosage,
        famachaScore: input.famachaScore ?? null,
        bodyConditionScore: input.bodyConditionScore ?? null,
        administeredDate: input.administeredDate,
        nextDueDate,
        costEtb: input.costEtb ?? null,
        administeredByName: 'Vet',
        notes: input.notes ?? null,
      };
      dewormings.set(src.id, src);
      return computeVeterinaryOverview({
        protocols: [],
        examinations: [],
        treatments: [],
        vaccinations: [],
        dewormings: [src],
        deaths: [],
      }).dewormings[0];
    },
  };

  const verifier: SessionVerifier = {
    async verifyActiveSession(tokenId) {
      const role = tokenId as UserRole;
      return {
        id: `sess-${role}`,
        user: {
          id: `user-${role}`,
          email: `${role.toLowerCase()}@agaro.et`,
          role,
          isActive: true,
        },
      };
    },
  };

  const router = express.Router();
  router.use('/veterinary', createVeterinaryRouter(service, verifier));
  const app = createApp(router);
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const makeToken = (role: UserRole) =>
    jwt.sign(
      {
        sub: `user-${role}`,
        email: `${role.toLowerCase()}@agaro.et`,
        role,
        sid: `sess-${role}`,
        jti: role,
      },
      env.JWT_SECRET,
      { expiresIn: '1h' }
    );

  const vetToken = makeToken(UserRole.VETERINARIAN);
  const mgrToken = makeToken(UserRole.MANAGER);

  try {
    // 1. Farm Manager blocked from configuring vet schedules (403) & blocked from off-protocol prescription (403)
    const mgrProtoRes = await fetch(`${baseUrl}/veterinary/protocols`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        name: 'Unauthorized Schedule',
        category: 'VACCINATION',
        diseaseTarget: 'PPR',
        medicationName: 'PPR Vac',
        approvedDosageSpec: '1 mL',
        approvedByVetName: 'Manager',
      }),
    });
    assert.equal(mgrProtoRes.status, 403);

    const mgrOffProtocolTx = await fetch(`${baseUrl}/veterinary/treatments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        medicationName: 'Oxytetracycline',
        dosage: '3 mL IM',
        startDate: '2026-07-08',
      }),
    });
    assert.equal(mgrOffProtocolTx.status, 403);

    // 2. Veterinarian configures approved treatment protocol + vaccination schedule
    const vetProtoRes = await fetch(`${baseUrl}/veterinary/protocols`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        name: 'PPR 180-Day Schedule',
        category: 'VACCINATION',
        diseaseTarget: 'PPR',
        medicationName: 'NVI PPR Vaccine',
        approvedDosageSpec: '1 mL SC',
        defaultRoute: 'SUBCUTANEOUS',
        scheduleIntervalDays: 180,
        approvedByVetName: 'Dr. Dawit Tesfaye',
      }),
    });
    assert.equal(vetProtoRes.status, 201);
    const vaxProto = ((await vetProtoRes.json()) as { protocol: VetProtocolDto })
      .protocol;

    // 3. Veterinarian records health exam with diagnosis + follow-up date
    const examRes = await fetch(`${baseUrl}/veterinary/exams`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        examinationType: 'INITIAL',
        recordedAt: '2026-07-06',
        symptomSummary: 'Labored breathing, fever 41.2C',
        diagnosis: 'CCPP',
        severity: 'HIGH',
        temperatureC: 41.2,
        quarantineRequired: true,
        status: 'UNDER_TREATMENT',
        followUpDate: '2026-07-12',
        examinerName: 'Dr. Dawit Tesfaye',
      }),
    });
    assert.equal(examRes.status, 201);
    const initialExam = ((await examRes.json()) as { examination: { id: string } })
      .examination;

    // 4. Veterinarian records medication with explicit dosage, duration, withdrawal period
    const trRes = await fetch(`${baseUrl}/veterinary/treatments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        healthRecordId: initialExam.id,
        medicationName: 'Tylosin 20%',
        dosage: '5 mL IM daily per vet assessment',
        route: 'INTRAMUSCULAR',
        durationDays: 5,
        startDate: '2026-07-06',
        withdrawalDays: 14,
        prescribedByVetName: 'Dr. Dawit Tesfaye',
        followUpDate: '2026-07-12',
        costEtb: 400,
      }),
    });
    assert.equal(trRes.status, 201);
    const createdTr = ((await trRes.json()) as {
      treatment: { id: string; withdrawalUntil: string };
    }).treatment;
    // 5-day course starting Jul 6 ends Jul 10 + 14 withdrawal days = Jul 24
    assert.equal(createdTr.withdrawalUntil, '2026-07-24');

    // 5. Manager records vaccination linked to Vet's 180-day schedule -> auto calculates nextDueDate
    const vaxRes = await fetch(`${baseUrl}/veterinary/vaccinations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        protocolId: vaxProto.id,
        vaccineName: vaxProto.medicationName,
        diseaseTarget: vaxProto.diseaseTarget,
        dosage: vaxProto.approvedDosageSpec,
        administeredDate: '2026-01-12', // +180d = 2026-07-11 (due within 7d of 2026-07-10!)
      }),
    });
    assert.equal(vaxRes.status, 201);
    const vaxBody = ((await vaxRes.json()) as {
      vaccination: { nextDueDate: string };
    }).vaccination;
    assert.equal(vaxBody.nextDueDate, '2026-07-11');

    // 6. Vet records follow-up exam & updates outcome -> clears pending follow-up
    const followUpRes = await fetch(`${baseUrl}/veterinary/exams`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${vetToken}`,
      },
      body: JSON.stringify({
        goatId: 'g-1',
        parentHealthRecordId: initialExam.id,
        examinationType: 'FOLLOW_UP',
        recordedAt: '2026-07-10',
        symptomSummary: 'Afebrile, appetite restored',
        diagnosis: 'CCPP',
        severity: 'LOW',
        status: 'RECOVERED',
        treatmentOutcome: 'Recovered fully',
        examinerName: 'Dr. Dawit Tesfaye',
      }),
    });
    assert.equal(followUpRes.status, 201);

    const overviewRes = await fetch(`${baseUrl}/veterinary`, {
      headers: { Authorization: `Bearer ${vetToken}` },
    });
    assert.equal(overviewRes.status, 200);
    const overview = (await overviewRes.json()) as {
      alerts: {
        followUpsDue: unknown[];
        activeWithdrawals: unknown[];
        vaccinationsDue: unknown[];
      };
      reports: {
        commonDiseases: Array<{ diseaseName: string }>;
        treatmentsSummary: Array<{ medicationName: string }>;
      };
    };
    assert.equal(overview.alerts.followUpsDue.length, 0);
    assert.equal(overview.alerts.activeWithdrawals.length, 1);
    assert.equal(overview.alerts.vaccinationsDue.length, 1);
    assert.equal(overview.reports.commonDiseases[0].diseaseName, 'CCPP');
    assert.equal(overview.reports.treatmentsSummary[0].medicationName, 'Tylosin 20%');
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
