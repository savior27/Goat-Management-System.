import { Router } from 'express';
import { isDatabaseConfigured } from '../../config/env.js';
import { prisma } from '../../config/prisma.js';
import {
  authenticate,
  authorize,
  requirePermission,
} from '../../middleware/auth.middleware.js';
import { validateRequest } from '../../middleware/validate.middleware.js';
import { AppError } from '../../utils/appError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { updateFarmSettingSchema } from './settings.schema.js';

export const settingsRouter = Router();

const DEFAULT_FARM_SETTINGS = {
  id: 'primary',
  farmName: 'Agaro Highland Goat Farm',
  farmNameAm: 'የአጋሮ የፍየል እርባታ',
  location: 'Agaro, Jimma Zone, Oromia, Ethiopia',
  timezone: 'Africa/Addis_Ababa',
  currency: 'ETB',
  weightUnit: 'KG',
  defaultLanguage: 'EN' as const,
};

settingsRouter.get(
  '/farm',
  asyncHandler(async (_req, res) => {
    if (!isDatabaseConfigured()) {
      res.status(200).json({
        source: 'defaults',
        settings: DEFAULT_FARM_SETTINGS,
      });
      return;
    }

    try {
      const existing = await prisma.farmSetting.findUnique({
        where: { id: 'primary' },
      });
      res.status(200).json({
        source: existing ? 'database' : 'defaults',
        settings: existing ?? DEFAULT_FARM_SETTINGS,
      });
    } catch {
      res.status(200).json({
        source: 'defaults',
        settings: DEFAULT_FARM_SETTINGS,
      });
    }
  })
);

settingsRouter.put(
  '/farm',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  requirePermission('settings:write'),
  validateRequest({ body: updateFarmSettingSchema }),
  asyncHandler(async (req, res) => {
    if (!isDatabaseConfigured()) {
      throw new AppError(
        'PostgreSQL credentials are not configured yet',
        503,
        'DATABASE_UNCONFIGURED'
      );
    }

    const updated = await prisma.farmSetting.upsert({
      where: { id: 'primary' },
      update: req.body,
      create: {
        id: 'primary',
        ...req.body,
      },
    });

    res.status(200).json({
      source: 'database',
      settings: updated,
    });
  })
);
