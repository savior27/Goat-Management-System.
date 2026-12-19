import { z } from 'zod';

export const PROTOCOL_CATEGORIES = [
  'TREATMENT',
  'VACCINATION',
  'DEWORMING',
] as const;

export const EXAMINATION_TYPES = [
  'INITIAL',
  'FOLLOW_UP',
  'EMERGENCY',
  'ROUTINE',
] as const;

export const TREATMENT_OUTCOMES = [
  'ONGOING',
  'RECOVERED',
  'PARTIAL_RESPONSE',
  'NO_RESPONSE',
  'ADVERSE_REACTION',
  'DISCONTINUED',
] as const;

export const HEALTH_SEVERITIES = [
  'LOW',
  'MODERATE',
  'HIGH',
  'CRITICAL',
] as const;

export const HEALTH_CASE_STATUSES = [
  'OPEN',
  'UNDER_TREATMENT',
  'RECOVERED',
  'CHRONIC',
  'FATAL',
] as const;

export const ADMINISTRATION_ROUTES = [
  'ORAL',
  'INTRAMUSCULAR',
  'SUBCUTANEOUS',
  'TOPICAL',
  'INTRAVENOUS',
  'INTRAUTERINE',
  'OTHER',
] as const;

const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Date is required')
  .transform((val, ctx) => {
    const date = new Date(val.includes('T') ? val : `${val}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid date value',
      });
      return z.NEVER;
    }
    return date;
  });

const optionalDateSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val, ctx) => {
    if (!val) return null;
    const date = new Date(val.includes('T') ? val : `${val}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid date value',
      });
      return z.NEVER;
    }
    return date;
  });

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalIntRange = (minVal: number, maxVal: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
    z.number().int().min(minVal).max(maxVal).nullable()
  );

const optionalDecimalRange = (minVal: number, maxVal: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
    z.number().min(minVal).max(maxVal).nullable()
  );

export const entityIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const createVetProtocolSchema = z.object({
  name: z.string().trim().min(2, 'Protocol name is required').max(150),
  category: z.enum(PROTOCOL_CATEGORIES),
  diseaseTarget: z
    .string()
    .trim()
    .min(2, 'Target disease or parasite is required')
    .max(150),
  medicationName: z
    .string()
    .trim()
    .min(2, 'Medication or vaccine name is required')
    .max(150),
  activeIngredient: optionalTrimmedText(150),
  approvedDosageSpec: z
    .string()
    .trim()
    .min(2, 'Approved dosage specification is required')
    .max(250),
  defaultRoute: z.enum(ADMINISTRATION_ROUTES).default('INTRAMUSCULAR'),
  standardDurationDays: optionalIntRange(1, 180),
  defaultWithdrawalDays: optionalIntRange(0, 365),
  scheduleIntervalDays: optionalIntRange(1, 730),
  approvedByVetName: z
    .string()
    .trim()
    .min(2, 'Approving veterinarian name is required')
    .max(120),
  isApproved: z.boolean().default(true),
  isActive: z.boolean().default(true),
  notes: optionalTrimmedText(1000),
});

export const updateVetProtocolSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  approvedDosageSpec: z.string().trim().min(2).max(250).optional(),
  defaultRoute: z.enum(ADMINISTRATION_ROUTES).optional(),
  standardDurationDays: optionalIntRange(1, 180).optional(),
  defaultWithdrawalDays: optionalIntRange(0, 365).optional(),
  scheduleIntervalDays: optionalIntRange(1, 730).optional(),
  isApproved: z.boolean().optional(),
  isActive: z.boolean().optional(),
  notes: optionalTrimmedText(1000).optional(),
});

export const createHealthExamSchema = z.object({
  goatId: z.string().trim().min(1, 'Individual goat is required'),
  parentHealthRecordId: optionalTrimmedText(100),
  examinationType: z.enum(EXAMINATION_TYPES).default('INITIAL'),
  recordedAt: optionalDateSchema,
  symptomSummary: z
    .string()
    .trim()
    .min(2, 'Observed symptoms summary is required')
    .max(500),
  diagnosis: optionalTrimmedText(200),
  severity: z.enum(HEALTH_SEVERITIES).default('MODERATE'),
  temperatureC: optionalDecimalRange(32, 45),
  quarantineRequired: z.boolean().default(false),
  status: z.enum(HEALTH_CASE_STATUSES).default('OPEN'),
  treatmentOutcome: optionalTrimmedText(120),
  followUpDate: optionalDateSchema,
  followUpCompleted: z.boolean().default(false),
  followUpNotes: optionalTrimmedText(1000),
  isVetExam: z.boolean().default(false),
  examinerName: optionalTrimmedText(120),
  notes: optionalTrimmedText(2000),
});

