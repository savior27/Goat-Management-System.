import { z } from 'zod';

const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Breeding date is required')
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

export const safetyCheckSchema = z.object({
  doeId: z.string().trim().min(1, 'Female goat (doe) ID is required'),
  sireId: z.string().trim().min(1, 'Male goat (sire) ID is required'),
});

export const createBreedingSchema = z.object({
  doeId: z.string().trim().min(1, 'Female goat (doe) is required'),
  sireId: z
    .string()
    .trim()
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null)),
  sireExternalInfo: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null)),
  breedingMethod: z
    .enum(['NATURAL', 'ARTIFICIAL_INSEMINATION', 'SYNCHRONIZED'])
    .default('NATURAL'),
  breedingDate: requiredDateSchema,
  heatObservedAt: optionalDateSchema,
  notes: z
    .string()
    .trim()
    .max(1000)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null)),
  acknowledgeInbreedingRisk: z.boolean().default(false),
  riskOverrideReason: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type SafetyCheckInput = z.infer<typeof safetyCheckSchema>;
export type CreateBreedingInput = z.infer<typeof createBreedingSchema>;
