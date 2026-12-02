import { Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { HoldService } from '../services/hold.service.js';
import { holdExpiryQueue } from './index.js';

export const HOLD_EXPIRY_JOB_NAME = 'expire-stale-holds';

export async function scheduleHoldExpiryJob(): Promise<void> {
  await holdExpiryQueue.upsertJobScheduler(
    HOLD_EXPIRY_JOB_NAME,
    { every: 60_000 },
    { name: HOLD_EXPIRY_JOB_NAME }
  );
}

export function startHoldExpiryWorker(): Worker {
  const worker = new Worker(
    'hold-expiry',
    async () => {
      const expiredCount = await HoldService.expireStaleHolds();
      if (expiredCount > 0) {
        logger.info({ expiredCount }, 'Expired stale inventory holds');
      }
    },
    { connection: { url: env.REDIS_URL } }
  );

  worker.on('failed', (_job, err) => {
    logger.error({ err: err.message }, 'Hold expiry worker job failed');
  });

  return worker;
}
