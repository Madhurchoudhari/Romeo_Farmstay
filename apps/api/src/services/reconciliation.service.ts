import { BookingState, PaymentState, RefundStatus } from '@prisma/client';
import { SETTING_KEYS } from '@romeo/shared';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import { RefundService } from './refund.service.js';
import { SettingsService } from './settings.service.js';
import { StateMachineService } from './stateMachine.service.js';

export class ReconciliationService {
  /**
   * Reconciles stale INITIATED/AUTHORIZED/UNKNOWN payments against Razorpay,
   * and expires stale REQUESTED / PENDING_PAYMENT bookings.
   */
  static async runReconciliation(now: Date = new Date()): Promise<{
    reconciledOrders: number;
    expiredBookings: number;
  }> {
    const staleMinutes = await SettingsService.getSetting<number>(
      SETTING_KEYS.PAYMENT_RECONCILIATION_STALE_MINUTES,
      15
    );
    const cutoff = new Date(now.getTime() - staleMinutes * 60 * 1000);

    const staleOrders = await prisma.paymentOrder.findMany({
      where: {
        status: {
          in: [PaymentState.INITIATED, PaymentState.AUTHORIZED, PaymentState.UNKNOWN],
        },
        createdAt: { lte: cutoff },
        booking: {
          bookingState: {
            notIn: [
              BookingState.REFUNDED,
              BookingState.CANCELLED,
              BookingState.EXPIRED,
              BookingState.COMPLETED,
              BookingState.CLOSED,
              BookingState.DISPUTED,
              BookingState.REFUND_REVIEW,
            ],
          },
        },
      },
      include: { booking: true },
      take: 50,
    });

    let reconciledOrders = 0;
    const gateway = getPaymentGateway();

    for (const order of staleOrders) {
      try {
        const payments = await gateway.fetchOrderPayments(order.gatewayOrderId);
        const captured = payments.find(
          (p) =>
            p.status === 'captured' &&
            p.amount === order.amountPaise &&
            p.currency === order.currency
        );

        if (captured) {
          await prisma.$transaction(async (tx) => {
            await tx.paymentOrder.update({
              where: { id: order.id },
              data: { status: PaymentState.CAPTURED },
            });
            await tx.paymentTransaction.upsert({
              where: { gatewayPaymentId: captured.id },
              update: { status: PaymentState.CAPTURED },
              create: {
                bookingId: order.bookingId,
                paymentOrderId: order.id,
                gatewayPaymentId: captured.id,
                amountPaise: captured.amount,
                currency: captured.currency,
                method: captured.method ?? null,
                status: PaymentState.CAPTURED,
              },
            });
            await StateMachineService.transitionBooking(
              {
                bookingId: order.bookingId,
                toBookingState: BookingState.CONFIRMED,
                toPaymentState: PaymentState.CAPTURED,
                reason: 'Confirmed by scheduled payment reconciliation',
                extraUpdate: {
                  paidPaise: order.booking.paidPaise + captured.amount,
                  expiresAt: null,
                },
              },
              tx
            );
          });
          reconciledOrders += 1;
        } else {
          // Unsure / missing payment -> mark RECONCILIATION_REQUIRED
          await StateMachineService.transitionBooking({
            bookingId: order.bookingId,
            toPaymentState: PaymentState.RECONCILIATION_REQUIRED,
            reason: 'Stale payment requires manual/gateway reconciliation',
          });
          await prisma.paymentOrder.update({
            where: { id: order.id },
            data: { status: PaymentState.RECONCILIATION_REQUIRED },
          });
          reconciledOrders += 1;
        }
      } catch (err) {
        logger.error(
          { orderId: order.id, err: err instanceof Error ? err.message : String(err) },
          'Failed to reconcile payment order'
        );
      }
    }

    // Refresh PENDING refunds against the gateway (covers async refund statuses)
    const pendingRefunds = await prisma.refund.findMany({
      where: {
        status: RefundStatus.PENDING,
        gatewayRefundId: { not: null },
        updatedAt: { lte: new Date(now.getTime() - 60_000) },
      },
      include: {
        paymentTransaction: { include: { paymentOrder: true } },
      },
      take: 25,
    });
    let refreshedRefunds = 0;
    for (const refund of pendingRefunds) {
      try {
        const gw = await gateway.fetchRefund(
          refund.gatewayRefundId!,
          refund.paymentTransaction?.paymentOrder?.gatewayOrderId
        );
        if (gw.status === 'processed') {
          await RefundService.markRefundProcessed(
            refund.gatewayRefundId!,
            refund.amountPaise
          );
          refreshedRefunds += 1;
        } else if (gw.status === 'failed') {
          await prisma.refund.update({
            where: { id: refund.id },
            data: { status: RefundStatus.FAILED, lastError: 'Gateway reported refund FAILED' },
          });
          refreshedRefunds += 1;
        }
      } catch (err) {
        logger.warn(
          { refundId: refund.id, err: err instanceof Error ? err.message : String(err) },
          'Failed to refresh refund status'
        );
      }
    }
    if (refreshedRefunds > 0) {
      logger.info({ refreshedRefunds }, 'Pending refunds refreshed');
    }

    // Expire stale REQUESTED or PENDING_PAYMENT bookings past expiresAt
    const expiredCandidates = await prisma.booking.findMany({
      where: {
        bookingState: { in: [BookingState.REQUESTED, BookingState.PENDING_PAYMENT] },
        paymentState: { notIn: [PaymentState.CAPTURED, PaymentState.PAID] },
        expiresAt: { lte: now },
      },
      take: 50,
    });

    let expiredBookings = 0;
    for (const b of expiredCandidates) {
      try {
        await StateMachineService.transitionBooking({
          bookingId: b.id,
          toBookingState: BookingState.EXPIRED,
          reason: 'Booking expired automatically after TTL',
        });
        expiredBookings += 1;
      } catch (err) {
        logger.warn(
          { bookingId: b.id, err: err instanceof Error ? err.message : String(err) },
          'Skipped expiring booking'
        );
      }
    }

    return { reconciledOrders, expiredBookings };
  }
}
