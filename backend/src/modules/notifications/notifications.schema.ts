import { z } from 'zod';

export const NOTIFICATION_ALERT_TYPES = [
  'EXPECTED_DELIVERY',
  'UPCOMING_VACCINATION',
  'UPCOMING_DEWORMING',
  'SCHEDULED_HEALTH_EXAM',
  'MISSED_TREATMENT_FOLLOWUP',
  'UNUSUAL_WEIGHT_LOSS',
  'SICK_GOAT',
  'PREGNANCY_COMPLICATION',
  'NEWBORN_MONITORING',
] as const;

export const NOTIFICATION_PRIORITIES = [
  'LOW',
  'MEDIUM',
  'HIGH',
  'URGENT',
] as const;

export const NOTIFICATION_STATUSES = ['ACTIVE', 'RESOLVED'] as const;

export const listNotificationsQuerySchema = z.object({
  status: z.enum(['ALL', ...NOTIFICATION_STATUSES]).optional().default('ALL'),
  readState: z.enum(['ALL', 'UNREAD', 'READ']).optional().default('ALL'),
  alertType: z
    .enum(['ALL', ...NOTIFICATION_ALERT_TYPES])
    .optional()
    .default('ALL'),
  priority: z
    .enum(['ALL', ...NOTIFICATION_PRIORITIES])
    .optional()
    .default('ALL'),
  respectPreferences: z
    .enum(['true', 'false'])
    .optional()
    .default('true')
    .transform((v) => v === 'true'),
});

export const updateNotificationPreferencesSchema = z.object({
  showOnDashboard: z.boolean().optional(),
  minPriority: z.enum(NOTIFICATION_PRIORITIES).optional(),
  deliveryLeadDays: z.coerce.number().int().min(1).max(60).optional(),
  vaccinationLeadDays: z.coerce.number().int().min(1).max(60).optional(),
  dewormingLeadDays: z.coerce.number().int().min(1).max(60).optional(),
  healthExamLeadDays: z.coerce.number().int().min(1).max(60).optional(),
  enableExpectedDelivery: z.boolean().optional(),
  enableUpcomingVaccination: z.boolean().optional(),
  enableUpcomingDeworming: z.boolean().optional(),
  enableScheduledHealthExam: z.boolean().optional(),
  enableMissedTreatmentFollowup: z.boolean().optional(),
  enableUnusualWeightLoss: z.boolean().optional(),
  enableSickGoat: z.boolean().optional(),
  enablePregnancyComplication: z.boolean().optional(),
  enableNewbornMonitoring: z.boolean().optional(),
});

export const resolveNotificationSchema = z.object({
  resolutionNotes: z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((v) => (v && v.length > 0 ? v : null)),
});

export type NotificationAlertTypeValue =
  (typeof NOTIFICATION_ALERT_TYPES)[number];
export type NotificationPriorityValue =
  (typeof NOTIFICATION_PRIORITIES)[number];
export type ListNotificationsQueryInput = z.infer<
  typeof listNotificationsQuerySchema
>;
export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;
export type ResolveNotificationInput = z.infer<typeof resolveNotificationSchema>;
