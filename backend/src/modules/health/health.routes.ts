import { Router } from 'express';
import { env } from '../../config/env.js';
import { checkDatabaseHealth } from '../../config/prisma.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export const healthRouter = Router();

healthRouter.get(
  '/',
  asyncHandler(async (_req, res) => {
    const database = await checkDatabaseHealth();
    const isConnected = database.status === 'connected';
    res.status(200).json({
      status: isConnected ? 'ok' : 'degraded',
      service: 'agfms-backend',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      environment: env.NODE_ENV,
      backend: {
        status: 'up',
        port: env.PORT,
        uptimeSeconds: Math.round(process.uptime()),
      },
      database,
      application: {
        name: 'Agaro Goat Farm Management System (AGFMS)',
        status: isConnected ? 'operational' : 'degraded',
        version: '0.1.0',
      },
    });
  })
);
