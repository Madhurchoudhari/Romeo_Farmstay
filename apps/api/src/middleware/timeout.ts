import type { NextFunction, Request, Response } from 'express';
import { ErrorCode } from '@romeo/shared';
import { env } from '../config/env.js';
import { recordHttpRequest } from '../lib/metrics.js';

export function observabilityMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = performance.now();

  const timer = setTimeout(() => {
    if (!res.headersSent) {
      res.status(504).json({
        error: {
          code: ErrorCode.INTERNAL_ERROR,
          message: 'Request timed out',
          correlationId: req.correlationId ?? 'unknown',
        },
      });
    }
  }, env.REQUEST_TIMEOUT_MS);

  res.on('finish', () => {
    clearTimeout(timer);
    recordHttpRequest(res.statusCode, performance.now() - start);
  });

  res.on('close', () => {
    clearTimeout(timer);
  });

  next();
}
