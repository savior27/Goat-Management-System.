import { z } from 'zod';

const optionalDateSchema = z
  .union([z.string().trim().min(1), z.literal('')])
  .nullish()
  .transform((val) => {
    if (!val) return null;
    const date = new Date(val.includes('T') ? val : `${val}T00:00:00.000Z`);
    return Number.isNaN(date.getTime()) ? null : date;
  });

const optionalNumberSchema = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((val, ctx) => {
    if (val === null || val === undefined || val === '') return null;
    const num = typeof val === 'number' ? val : Number(val);
    if (!Number.isFinite(num) || num < 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Must be a valid non-negative number',
      });
      return z.NEVER;
    }
    return num;
  });

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null));

const patchOptionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .nullish()
    .transform((v) =>
      v === undefined ? undefined : v && v.length > 0 ? v : null
    );

export const goatIdParamSchema = z.object({
  id: z.string().trim().min(1, 'Goat ID is required'),
});

export const listGoatsQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z
    .enum([
      'ALL',
      'ACTIVE',
      'PREGNANT',
      'LACTATING',
      'SICK',
      'QUARANTINE',
      'SOLD',
      'DECEASED',
      'MISSING',
      'CULLED',
    ])
    .default('ALL'),
  sex: z.enum(['ALL', 'FEMALE', 'MALE', 'CASTRATED', 'UNKNOWN']).default('ALL'),
  breed: z.string().trim().max(100).optional(),
  penName: z.string().trim().max(100).optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  sortBy: z
    .enum([
      'tagNumber',
      'name',
      'dateOfBirth',
      'breed',
      'status',
      'currentWeight',
      'createdAt',
    ])
    .default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(12),
});

export const createGoatSchema = z.object({
  name: optionalTrimmedText(120),
  sex: z.enum(['FEMALE', 'MALE', 'CASTRATED', 'UNKNOWN']).default('UNKNOWN'),
  breed: z
    .string()
    .trim()
    .min(1, 'Breed is required (use Unknown if unsure)')
    .max(120)
    .default('Unknown'),
  dateOfBirth: optionalDateSchema,
  isBirthDateEstimated: z.boolean().default(false),
  acquisitionDate: optionalDateSchema,
  acquisitionSource: z
    .enum([
      'BORN_ON_FARM',
      'PURCHASED',
      'GIFT',
      'EXCHANGE',
      'GOVERNMENT_PROGRAM',
      'UNKNOWN',
    ])
    .default('BORN_ON_FARM'),
  acquisitionSourceDetail: optionalTrimmedText(200),
  acquisitionPriceEtb: optionalNumberSchema,
  initialWeightKg: optionalNumberSchema,
  status: z
    .enum([
      'ACTIVE',
      'PREGNANT',
      'LACTATING',
      'SICK',
      'QUARANTINE',
      'SOLD',
      'DECEASED',
      'MISSING',
      'CULLED',
    ])
    .default('ACTIVE'),
  penName: optionalTrimmedText(100),
  motherId: optionalTrimmedText(100),
  fatherId: optionalTrimmedText(100),
  primaryPhotoDataUrl: optionalTrimmedText(7_000_000),
  notes: optionalTrimmedText(2000),
});

export const updateGoatSchema = z.object({
  name: patchOptionalTrimmedText(120),
  sex: z.enum(['FEMALE', 'MALE', 'CASTRATED', 'UNKNOWN']).optional(),
  breed: z.string().trim().min(1).max(120).optional(),
  dateOfBirth: optionalDateSchema.optional(),
  isBirthDateEstimated: z.boolean().optional(),
  acquisitionDate: optionalDateSchema.optional(),
  acquisitionSource: z
    .enum([
      'BORN_ON_FARM',
      'PURCHASED',
      'GIFT',
      'EXCHANGE',
      'GOVERNMENT_PROGRAM',
      'UNKNOWN',
    ])
    .optional(),
  acquisitionSourceDetail: patchOptionalTrimmedText(200),
  acquisitionPriceEtb: optionalNumberSchema.optional(),
  initialWeightKg: optionalNumberSchema.optional(),
  status: z
    .enum([
      'ACTIVE',
      'PREGNANT',
      'LACTATING',
      'SICK',
      'QUARANTINE',
      'SOLD',
      'DECEASED',
      'MISSING',
      'CULLED',
    ])
    .optional(),
  penName: patchOptionalTrimmedText(100),
  motherId: patchOptionalTrimmedText(100),
  fatherId: patchOptionalTrimmedText(100),
  notes: patchOptionalTrimmedText(2000),
});