export const updateHealthExamSchema = z.object({
  diagnosis: optionalTrimmedText(200).optional(),
  severity: z.enum(HEALTH_SEVERITIES).optional(),
  temperatureC: optionalDecimalRange(32, 45).optional(),
  quarantineRequired: z.boolean().optional(),
  status: z.enum(HEALTH_CASE_STATUSES).optional(),
  treatmentOutcome: optionalTrimmedText(120).optional(),
  followUpDate: optionalDateSchema,
  followUpCompleted: z.boolean().optional(),
  followUpNotes: optionalTrimmedText(1000).optional(),
  isVetExam: z.boolean().optional(),
  examinerName: optionalTrimmedText(120).optional(),
  notes: optionalTrimmedText(2000).optional(),
});

export const createTreatmentSchema = z.object({
  goatId: z.string().trim().min(1, 'Individual goat is required'),
  healthRecordId: optionalTrimmedText(100),
  protocolId: optionalTrimmedText(100),
  medicationName: z
    .string()
    .trim()
    .min(2, 'Medication name is required')
    .max(150),
  activeIngredient: optionalTrimmedText(150),
  dosage: z
    .string()
    .trim()
    .min(1, 'Approved clinician-entered dosage is required')
    .max(120),
  route: z.enum(ADMINISTRATION_ROUTES).default('INTRAMUSCULAR'),
  frequency: optionalTrimmedText(100),
  durationDays: optionalIntRange(1, 180),
  startDate: requiredDateSchema,
  endDate: optionalDateSchema,
  withdrawalDays: optionalIntRange(0, 365),
  outcome: z.enum(TREATMENT_OUTCOMES).default('ONGOING'),
  prescribedByVetName: optionalTrimmedText(120),
  followUpDate: optionalDateSchema,
  costEtb: optionalDecimalRange(0, 1_000_000),
  notes: optionalTrimmedText(1000),
});

export const updateTreatmentSchema = z.object({
  endDate: optionalDateSchema,
  outcome: z.enum(TREATMENT_OUTCOMES).optional(),
  followUpDate: optionalDateSchema,
  notes: optionalTrimmedText(1000).optional(),
});

export const createVaccinationSchema = z.object({
  goatId: z.string().trim().min(1, 'Individual goat is required'),
  protocolId: optionalTrimmedText(100),
  vaccineName: z
    .string()
    .trim()
    .min(2, 'Vaccine name is required')
    .max(150),
  diseaseTarget: z
    .string()
    .trim()
    .min(2, 'Disease target is required')
    .max(150),
  batchNumber: optionalTrimmedText(80),
  manufacturer: optionalTrimmedText(120),
  dosage: optionalTrimmedText(100),
  administeredDate: requiredDateSchema,
  nextDueDate: optionalDateSchema,
  campaignName: optionalTrimmedText(150),
  costEtb: optionalDecimalRange(0, 1_000_000),
  administeredByName: optionalTrimmedText(120),
  notes: optionalTrimmedText(1000),
});

export const createDewormingSchema = z.object({
  goatId: z.string().trim().min(1, 'Individual goat is required'),
  protocolId: optionalTrimmedText(100),
  productName: z
    .string()
    .trim()
    .min(2, 'Anthelmintic product name is required')
    .max(150),
  activeIngredient: optionalTrimmedText(150),
  parasiteTarget: optionalTrimmedText(150),
  dosage: z.string().trim().min(1, 'Dosage is required').max(120),
  famachaScore: optionalIntRange(1, 5),
  bodyConditionScore: optionalDecimalRange(1, 5),
  administeredDate: requiredDateSchema,
  nextDueDate: optionalDateSchema,
  costEtb: optionalDecimalRange(0, 1_000_000),
  administeredByName: optionalTrimmedText(120),
  notes: optionalTrimmedText(1000),
});

export type CreateVetProtocolInput = z.infer<typeof createVetProtocolSchema>;
export type UpdateVetProtocolInput = z.infer<typeof updateVetProtocolSchema>;
export type CreateHealthExamInput = z.infer<typeof createHealthExamSchema>;
export type UpdateHealthExamInput = z.infer<typeof updateHealthExamSchema>;
export type CreateTreatmentInput = z.infer<typeof createTreatmentSchema>;
export type UpdateTreatmentInput = z.infer<typeof updateTreatmentSchema>;
export type CreateVaccinationInput = z.infer<typeof createVaccinationSchema>;
export type CreateDewormingInput = z.infer<typeof createDewormingSchema>;
