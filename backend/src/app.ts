import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';
import { healthRouter } from './modules/health/health.routes.js';
import { apiRouter } from './routes/index.js';
import { logger } from './utils/logger.js';
import { getUploadsRoot, readStoredUpload } from './utils/uploads.js';
import { asyncHandler } from './utils/asyncHandler.js';

export function createApp(router: express.Router = apiRouter) {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '8mb' }));
  if (env.UPLOAD_STORAGE === 'r2') {
    app.get(
      '/uploads/*path',
      asyncHandler(async (req, res) => {
        const pathSegments = req.params.path;
        const storageKey = Array.isArray(pathSegments)
          ? pathSegments.join('/')
          : String(pathSegments ?? '');
        const file = await readStoredUpload(storageKey);
        if (!file) {
          res.sendStatus(404);
          return;
        }
        res
          .type(file.contentType)
          .set('Cache-Control', 'public, max-age=31536000, immutable')
          .send(file.body);
      })
    );
  } else {
    app.use('/uploads', express.static(getUploadsRoot()));
  }

  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      logger.info('HTTP request completed', {
        method: req.method,
        path: req.originalUrl,
        statusCode: res.statusCode,
        durationMs: Date.now() - start,
      });
    });
    next();
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'Agaro Goat Farm Management System (AGFMS) API',
      version: '0.1.0',
      healthEndpoint: '/api/v1/health',
    });
  });

  app.use('/api/health', healthRouter);
  app.use('/api/v1', router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
