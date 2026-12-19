import { z } from 'zod';

export const TRANSACTION_TYPES = ['INCOME', 'EXPENSE'] as const;

export const INCOME_CATEGORIES = [
  'GOAT_SALE',
  'KID_SALE',
  'MILK_SALE',
  'MANURE_SALE',
  'OTHER',
] as const;

export const EXPENSE_CATEGORIES = [
  'GOAT_PURCHASE',
  'FEED',
  'MEDICINE',
  'VACCINE',
  'VETERINARY',
  'DEWORMER',
  'CONSTRUCTION',
  'INFRASTRUCTURE',
  'EQUIPMENT',
  'LABOR',
  'TRANSPORT',
  'OTHER',
] as const;

export const ALL_TRANSACTION_CATEGORIES = [
  'GOAT_SALE',
  'KID_SALE',
  'MILK_SALE',
  'MANURE_SALE',
  'GOAT_PURCHASE',
  'FEED',
  'MEDICINE',
  'VACCINE',
  'VETERINARY',
  'DEWORMER',
  'CONSTRUCTION',
  'INFRASTRUCTURE',
  'EQUIPMENT',
  'LABOR',
  'TRANSPORT',
  'OTHER',
] as const;

export const PAYMENT_METHODS = [
  'CASH',
  'BANK_TRANSFER',
  'MOBILE_MONEY',
  'CREDIT',
  'OTHER',
] as const;

export const FINANCIAL_CLASSIFICATIONS = [
  'OPERATING_INCOME',
  'CASH_EXPENSE',
  'INVESTMENT',
] as const;

const requiredDateSchema = z
  .string()
  .trim()
  .min(1, 'Transaction date is required')
  .transform((val, ctx) => {
    const date = new Date(val.includes('T') ? val : `${val}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime())) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid transaction date',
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

export const createTransactionSchema = z
  .object({
    transactionDate: requiredDateSchema,
    type: z.enum(TRANSACTION_TYPES),
    category: z.enum(ALL_TRANSACTION_CATEGORIES),
    classification: z.enum(FINANCIAL_CLASSIFICATIONS).optional(),
    amountEtb: z.coerce
      .number()
      .positive('Amount must be greater than zero')
      .max(100_000_000, 'Amount exceeds maximum limit'),
    currency: z.string().trim().min(3).max(5).default('ETB'),
    paymentMethod: z.enum(PAYMENT_METHODS).default('CASH'),
    referenceNumber: optionalTrimmedText(100),
    counterparty: optionalTrimmedText(150),
    goatId: optionalTrimmedText(100),
    treatmentId: optionalTrimmedText(100),
    vaccinationId: optionalTrimmedText(100),
    dewormingId: optionalTrimmedText(100),
    feedingRecordId: optionalTrimmedText(100),
    description: z
      .string()
      .trim()
      .min(2, 'Description is required')
      .max(300),
    notes: optionalTrimmedText(1000),
    idempotencyKey: optionalTrimmedText(120),
    receiptDataUrl: optionalTrimmedText(8_000_000),
    receiptFileName: optionalTrimmedText(150),
  })
  .superRefine((data, ctx) => {
    if (
      data.type === 'INCOME' &&
      !(INCOME_CATEGORIES as readonly string[]).includes(data.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Category ${data.category} is not valid for INCOME transactions`,
        path: ['category'],
      });
    }
    if (
      data.type === 'EXPENSE' &&
      !(EXPENSE_CATEGORIES as readonly string[]).includes(data.category)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Category ${data.category} is not valid for EXPENSE transactions`,
        path: ['category'],
      });
    }
    if (
      data.type === 'INCOME' &&
      data.classification &&
      data.classification !== 'OPERATING_INCOME'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'INCOME transactions must use OPERATING_INCOME classification',
        path: ['classification'],
      });
    }
    if (
      data.type === 'EXPENSE' &&
      data.classification === 'OPERATING_INCOME'
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'EXPENSE transactions cannot use OPERATING_INCOME classification',
        path: ['classification'],
      });
    }
  });

export const attachReceiptSchema = z.object({
  receiptDataUrl: z
    .string()
    .trim()
    .min(20, 'Receipt image or PDF file is required')
    .max(8_000_000),
  receiptFileName: optionalTrimmedText(150),
});

export const updateGoatValuationSchema = z.object({
  estimatedValueEtb: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? null : Number(v)),
    z.number().nonnegative('Estimated value cannot be negative').max(1_000_000).nullable()
  ),
});

const optionalQueryString = (schema: z.ZodType<string>) =>
  z.preprocess((v) => (v === '' || v === null ? undefined : v), schema.optional());

export const financeQuerySchema = z.object({
  search: optionalQueryString(z.string().trim().max(150)),
  type: z.enum(['ALL', ...TRANSACTION_TYPES]).optional().default('ALL'),
  category: z
    .enum(['ALL', ...ALL_TRANSACTION_CATEGORIES])
    .optional()
    .default('ALL'),
  classification: z
    .enum(['ALL', ...FINANCIAL_CLASSIFICATIONS])
    .optional()
    .default('ALL'),
  paymentMethod: z.enum(['ALL', ...PAYMENT_METHODS]).optional().default('ALL'),
  year: optionalQueryString(z.string().regex(/^\d{4}$/)),
  month: optionalQueryString(z.string().regex(/^\d{4}-\d{2}$/)),
  hasReceipt: z.enum(['ALL', 'YES', 'NO']).optional().default('ALL'),
  liveWeightRateEtbPerKg: z.preprocess(
    (v) => (v === '' || v === undefined || v === null ? 220 : v),
    z.coerce.number().positive().max(10_000).default(220)
  ),
});

export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type AttachReceiptInput = z.infer<typeof attachReceiptSchema>;
export type UpdateGoatValuationInput = z.infer<typeof updateGoatValuationSchema>;
export type FinanceQueryInput = z.infer<typeof financeQuerySchema>;
