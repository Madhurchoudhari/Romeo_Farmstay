import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { NotificationService } from '../services/notification.service.js';
import { notificationOutboxQueue } from './index.js';

export const NOTIFICATION_JOB_NAME = 'process-notification-outbox';

export async function scheduleNotificationWorkerJob(): Promise<void> {
  await notificationOutboxQueue.upsertJobScheduler(
    NOTIFICATION_JOB_NAME,
    { every: 15_000 },
    { name: NOTIFICATION_JOB_NAME }
  );
}

export function startNotificationWorker(): Worker {
  const worker = new Worker(
    'notification-outbox',
    async () => {
      const res = await NotificationService.processOutboxBatch();
      if (res.sent > 0 || res.failed > 0) {
        logger.info(res, 'Processed notification outbox batch');
      }
    },
    { connection: { url: env.REDIS_URL } }
  );

  worker.on('failed', (_job, err) => {
    logger.error({ err: err.message }, 'Notification outbox worker failed');
  });

  return worker;
}
