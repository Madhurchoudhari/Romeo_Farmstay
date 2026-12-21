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

async function startWorkers() {
  await prisma.$connect();
  await redis.connect();

  await Promise.all([
    scheduleHoldExpiryJob(),
    scheduleNotificationWorkerJob(),
    scheduleReconciliationJob(),
  ]);

  const workers = [
    startHoldExpiryWorker(),
    startNotificationWorker(),
    startWebhookWorker(),
    startReconciliationWorker(),
  ];

  logger.info('Roamio Farmstay standalone worker process started');

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ signal }, 'Shutting down workers gracefully...');
    await Promise.all(workers.map((w) => w.close()));
    await prisma.$disconnect();
    redis.disconnect();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startWorkers().catch((err: unknown) => {
  logger.error({ err: err instanceof Error ? err.message : String(err) }, 'Worker startup error');
  process.exit(1);
});
