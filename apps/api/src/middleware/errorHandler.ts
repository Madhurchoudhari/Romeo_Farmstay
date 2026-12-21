import type { NextFunction, Request, Response } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { ErrorCode } from '@romeo/shared';
import { AppError } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { reportException } from '../lib/sentry.js';
import { SupportService } from '../services/support.service.js';

export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const correlationId = req.correlationId ?? 'unknown';

  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        correlationId,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: 'Validation failed',
        details: err.flatten().fieldErrors,
        correlationId,
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: {
          code: ErrorCode.CONFLICT,
          message: 'A record with the same unique value already exists',
          correlationId,
        },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: {
          code: ErrorCode.NOT_FOUND,
          message: 'Requested record was not found',
          correlationId,
        },
      });
      return;
    }
    // PostgreSQL exclusion_violation (23P01) surfaced through Prisma raw/query errors
    if (err.code === 'P2004' || err.message.includes('23P01') || err.message.includes('exclusion constraint')) {
      res.status(409).json({
        error: {
          code: ErrorCode.DATE_CONFLICT,
          message: 'Selected dates overlap with an existing booking or active hold',
          correlationId,
        },
      });
      return;
    }
  }

  logger.error(
    {
      correlationId,
      err: err instanceof Error ? { name: err.name, message: err.message } : String(err),
    },
    'Unhandled request error'
  );
  void reportException(err, { correlationId, route: req.originalUrl });
  void SupportService.logError({
    correlationId,
    method: req.method,
    path: req.originalUrl,
    statusCode: 500,
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
    userId: req.auth?.userId,
  });

  res.status(500).json({
    error: {
      code: ErrorCode.INTERNAL_ERROR,
      message: 'An unexpected error occurred',
      correlationId,
    },
  });
}
