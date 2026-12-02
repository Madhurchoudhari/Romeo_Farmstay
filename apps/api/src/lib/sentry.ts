import { env } from '../config/env.js';
import { logger } from './logger.js';

export async function reportException(
  err: unknown,
  context: { correlationId?: string; route?: string }
): Promise<void> {
  const message = err instanceof Error ? err.message : String(err);

  if (env.SENTRY_DSN) {
    logger.error(
      {
        sentryHook: true,
        correlationId: context.correlationId,
        route: context.route,
        err: message,
      },
      'Exception captured for Sentry forwarding'
    );
  }

  if (env.ALERT_WEBHOOK_URL) {
    try {
      await fetch(env.ALERT_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          service: 'romeo-farmstay-api',
          env: env.NODE_ENV,
          correlationId: context.correlationId,
          route: context.route,
          error: message,
          timestamp: new Date().toISOString(),
        }),
      });
    } catch {
      // Never throw from alerting hook
    }
  }
}
