import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { scheduleHoldExpiryJob, startHoldExpiryWorker } from './queues/holdExpiry.worker.js';
import {
  scheduleNotificationWorkerJob,
  startNotificationWorker,
} from './queues/notification.worker.js';
import {
  scheduleReconciliationJob,
  startReconciliationWorker,
  startWebhookWorker,
} from './queues/reconciliation.worker.js';

async function start() {
  await prisma.$connect();
  const workers: Array<{ close: () => Promise<void> }> = [];
  try {
    await redis.connect();
    await Promise.all([
      scheduleHoldExpiryJob(),
      scheduleNotificationWorkerJob(),
      scheduleReconciliationJob(),
    ]);
    workers.push(
      startHoldExpiryWorker(),
      startNotificationWorker(),
      startWebhookWorker(),
      startReconciliationWorker()
    );
  } catch (err) {
    logger.warn(
      { err: err instanceof Error ? err.message : String(err) },
      'Redis unavailable at startup; continuing with degraded queue/OTP fallback'
    );
  }

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'Romeo Farmstay API listening');
  });

  const shutdown = () => {
    logger.info('Shutting down gracefully...');
    server.close(() => {
      void Promise.all([
        prisma.$disconnect(),
        ...workers.map((w) => w.close()),
      ]).then(() => {
        redis.disconnect();
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err: unknown) => {
  logger.error({ err: err instanceof Error ? err.message : String(err) }, 'Fatal startup error');
  process.exit(1);
});
