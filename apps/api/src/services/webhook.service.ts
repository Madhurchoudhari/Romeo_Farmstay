import {
  BookingState,
  NotificationChannel,
  PaymentState,
  Prisma,
} from '@prisma/client';
import { ErrorCode, NotificationTemplate } from '@romeo/shared';
import { formatUtcDateIso } from '../lib/date.js';
import { unauthorized } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import { webhookProcessQueue } from '../queues/index.js';
import { recordAuditLog } from './audit.service.js';
import { NotificationService } from './notification.service.js';
import { RefundService } from './refund.service.js';
import { StateMachineService } from './stateMachine.service.js';

export interface RazorpayWebhookPayload {
  event: string;
  payload?: {
    payment?: {
      entity?: {
        id: string;
        order_id: string;
        amount: number;
        currency: string;
        method?: string;
        status?: string;
      };
    };
    order?: {
      entity?: {
        id: string;
        amount: number;
        currency: string;
      };
    };
    refund?: {
      entity?: {
        id: string;
        payment_id: string;
        amount: number;
        currency: string;
        status?: string;
      };
    };
  };
}

export class WebhookService {
  /**
   * Verifies signature against RAW request body, stores event durably (deduped by gatewayEventId),
   * and queues async processing.
   */
  static async receiveRazorpayWebhook(
    rawBody: Buffer,
    signature: string | undefined,
    gatewayEventIdHeader: string | undefined,
    parsedPayload: RazorpayWebhookPayload
  ): Promise<{ eventId: string; deduplicated: boolean }> {
    if (!signature || !getPaymentGateway().verifyWebhookSignature(rawBody, signature)) {
      logger.warn({ event: parsedPayload.event }, 'Invalid Razorpay webhook signature');
      throw unauthorized('Invalid webhook signature', ErrorCode.UNAUTHORIZED);
    }

    const gatewayEventId =
      gatewayEventIdHeader && gatewayEventIdHeader.trim().length > 0
        ? gatewayEventIdHeader.trim()
        : `${parsedPayload.event}:${parsedPayload.payload?.payment?.entity?.id ?? parsedPayload.payload?.refund?.entity?.id ?? Date.now()}`;

    const existing = await prisma.paymentWebhookEvent.findUnique({
      where: { gatewayEventId },
    });
    if (existing) {
      return { eventId: existing.id, deduplicated: true };
    }

    let eventRecord;
    try {
      eventRecord = await prisma.paymentWebhookEvent.create({
        data: {
          gateway: 'RAZORPAY',
          gatewayEventId,
          eventType: parsedPayload.event,
          payload: JSON.parse(JSON.stringify(parsedPayload)) as Prisma.InputJsonValue,
          signatureValid: true,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        const dup = await prisma.paymentWebhookEvent.findUniqueOrThrow({
          where: { gatewayEventId },
        });
        return { eventId: dup.id, deduplicated: true };
      }
      throw err;
    }

    try {
      await webhookProcessQueue.add(
        'process-razorpay-webhook',
        { webhookEventId: eventRecord.id },
        { attempts: 5, backoff: { type: 'exponential', delay: 2000 } }
      );
    } catch {
      // If Redis is unavailable in tests, caller or worker can invoke processWebhookEvent directly
    }

    return { eventId: eventRecord.id, deduplicated: false };
  }

  /**
   * Processes a stored webhook event idempotently.
   */
  static async processWebhookEvent(webhookEventId: string): Promise<void> {
    const event = await prisma.paymentWebhookEvent.findUnique({
      where: { id: webhookEventId },
    });
    if (!event || event.processedAt !== null) {
      return;
    }

    const body = event.payload as unknown as RazorpayWebhookPayload;

    try {
      if (event.eventType === 'payment.captured' || event.eventType === 'order.paid') {
        const paymentEntity = body.payload?.payment?.entity;
        if (paymentEntity) {
          await this.handlePaymentCaptured(paymentEntity, event.gatewayEventId);
        }
      } else if (event.eventType === 'payment.failed') {
        const paymentEntity = body.payload?.payment?.entity;
        if (paymentEntity) {
          await this.handlePaymentFailed(paymentEntity);
        }
      } else if (event.eventType === 'refund.processed') {
        const refundEntity = body.payload?.refund?.entity;
        if (refundEntity) {
          await RefundService.markRefundProcessed(refundEntity.id, refundEntity.amount);
        }
      }

      await prisma.paymentWebhookEvent.update({
        where: { id: event.id },
        data: { processedAt: new Date(), errorMessage: null },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error({ webhookEventId: event.id, err: msg }, 'Webhook event processing failed');
      await prisma.paymentWebhookEvent.update({
        where: { id: event.id },
        data: { errorMessage: msg },
      });
      throw err;
    }
  }

  private static async handlePaymentCaptured(
    payment: NonNullable<NonNullable<RazorpayWebhookPayload['payload']>['payment']>['entity'] & object,
    gatewayEventId: string
  ): Promise<void> {
    const order = await prisma.paymentOrder.findUnique({
      where: { gatewayOrderId: payment.order_id },
      include: { booking: { include: { farmhouse: true } } },
    });
    if (!order) {
      // Payment-link orders have no PaymentOrder row — try the link table
      const { PaymentLinkService } = await import('./paymentLink.service.js');
      const handled = await PaymentLinkService.markPaidFromWebhook({
        gatewayOrderId: payment.order_id,
        gatewayPaymentId: payment.id,
        amountPaise: payment.amount,
        currency: payment.currency,
        method: payment.method,
      });
      if (!handled) {
        logger.warn({ orderId: payment.order_id }, 'Webhook order not found');
      }
      return;
    }

    const booking = order.booking;

    // Verify amount and currency against stored order
    if (payment.amount !== order.amountPaise || payment.currency !== order.currency) {
      logger.error(
        {
          bookingId: booking.id,
          expectedAmount: order.amountPaise,
          actualAmount: payment.amount,
          expectedCurrency: order.currency,
          actualCurrency: payment.currency,
        },
        'Payment amount/currency mismatch detected'
      );
      await StateMachineService.transitionBooking({
        bookingId: booking.id,
        toPaymentState: PaymentState.RECONCILIATION_REQUIRED,
        reason: `Amount/currency mismatch on webhook ${gatewayEventId}`,
      });
      return;
    }

    // Check if booking dates were lost (e.g., expired & someone else booked/held)
    const checkInIso = formatUtcDateIso(booking.checkIn);
    const checkOutIso = formatUtcDateIso(booking.checkOut);
    const now = new Date();

    await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.upsert({
        where: { gatewayPaymentId: payment.id },
        update: { status: PaymentState.CAPTURED },
        create: {
          bookingId: booking.id,
          paymentOrderId: order.id,
          gatewayPaymentId: payment.id,
          amountPaise: payment.amount,
          currency: payment.currency,
          method: payment.method ?? null,
          status: PaymentState.CAPTURED,
          rawMetadata: JSON.parse(JSON.stringify(payment)) as Prisma.InputJsonValue,
        },
      });

      await tx.paymentOrder.update({
        where: { id: order.id },
        data: { status: PaymentState.CAPTURED },
      });

      const conflictingOther = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM bookings
        WHERE farmhouse_id = ${booking.farmhouseId}::uuid
          AND id <> ${booking.id}::uuid
          AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        UNION ALL
        SELECT id FROM inventory_holds
        WHERE farmhouse_id = ${booking.farmhouseId}::uuid
          AND status = 'ACTIVE'
          AND expires_at > ${now}
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        LIMIT 1
      `;

      if (conflictingOther.length > 0) {
        logger.error(
          { bookingId: booking.id, referenceCode: booking.referenceCode },
          'Payment captured after inventory dates were lost; moving to REFUND_REVIEW'
        );

        await tx.$executeRaw`
          UPDATE bookings
          SET booking_state = 'REFUND_REVIEW'::"BookingState",
              payment_state = 'CAPTURED'::"PaymentState",
              paid_paise = ${booking.paidPaise + payment.amount},
              updated_at = NOW()
          WHERE id = ${booking.id}::uuid
        `;

        await tx.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromState: booking.bookingState,
            toState: BookingState.REFUND_REVIEW,
            reason: 'Payment captured after inventory dates lost; flagged for Super Admin review',
          },
        });

        await recordAuditLog(
          {
            action: 'BOOKING_LOST_INVENTORY_REFUND_REVIEW',
            entityType: 'booking',
            entityId: booking.id,
            afterState: {
              bookingState: BookingState.REFUND_REVIEW,
              paymentState: PaymentState.CAPTURED,
            },
          },
          tx
        );
        return;
      }

      // If booking was already CONFIRMED and CAPTURED, skip duplicate transition
      if (
        booking.bookingState === BookingState.CONFIRMED &&
        (booking.paymentState === PaymentState.CAPTURED ||
          booking.paymentState === PaymentState.PAID)
      ) {
        return;
      }

      await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.CONFIRMED,
          toPaymentState: PaymentState.CAPTURED,
          reason: `Payment captured via webhook ${gatewayEventId}`,
          extraUpdate: {
            paidPaise: booking.paidPaise + payment.amount,
            expiresAt: null,
          },
        },
        tx
      );

      const confirmedPayload = {
        referenceCode: booking.referenceCode,
        farmhouseName: booking.farmhouse.name,
        checkIn: checkInIso,
        checkOut: checkOutIso,
      };
      if (booking.customerPhone) {
        await NotificationService.enqueue(
          {
            bookingId: booking.id,
            recipientUserId: booking.customerId,
            channel: NotificationChannel.SMS,
            template: NotificationTemplate.BOOKING_CONFIRMED,
            recipientAddress: booking.customerPhone,
            payload: confirmedPayload,
          },
          tx
        );
      }
      if (booking.customerEmail) {
        await NotificationService.enqueue(
          {
            bookingId: booking.id,
            recipientUserId: booking.customerId,
            channel: NotificationChannel.EMAIL,
            template: NotificationTemplate.BOOKING_CONFIRMED,
            recipientAddress: booking.customerEmail,
            payload: confirmedPayload,
          },
          tx
        );
      }
    });
  }

  private static async handlePaymentFailed(
    payment: NonNullable<NonNullable<RazorpayWebhookPayload['payload']>['payment']>['entity'] & object
  ): Promise<void> {
    const order = await prisma.paymentOrder.findUnique({
      where: { gatewayOrderId: payment.order_id },
      include: { booking: true },
    });
    if (!order) return;

    const booking = order.booking;

    // Out-of-order protection: never downgrade CAPTURED/PAID to FAILED
    if (
      booking.paymentState === PaymentState.CAPTURED ||
      booking.paymentState === PaymentState.PAID
    ) {
      logger.info(
        { bookingId: booking.id, currentPaymentState: booking.paymentState },
        'Ignoring late payment.failed webhook because payment is already captured/paid'
      );
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.paymentTransaction.upsert({
        where: { gatewayPaymentId: payment.id },
        update: { status: PaymentState.FAILED },
        create: {
          bookingId: booking.id,
          paymentOrderId: order.id,
          gatewayPaymentId: payment.id,
          amountPaise: payment.amount,
          currency: payment.currency,
          method: payment.method ?? null,
          status: PaymentState.FAILED,
        },
      });

      await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.PAYMENT_FAILED,
          toPaymentState: PaymentState.FAILED,
          reason: 'Payment failed via gateway webhook',
        },
        tx
      );
    });
  }
}
