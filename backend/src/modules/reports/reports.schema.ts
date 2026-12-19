import { z } from 'zod';

const optionalIsoDateSchema = z.preprocess(
  (v) => (v === '' || v === null || v === undefined ? undefined : v),
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
    .transform((val) => new Date(`${val}T00:00:00.000Z`))
    .optional()
);

const optionalQueryId = z.preprocess(
  (v) => (v === '' || v === null || v === undefined || v === 'ALL' ? undefined : v),
  z.string().trim().min(1).max(120).optional()
);

export const REPORT_KEYS = [
  'all',
  'totalHerdPopulation',
  'populationBySex',
  'populationByAge',
  'birthHistory',
  'deathHistory',
  'pregnancyHistory',
  'pregnancyLosses',
  'motherReproductivePerformance',
  'kidSurvivalRate',
  'vaccinationHistory',
  'diseaseHistory',
  'weightDevelopment',
  'feedingExpenses',
  'monthlyExpenses',
  'annualFinancialPerformance',
] as const;

export const reportsQuerySchema = z
  .object({
    startDate: optionalIsoDateSchema,
    endDate: optionalIsoDateSchema,
    goatId: optionalQueryId,
  })
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      data.startDate.getTime() <= data.endDate.getTime(),
    {
      message: 'Start date must be on or before end date',
      path: ['endDate'],
    }
  );

export const exportReportsQuerySchema = z
  .object({
    format: z.enum(['pdf', 'excel', 'xlsx']).default('pdf'),
    reportKey: z.enum(REPORT_KEYS).default('all'),
    startDate: optionalIsoDateSchema,
    endDate: optionalIsoDateSchema,
    goatId: optionalQueryId,
  })
  .refine(
    (data) =>
      !data.startDate ||
      !data.endDate ||
      data.startDate.getTime() <= data.endDate.getTime(),
    {
      message: 'Start date must be on or before end date',
      path: ['endDate'],
    }
  );

export type ReportsQueryInput = z.infer<typeof reportsQuerySchema>;
export type ExportReportsQueryInput = z.infer<typeof exportReportsQuerySchema>;
export type ReportKey = (typeof REPORT_KEYS)[number];
