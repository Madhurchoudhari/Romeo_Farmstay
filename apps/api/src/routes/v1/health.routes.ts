import { Router } from 'express';
import { env } from '../../config/env.js';
import { getMetricsSnapshot } from '../../lib/metrics.js';
import { prisma } from '../../lib/prisma.js';
import { redis } from '../../lib/redis.js';
import { webhookDlq } from '../../queues/reconciliation.worker.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({
      status: 'ok',
      service: 'romeo-farmstay-api',
      timestamp: new Date().toISOString(),
    });
  } catch {
    res.status(503).json({
      status: 'degraded',
      service: 'romeo-farmstay-api',
      timestamp: new Date().toISOString(),
    });
  }
});

healthRouter.get('/ready', async (_req, res) => {
  let dbOk = false;
  let redisOk = false;

  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }

  try {
    if (redis.status === 'ready') {
      await redis.ping();
      redisOk = true;
    }
  } catch {
    redisOk = false;
  }

  const ready = dbOk && (env.NODE_ENV !== 'production' || redisOk);
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    checks: {
      database: dbOk ? 'up' : 'down',
      redis: redisOk ? 'up' : 'down',
    },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/metrics', async (_req, res) => {
  let webhookDlqWaiting = 0;
  try {
    if (redis.status === 'ready') {
      webhookDlqWaiting = await webhookDlq.getWaitingCount();
    }
  } catch {
    webhookDlqWaiting = -1;
  }

  res.status(200).json({
    service: 'romeo-farmstay-api',
    timestamp: new Date().toISOString(),
    ...getMetricsSnapshot(),
    queues: {
      webhookDlqWaiting,
    },
  });
});
