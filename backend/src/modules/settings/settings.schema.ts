import { z } from 'zod';

export const updateFarmSettingSchema = z.object({
  farmName: z.string().trim().min(3).max(120),
  farmNameAm: z.string().trim().min(2).max(120),
  location: z.string().trim().min(3).max(200),
  defaultLanguage: z.enum(['EN', 'AM']),
});
