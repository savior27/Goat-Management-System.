import { z } from 'zod';

export const FEED_TYPES = [
  'GREEN_GRASS',
  'TREE_LEAVES',
  'HAY',
  'CONCENTRATES',
  'MINERAL_SUPPLEMENTS',
  'CLEAN_WATER',
  'OTHER',
] as const;

export const FEED_UNITS = [
  'KG',
  'G',
  'LITERS',
  'BALES',
  'BUNDLES',
  'BUCKETS',
  'SCOOPS',
] as const;

export const WEIGHT_METHODS = [
  'DIGITAL_SCALE',
  'SPRING_SCALE',
  'HEART_GIRTH_TAPE',
  'ESTIMATED',
] as const;

export const WEIGHT_SCHEDULES = [
  'INITIAL',
  'WEEKLY',
  'MONTHLY',
  'ROUTINE',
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

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null));

const optionalNonNegNumber = z.preprocess(
  (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
  z.number().nonnegative().max(1_000_000).nullable()
);

const optionalDecimalRange = (minVal: number, maxVal: number) =>
  z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
    z.number().min(minVal).max(maxVal).nullable()
  );

export const createFeedingSchema = z
  .object({
    goatId: optionalTrimmedText(100),
    penGroup: optionalTrimmedText(100),
    feedingDate: requiredDateSchema,
    feedType: z.string().trim().min(2, 'Feed type is required').max(100),
    forageSource: optionalTrimmedText(150),
    concentrateType: optionalTrimmedText(150),
    quantity: z.coerce
      .number()
      .positive('Quantity must be greater than zero')
      .max(100_000),
    unit: z.enum(FEED_UNITS).default('KG'),
    estimatedCostEtb: optionalNonNegNumber,
    notes: optionalTrimmedText(1000),
  })
  .refine(
    (data) => Boolean(data.goatId || data.penGroup),
    {
      message: 'Select either an individual goat or a pen / group receiving feed',
      path: ['penGroup'],
    }
  );

export const createWeightSchema = z.object({
  goatId: z.string().trim().min(1, 'Individual goat is required'),
  measuredAt: requiredDateSchema,
  weightKg: z.coerce
    .number()
    .positive('Weight must be greater than zero')
    .max(250, 'Enter weight in kilograms (max 250 kg)'),
  bodyConditionScore: optionalDecimalRange(1, 5),
  measurementMethod: z.enum(WEIGHT_METHODS).default('DIGITAL_SCALE'),
  measurementSchedule: z.enum(WEIGHT_SCHEDULES).default('ROUTINE'),
  setAsInitialWeight: z.boolean().optional().default(false),
  notes: optionalTrimmedText(1000),
});

export type CreateFeedingInput = z.infer<typeof createFeedingSchema>;
export type CreateWeightInput = z.infer<typeof createWeightSchema>;
