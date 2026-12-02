import { Queue, Worker } from 'bullmq';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import { ReconciliationService } from '../services/reconciliation.service.js';
import { WebhookService } from '../services/webhook.service.js';

export const webhookDlq = new Queue('webhook-dlq', { connection: { url: env.REDIS_URL } });
export const reconciliationQueue = new Queue('payment-reconciliation', {
  connection: { url: env.REDIS_URL },
});

export function startWebhookWorker(): Worker {
  const worker = new Worker<{ webhookEventId: string }>(
    'webhook-process',
    async (job) => {
      await WebhookService.processWebhookEvent(job.data.webhookEventId);
    },
    { connection: { url: env.REDIS_URL } }
  );

  worker.on('failed', (job, err) => {
    logger.error(
      { jobId: job?.id, err: err.message },
      'Webhook worker failed processing event'
    );
    if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
      void webhookDlq.add('dead-webhook', job.data);
    }
  });

  return worker;
}

export async function scheduleReconciliationJob(): Promise<void> {
  await reconciliationQueue.upsertJobScheduler(
    'reconcile-stale-payments',
    { every: 300_000 },
    { name: 'reconcile-stale-payments' }
  );
}

export function startReconciliationWorker(): Worker {
  const worker = new Worker(
    'payment-reconciliation',
    async () => {
      const res = await ReconciliationService.runReconciliation();
      if (res.reconciledOrders > 0 || res.expiredBookings > 0) {
        logger.info(res, 'Payment reconciliation completed');
      }
    },
    { connection: { url: env.REDIS_URL } }
  );

  worker.on('failed', (_job, err) => {
    logger.error({ err: err.message }, 'Reconciliation worker failed');
  });

  return worker;
}
