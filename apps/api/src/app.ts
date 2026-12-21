import cors from 'cors';
import express from 'express';
import path from 'node:path';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { ErrorCode } from '@romeo/shared';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { correlationIdMiddleware } from './middleware/correlationId.js';
import { errorHandler } from './middleware/errorHandler.js';
import { observabilityMiddleware } from './middleware/timeout.js';
import { adminRouter } from './routes/v1/admin.routes.js';
import { authRouter } from './routes/v1/auth.routes.js';
import { chatRouter } from './routes/v1/chat.routes.js';
import { customerRouter } from './routes/v1/customer.routes.js';
import { healthRouter } from './routes/v1/health.routes.js';
import { publicRouter } from './routes/v1/public.routes.js';
import {
  adminSettlementRouter,
  superadminSettlementRouter,
} from './routes/v1/settlement.routes.js';
import { superadminRouter } from './routes/v1/superadmin.routes.js';
import { webhooksRouter } from './routes/v1/webhooks.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'none'"],
          formAction: ["'none'"],
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
      hsts: env.NODE_ENV === 'production' ? { maxAge: 31536000, includeSubDomains: true } : false,
    })
  );
  app.use(
    cors({
      origin: env.CORS_ORIGINS.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(correlationIdMiddleware);
  app.use(observabilityMiddleware);
  // Mount webhook router before express.json() so raw request body is preserved for HMAC signature verification
  app.use('/api/v1/webhooks', webhooksRouter);
  app.use(express.json({ limit: '1mb' }));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'uploads')));
  app.use(
    pinoHttp({
      logger,
      genReqId: (req) => req.correlationId ?? 'unknown',
    })
  );

  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'romeo-farmstay-api',
      version: 'v1',
      health: '/api/v1/health',
    });
  });

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/superadmin/settlements', superadminSettlementRouter);
  app.use('/api/v1/superadmin', superadminRouter);
  app.use('/api/v1/admin/settlements', adminSettlementRouter);
  app.use('/api/v1/admin/chat', chatRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/customer', customerRouter);

  app.use((req, res) => {
    res.status(404).json({
      error: {
        code: ErrorCode.NOT_FOUND,
        message: `Route ${req.method} ${req.originalUrl} not found`,
        correlationId: req.correlationId ?? 'unknown',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
