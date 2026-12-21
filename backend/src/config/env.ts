import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  UPLOAD_STORAGE: z.enum(['local', 'r2', 'cloudinary']).default('local'),

  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),

  R2_ENDPOINT: z.string().url().optional(),
  R2_BUCKET: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),

  DATABASE_URL: z
    .string()
    .min(1, 'DATABASE_URL is required')
    .refine(
      (url) => url.startsWith('postgresql://') || url.startsWith('postgres://'),
      'DATABASE_URL must be a valid PostgreSQL connection string'
    ),

  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long'),

  JWT_EXPIRES_IN: z.string().default('12h'),
}).superRefine((config, context) => {
  if (config.NODE_ENV === 'production') {
    const origins = config.CORS_ORIGIN.split(',').map((origin) => origin.trim());

    if (origins.some((origin) => origin === '*' || /localhost|127\.0\.0\.1/i.test(origin))) {
      context.addIssue({
        code: 'custom',
        path: ['CORS_ORIGIN'],
        message: 'Production CORS_ORIGIN must contain only explicit public origins',
      });
    }
  }

  if (config.UPLOAD_STORAGE === 'r2') {
    for (const key of [
      'R2_ENDPOINT',
      'R2_BUCKET',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
    ] as const) {
      if (!config[key]) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when UPLOAD_STORAGE=r2`,
        });
      }
    }
  }

  if (config.UPLOAD_STORAGE === 'cloudinary') {
    for (const key of [
      'CLOUDINARY_CLOUD_NAME',
      'CLOUDINARY_API_KEY',
      'CLOUDINARY_API_SECRET',
    ] as const) {
      if (!config[key]) {
        context.addIssue({
          code: 'custom',
          path: [key],
          message: `${key} is required when UPLOAD_STORAGE=cloudinary`,
        });
      }
    }
  }
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const formatted = parsed.error.issues
    .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('; ');
  throw new Error(`Invalid environment configuration: ${formatted}`);
}

export const env = parsed.data;

export function isDatabaseConfigured(): boolean {
  return (
    Boolean(env.DATABASE_URL) &&
    !env.DATABASE_URL.includes('YOUR_POSTGRES_PASSWORD') &&
    !env.DATABASE_URL.includes('CHANGE_ME')
  );
}