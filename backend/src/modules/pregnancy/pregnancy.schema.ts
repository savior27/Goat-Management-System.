import { z } from 'zod';

const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Examination date is required')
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

const optionalInt = (minVal: number, maxVal: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
    z.number().int().min(minVal).max(maxVal).nullable()
  );

export const pregnancyIdParamSchema = z.object({
  id: z.string().trim().min(1),
});

export const createPregnancySchema = z.object({
  goatId: z.string().trim().min(1, 'Female goat (doe) is required'),
  breedingRecordId: optionalTrimmedText(100),
  checkDate: requiredDateSchema,
  confirmationMethod: z
    .enum(['ULTRASOUND', 'PALPATION', 'BLOOD_TEST', 'OBSERVATION', 'UNKNOWN'])
    .default('OBSERVATION'),
  status: z
    .enum(['SUSPECTED', 'CONFIRMED', 'NOT_PREGNANT', 'MISCARRIED', 'COMPLETED'])
    .default('SUSPECTED'),
  estimatedFetusCount: optionalInt(0, 8),
  expectedKiddingDate: optionalDateSchema,
  isVetExam: z.boolean().default(false),
  examinerName: optionalTrimmedText(120),
  complicationsObserved: z.boolean().default(false),
  complicationNotes: optionalTrimmedText(1000),
  dueDateAdjustedReason: optionalTrimmedText(500),
  notes: optionalTrimmedText(2000),
});

export const updatePregnancySchema = z.object({
  checkDate: optionalDateSchema,
  confirmationMethod: z
    .enum(['ULTRASOUND', 'PALPATION', 'BLOOD_TEST', 'OBSERVATION', 'UNKNOWN'])
    .optional(),
  status: z
    .enum(['SUSPECTED', 'CONFIRMED', 'NOT_PREGNANT', 'MISCARRIED', 'COMPLETED'])
    .optional(),
  estimatedFetusCount: optionalInt(0, 8).optional(),
  expectedKiddingDate: optionalDateSchema,
  isVetExam: z.boolean().optional(),
  examinerName: optionalTrimmedText(120),
  complicationsObserved: z.boolean().optional(),
  complicationNotes: optionalTrimmedText(1000),
  dueDateAdjustedReason: optionalTrimmedText(500),
  notes: optionalTrimmedText(2000),
});

export type CreatePregnancyInput = z.infer<typeof createPregnancySchema>;
export type UpdatePregnancyInput = z.infer<typeof updatePregnancySchema>;
