import { NotificationChannel, NotificationStatus, type Prisma } from '@prisma/client';
import type { NotificationTemplate } from '@romeo/shared';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getEmailProvider, renderTemplatedEmail } from '../providers/email.js';
import { getPushProvider } from '../providers/push.js';
import { DeviceTokenService } from './deviceToken.service.js';

export interface NotificationChannelAdapter {
  send(recipientAddress: string, template: string, payload: Record<string, unknown>): Promise<void>;
}

class MockNotificationAdapter implements NotificationChannelAdapter {
  send(_recipientAddress: string, template: string, _payload: Record<string, unknown>): Promise<void> {
    logger.info({ template }, 'Mock notification dispatched');
    return Promise.resolve();
  }
}

let activeAdapter: NotificationChannelAdapter = new MockNotificationAdapter();

export function setNotificationAdapter(adapter: NotificationChannelAdapter): void {
  activeAdapter = adapter;
}

export function resetNotificationAdapter(): void {
  activeAdapter = new MockNotificationAdapter();
}

export class NotificationService {
  /**
   * Enqueues notification rows inside the outbox table.
   * Safe to call inside or outside a transaction; never throws to fail a booking.
   */
  static async enqueue(
    params: {
      bookingId?: string | null;
      recipientUserId?: string | null;
      channel: NotificationChannel;
      template: NotificationTemplate;
      recipientAddress: string;
      payload: Record<string, unknown>;
    },
    db: Prisma.TransactionClient | typeof prisma = prisma
  ): Promise<void> {
    try {
      await db.notificationOutbox.create({
        data: {
          bookingId: params.bookingId ?? null,
          recipientUserId: params.recipientUserId ?? null,
          channel: params.channel,
          template: params.template,
          recipientAddress: params.recipientAddress,
          payload: params.payload as Prisma.InputJsonValue,
          status: NotificationStatus.PENDING,
        },
      });
    } catch (err) {
      logger.error(
        { err: err instanceof Error ? err.message : String(err), template: params.template },
        'Failed to enqueue notification outbox entry'
      );
    }
  }

  /**
   * Processes pending/failed outbox entries with retry tracking.
   */
  static async processOutboxBatch(batchSize = 25): Promise<{ sent: number; failed: number }> {
    const items = await prisma.notificationOutbox.findMany({
      where: {
        status: { in: [NotificationStatus.PENDING, NotificationStatus.FAILED] },
      },
      orderBy: { createdAt: 'asc' },
      take: batchSize,
    });

    let sent = 0;
    let failed = 0;

    for (const item of items) {
      if (item.attempts >= item.maxAttempts) {
        await prisma.notificationOutbox.update({
          where: { id: item.id },
          data: { status: NotificationStatus.DEAD },
        });
        continue;
      }

      try {
        if (item.channel === NotificationChannel.PUSH && item.recipientUserId) {
          const tokens = await prisma.deviceToken.findMany({
            where: { userId: item.recipientUserId, isActive: true },
            select: { token: true },
          });
          const pushProvider = getPushProvider();
          const outboxPayload = item.payload as Record<string, unknown>;
          for (const t of tokens) {
            const res = await pushProvider.send({
              token: t.token,
              title:
                (outboxPayload.title as string | undefined) ??
                item.template.replace(/_/g, ' '),
              body:
                (outboxPayload.body as string | undefined) ?? 'Update for booking',
              data: { ...outboxPayload, template: item.template },
            });
            if (!res.success && res.invalidToken) {
              await DeviceTokenService.deactivateTokenByValue(t.token);
            }
          }
        } else if (item.channel === NotificationChannel.EMAIL) {
          const rendered = renderTemplatedEmail(
            item.template as NotificationTemplate,
            item.payload as Record<string, unknown>
          );
          await getEmailProvider().sendEmail({
            to: item.recipientAddress,
            subject: rendered.subject,
            text: rendered.text,
            html: rendered.html,
          });
        } else {
          await activeAdapter.send(
            item.recipientAddress,
            item.template,
            item.payload as Record<string, unknown>
          );
        }
        await prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status: NotificationStatus.SENT,
            attempts: item.attempts + 1,
            sentAt: new Date(),
            lastError: null,
          },
        });
        sent += 1;
      } catch (err) {
        const nextAttempts = item.attempts + 1;
        await prisma.notificationOutbox.update({
          where: { id: item.id },
          data: {
            status:
              nextAttempts >= item.maxAttempts
                ? NotificationStatus.DEAD
                : NotificationStatus.FAILED,
            attempts: nextAttempts,
            lastError: err instanceof Error ? err.message : String(err),
          },
        });
        failed += 1;
      }
    }

    return { sent, failed };
  }
}
