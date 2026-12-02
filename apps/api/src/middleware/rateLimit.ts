import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ErrorCode } from '@romeo/shared';
import { AppError } from '../lib/errors.js';
import { redis } from '../lib/redis.js';
import { getClientIp } from './auth.js';

interface RateLimitOptions {
  keyPrefix: string;
  windowSeconds: number;
  maxRequests: number;
  keyFn?: (req: Request) => string;
  message?: string;
}

const memoryBuckets = new Map<string, { count: number; resetAt: number }>();

export function resetMemoryRateLimiters(): void {
  memoryBuckets.clear();
}

export async function resetAllRateLimitersForTest(): Promise<void> {
  memoryBuckets.clear();
  try {
    if (redis.status === 'ready') {
      const keys = await redis.keys('rl:*');
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    }
  } catch {
    // ignore in tests
  }
}

async function incrementBucket(
  bucketKey: string,
  windowSeconds: number
): Promise<{ count: number; retryAfterSeconds: number }> {
  const now = Date.now();
  try {
    if (redis.status === 'ready') {
      const count = await redis.incr(bucketKey);
      if (count === 1) {
        await redis.expire(bucketKey, windowSeconds);
      }
      const ttl = await redis.ttl(bucketKey);
      return {
        count,
        retryAfterSeconds: ttl > 0 ? ttl : windowSeconds,
      };
    }
  } catch {
    // Fall back to in-memory counter if Redis is unavailable
  }

  const existing = memoryBuckets.get(bucketKey);
  if (!existing || existing.resetAt <= now) {
    memoryBuckets.set(bucketKey, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return { count: 1, retryAfterSeconds: windowSeconds };
  }

  existing.count += 1;
  return {
    count: existing.count,
    retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
  };
}

export function createRateLimiter(options: RateLimitOptions): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const subject = options.keyFn ? options.keyFn(req) : getClientIp(req);
      const bucketKey = `rl:${options.keyPrefix}:${subject}`;
      const { count, retryAfterSeconds } = await incrementBucket(
        bucketKey,
        options.windowSeconds
      );

      res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(Math.max(0, options.maxRequests - count)));

      if (count > options.maxRequests) {
        res.setHeader('Retry-After', String(retryAfterSeconds));
        next(
          new AppError(
            429,
            ErrorCode.RATE_LIMITED,
            options.message ?? 'Too many requests. Please try again later.'
          )
        );
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
