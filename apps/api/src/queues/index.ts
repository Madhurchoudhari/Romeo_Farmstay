import { Queue } from 'bullmq';
import { env } from '../config/env.js';

const connection = {
  url: env.REDIS_URL,
};

export const holdExpiryQueue = new Queue('hold-expiry', { connection });
export const webhookProcessQueue = new Queue('webhook-process', { connection });
export const notificationOutboxQueue = new Queue('notification-outbox', { connection });