export const uploadGoatPhotoSchema = z
  .object({
    dataUrl: z.string().trim().max(7_000_000).optional(),
    photoUrl: z.string().trim().max(500).optional(),
    caption: optionalTrimmedText(200),
    isPrimary: z.boolean().default(false),
    takenAt: optionalDateSchema,
  })
  .refine((data) => Boolean(data.dataUrl || data.photoUrl), {
    message: 'Provide either an uploaded image file (dataUrl) or a photoUrl',
  });

export const goatPhotoParamSchema = z.object({
  id: z.string().trim().min(1),
  photoId: z.string().trim().min(1),
});

export const replaceGoatPhotoSchema = z
  .object({
    dataUrl: z.string().trim().max(7_000_000).optional(),
    photoUrl: z.string().trim().max(500).optional(),
    caption: optionalTrimmedText(200),
    isPrimary: z.boolean().optional(),
    takenAt: optionalDateSchema,
  })
  .refine((data) => Boolean(data.dataUrl || data.photoUrl), {
    message: 'Provide a replacement image file (dataUrl) or photoUrl',
  });

export const assignFosterMotherSchema = z.object({
  fosterMotherId: optionalTrimmedText(100),
});

const newbornKidItemSchema = z.object({
  name: optionalTrimmedText(120),
  sex: z.enum(['FEMALE', 'MALE', 'UNKNOWN']).default('UNKNOWN'),
  breed: optionalTrimmedText(120),
  birthWeightKg: optionalNumberSchema,
  birthStatus: z.enum(['ALIVE', 'STILLBORN', 'DIED_NEONATAL']).default('ALIVE'),
  colostrumGiven: z.boolean().default(false),
  photoDataUrl: optionalTrimmedText(7_000_000),
  notes: optionalTrimmedText(1000),
});

export const registerNewbornKidSchema = z.object({
  motherId: z.string().trim().min(1, 'Biological mother is required'),
  fatherId: optionalTrimmedText(100),
  fosterMotherId: optionalTrimmedText(100),
  birthDate: z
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
    }),
  birthType: z
    .enum(['SINGLE', 'TWINS', 'TRIPLETS', 'QUADRUPLETS', 'OTHER'])
    .optional(),
  deliveryType: z.enum(['NORMAL', 'ASSISTED', 'CAESAREAN']).default('NORMAL'),
  penName: optionalTrimmedText(100),
  notes: optionalTrimmedText(2000),
  kids: z
    .array(newbornKidItemSchema)
    .min(1, 'At least one kid entry is required')
    .max(6, 'At most 6 kids per birth event'),
});

export type ListGoatsQuery = z.infer<typeof listGoatsQuerySchema>;
export type CreateGoatInput = z.infer<typeof createGoatSchema>;
export type UpdateGoatInput = z.infer<typeof updateGoatSchema>;
export type UploadGoatPhotoInput = z.infer<typeof uploadGoatPhotoSchema>;
export type ReplaceGoatPhotoInput = z.infer<typeof replaceGoatPhotoSchema>;
export type AssignFosterMotherInput = z.infer<typeof assignFosterMotherSchema>;
export type RegisterNewbornKidInput = z.infer<typeof registerNewbornKidSchema>;
