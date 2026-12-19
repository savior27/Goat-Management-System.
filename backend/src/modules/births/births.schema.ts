import { z } from 'zod';

export const MOTHER_CONDITIONS = [
  'GOOD',
  'TIRED_RECOVERING',
  'NEEDS_MONITORING',
  'CRITICAL',
  'DECEASED',
] as const;

export const KID_HEALTH_CONDITIONS = [
  'HEALTHY',
  'WEAK',
  'HYPOTHERMIC',
  'INJURED',
  'NEEDS_VET_CARE',
  'CRITICAL',
] as const;

export const KID_NURSING_STATUSES = [
  'NURSING_MOTHER',
  'FOSTER_MOTHER',
  'BOTTLE_FED',
  'MIXED_FEEDING',
  'UNABLE_TO_NURSE',
  'NOT_APPLICABLE',
] as const;

const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Birth date is required')
  .transform((val, ctx) => {
    const date = new Date(val.includes('T') ? val : `${val}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid birth date',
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

const optionalTimeSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val, ctx) => {
    if (!val) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(val)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Birth time must use HH:mm (24-hour) format',
      });
      return z.NEVER;
    }
    return val;
  });

const optionalNonNegNumber = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
  z.number().nonnegative().max(15).nullable()
);

export const birthIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const kidRecordIdParamSchema = z.object({
  kidId: z.string().trim().min(1),
});

const newbornEntrySchema = z.object({
  name: optionalTrimmedText(120),
  sex: z.enum(['FEMALE', 'MALE', 'UNKNOWN']).default('UNKNOWN'),
  breed: optionalTrimmedText(120),
  birthWeightKg: optionalNonNegNumber,
  birthStatus: z.enum(['ALIVE', 'STILLBORN', 'DIED_NEONATAL']).default('ALIVE'),
  healthCondition: z.enum(KID_HEALTH_CONDITIONS).default('HEALTHY'),
  requiresMonitoring: z.boolean().default(false),
  monitoringNotes: optionalTrimmedText(500),
  nursingStatus: z.enum(KID_NURSING_STATUSES).default('NURSING_MOTHER'),
  fosterMotherId: optionalTrimmedText(100),
  colostrumGiven: z.boolean().default(false),
  photoDataUrl: optionalTrimmedText(7_000_000),
  notes: optionalTrimmedText(1000),
});

export const recordBirthSchema = z.object({
  motherId: z.string().trim().min(1, 'Biological mother is required'),
  fatherId: optionalTrimmedText(100),
  breedingRecordId: optionalTrimmedText(100),
  pregnancyRecordId: optionalTrimmedText(100),
  kiddingDate: requiredDateSchema,
  kiddingTime: optionalTimeSchema,
  birthType: z
    .enum(['SINGLE', 'TWINS', 'TRIPLETS', 'QUADRUPLETS', 'OTHER'])
    .optional(),
  deliveryType: z.enum(['NORMAL', 'ASSISTED', 'CAESAREAN']).default('NORMAL'),
  assistanceProvided: optionalTrimmedText(500),
  vetInvolved: z.boolean().default(false),
  vetName: optionalTrimmedText(120),
  motherCondition: z.enum(MOTHER_CONDITIONS).default('GOOD'),
  motherPostDeliveryCheckDone: z.boolean().default(false),
  motherInsufficientMilk: z.boolean().default(false),
  postDeliveryNotes: optionalTrimmedText(1000),
  complications: optionalTrimmedText(1000),
  penName: optionalTrimmedText(100),
  notes: optionalTrimmedText(2000),
  kids: z
    .array(newbornEntrySchema)
    .min(1, 'At least one newborn kid record is required')
    .max(8, 'At most 8 kids per birth event'),
});

export const updateBirthPostDeliverySchema = z.object({
  motherCondition: z.enum(MOTHER_CONDITIONS).optional(),
  motherPostDeliveryCheckDone: z.boolean().optional(),
  motherInsufficientMilk: z.boolean().optional(),
  postDeliveryNotes: optionalTrimmedText(1000).optional(),
  complications: optionalTrimmedText(1000).optional(),
  vetInvolved: z.boolean().optional(),
  vetName: optionalTrimmedText(120).optional(),
});

export const updateNewbornKidSchema = z.object({
  healthCondition: z.enum(KID_HEALTH_CONDITIONS).optional(),
  requiresMonitoring: z.boolean().optional(),
  monitoringNotes: optionalTrimmedText(500).optional(),
  nursingStatus: z.enum(KID_NURSING_STATUSES).optional(),
  fosterMotherId: optionalTrimmedText(100).optional(),
  colostrumGiven: z.boolean().optional(),
  notes: optionalTrimmedText(1000).optional(),
});

export type RecordBirthInput = z.infer<typeof recordBirthSchema>;
export type UpdateBirthPostDeliveryInput = z.infer<
  typeof updateBirthPostDeliverySchema
>;
export type UpdateNewbornKidInput = z.infer<typeof updateNewbornKidSchema>;
