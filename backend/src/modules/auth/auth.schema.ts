import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Provide a valid email address').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').toLowerCase(),
  phone: z.string().trim().min(7).max(20).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['ADMIN', 'MANAGER', 'VETERINARIAN', 'ATTENDANT']).default('ATTENDANT'),
  preferredLang: z.enum(['EN', 'AM']).default('EN'),
});

export const updateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const sessionIdParamSchema = z.object({
  sessionId: z.string().trim().min(1, 'Session ID is required'),
});

export const userIdParamSchema = z.object({
  userId: z.string().trim().min(1, 'User ID is required'),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserStatusInput = z.infer<typeof updateUserStatusSchema>;
