import { Queue } from 'bullmq';
import { env } from '../src/config/env.js';
import { redis } from '../src/lib/redis.js';

const QUEUE_NAMES = ['webhook-dlq', 'hold-expiry', 'notification-dispatch', 'payment-reconciliation'];

async function main() {
  const action = process.argv[2] ?? 'list';
  await redis.connect();

  const queues = QUEUE_NAMES.map((name) => new Queue(name, { connection: { url: env.REDIS_URL } }));

  if (action === 'list') {
    for (const q of queues) {
      const [waiting, failed, delayed] = await Promise.all([
        q.getWaitingCount(),
        q.getFailedCount(),
        q.getDelayedCount(),
      ]);
      console.log(`${q.name}: waiting=${waiting} failed=${failed} delayed=${delayed}`);
    }
  } else if (action === 'replay-webhook-dlq') {
    const dlq = queues[0];
    const targetQueue = new Queue('webhook-process', { connection: { url: env.REDIS_URL } });
    if (dlq) {
      const jobs = await dlq.getWaiting(0, 50);
      for (const job of jobs) {
        await targetQueue.add('process-webhook', job.data);
        await job.remove();
      }
      console.log(`Replayed ${jobs.length} jobs from webhook-dlq to webhook-process`);
    }
    await targetQueue.close();
  } else {
    console.error('Usage: tsx scripts/dlq-admin.ts [list|replay-webhook-dlq]');
    process.exitCode = 1;
  }

  await Promise.all(queues.map((q) => q.close()));
  redis.disconnect();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
