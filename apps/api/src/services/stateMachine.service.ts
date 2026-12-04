import { BookingState, PaymentState, type Prisma } from '@prisma/client';
import { ErrorCode } from '@romeo/shared';
import { AppError, conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { recordAuditLog } from './audit.service.js';

const BOOKING_TRANSITIONS: Record<BookingState, BookingState[]> = {
  [BookingState.DRAFT]: [BookingState.CHECKOUT, BookingState.HOLD, BookingState.EXPIRED, BookingState.ABANDONED],
  [BookingState.CHECKOUT]: [BookingState.HOLD, BookingState.EXPIRED, BookingState.ABANDONED],
  [BookingState.HOLD]: [
    BookingState.PENDING_PAYMENT,
    BookingState.REQUESTED,
    BookingState.CONFIRMED,
    BookingState.EXPIRED,
    BookingState.FAILED,
  ],
  [BookingState.PENDING_PAYMENT]: [
    BookingState.CONFIRMED,
    BookingState.PAYMENT_FAILED,
    BookingState.EXPIRED,
    BookingState.REFUND_REVIEW,
    BookingState.CANCELLED,
  ],
  [BookingState.REQUESTED]: [
    BookingState.APPROVED,
    BookingState.REJECTED,
    BookingState.CANCELLED,
    BookingState.EXPIRED,
  ],
  [BookingState.APPROVED]: [
    BookingState.PENDING_PAYMENT,
    BookingState.CONFIRMED,
    BookingState.REJECTED,
    BookingState.CANCELLED,
    BookingState.EXPIRED,
  ],
  [BookingState.REJECTED]: [BookingState.CLOSED, BookingState.REFUND_PENDING],
  [BookingState.CONFIRMED]: [
    BookingState.CHECKED_IN,
    BookingState.CANCELLED,
    BookingState.REFUND_REVIEW,
    BookingState.REFUND_PENDING,
  ],
  [BookingState.CHECKED_IN]: [BookingState.COMPLETED, BookingState.DISPUTED],
  [BookingState.COMPLETED]: [BookingState.REVIEW_ELIGIBLE, BookingState.CLOSED],
  [BookingState.REVIEW_ELIGIBLE]: [BookingState.CLOSED],
  [BookingState.CANCELLED]: [
    BookingState.REFUND_PENDING,
    BookingState.REFUNDED,
    BookingState.CLOSED,
  ],
  [BookingState.REFUND_PENDING]: [
    BookingState.REFUNDED,
    BookingState.CANCELLED,
    BookingState.CLOSED,
  ],
  [BookingState.REFUND_REVIEW]: [
    BookingState.REFUND_PENDING,
    BookingState.CONFIRMED,
    BookingState.CLOSED,
  ],
  [BookingState.PAYMENT_FAILED]: [
    BookingState.PENDING_PAYMENT,
    BookingState.EXPIRED,
    BookingState.FAILED,
  ],
  [BookingState.EXPIRED]: [],
  [BookingState.FAILED]: [],
  [BookingState.ABANDONED]: [],
  [BookingState.DISPUTED]: [BookingState.CLOSED, BookingState.REFUND_PENDING],
  [BookingState.REFUNDED]: [BookingState.CLOSED],
  [BookingState.CLOSED]: [],
};

const PAYMENT_TRANSITIONS: Record<PaymentState, PaymentState[]> = {
  [PaymentState.NOT_STARTED]: [
    PaymentState.INITIATED,
    PaymentState.PARTIALLY_PAID,
    PaymentState.PAID,
    PaymentState.CAPTURED,
  ],
  [PaymentState.INITIATED]: [
    PaymentState.AUTHORIZED,
    PaymentState.CAPTURED,
    PaymentState.PAID,
    PaymentState.FAILED,
    PaymentState.UNKNOWN,
    PaymentState.RECONCILIATION_REQUIRED,
  ],
  [PaymentState.AUTHORIZED]: [
    PaymentState.CAPTURED,
    PaymentState.PAID,
    PaymentState.FAILED,
    PaymentState.UNKNOWN,
    PaymentState.RECONCILIATION_REQUIRED,
  ],
  [PaymentState.FAILED]: [
    PaymentState.INITIATED,
    PaymentState.CAPTURED,
    PaymentState.PAID,
  ],
  [PaymentState.UNKNOWN]: [
    PaymentState.CAPTURED,
    PaymentState.PAID,
    PaymentState.FAILED,
    PaymentState.PARTIALLY_PAID,
    PaymentState.RECONCILIATION_REQUIRED,
  ],
  [PaymentState.RECONCILIATION_REQUIRED]: [
    PaymentState.CAPTURED,
    PaymentState.PAID,
    PaymentState.FAILED,
    PaymentState.PARTIALLY_PAID,
    PaymentState.REFUND_PENDING,
  ],
  // Captured/Paid must NEVER be downgraded to FAILED
  [PaymentState.CAPTURED]: [
    PaymentState.PARTIALLY_REFUNDED,
    PaymentState.REFUND_PENDING,
    PaymentState.REFUNDED,
  ],
  [PaymentState.PAID]: [
    PaymentState.PARTIALLY_REFUNDED,
    PaymentState.REFUND_PENDING,
    PaymentState.REFUNDED,
  ],
  [PaymentState.PARTIALLY_PAID]: [
    PaymentState.PAID,
    PaymentState.CAPTURED,
    PaymentState.REFUND_PENDING,
    PaymentState.PARTIALLY_REFUNDED,
    PaymentState.REFUNDED,
  ],
  [PaymentState.REFUND_PENDING]: [
    PaymentState.PARTIALLY_REFUNDED,
    PaymentState.REFUNDED,
  ],
  [PaymentState.PARTIALLY_REFUNDED]: [
    PaymentState.REFUND_PENDING,
    PaymentState.REFUNDED,
  ],
  [PaymentState.REFUNDED]: [],
};

export interface TransitionParams {
  bookingId: string;
  toBookingState?: BookingState;
  toPaymentState?: PaymentState;
  actorId?: string | null;
  reason?: string;
  ipAddress?: string;
  correlationId?: string;
  extraUpdate?: Prisma.BookingUpdateInput;
}

export class StateMachineService {
  static canTransitionBooking(from: BookingState, to: BookingState): boolean {
    if (from === to) return true;
    return BOOKING_TRANSITIONS[from].includes(to);
  }

  static canTransitionPayment(from: PaymentState, to: PaymentState): boolean {
    if (from === to) return true;
    return PAYMENT_TRANSITIONS[from].includes(to);
  }

  /**
   * Single source of truth for booking & payment state transitions.
   * Acquires a row-level FOR UPDATE lock on the booking inside a transaction,
   * validates transitions, writes booking_status_history and audit_logs.
   */
  static async transitionBooking(
    params: TransitionParams,
    existingTx?: Prisma.TransactionClient
  ) {
    const run = async (tx: Prisma.TransactionClient) => {
      const lockedRows = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM bookings WHERE id = ${params.bookingId}::uuid FOR UPDATE
      `;
      if (lockedRows.length === 0) {
        throw notFound('Booking not found');
      }

      const current = await tx.booking.findUniqueOrThrow({
        where: { id: params.bookingId },
      });

      const nextBookingState = params.toBookingState ?? current.bookingState;
      const nextPaymentState = params.toPaymentState ?? current.paymentState;

      if (!this.canTransitionBooking(current.bookingState, nextBookingState)) {
        throw new AppError(
          409,
          ErrorCode.CONFLICT,
          `Invalid booking state transition: ${current.bookingState} -> ${nextBookingState}`
        );
      }

      if (!this.canTransitionPayment(current.paymentState, nextPaymentState)) {
        throw conflict(
          `Invalid payment state transition: ${current.paymentState} -> ${nextPaymentState}`
        );
      }

      const updated = await tx.booking.update({
        where: { id: params.bookingId },
        data: {
          bookingState: nextBookingState,
          paymentState: nextPaymentState,
          ...(params.extraUpdate ?? {}),
        },
      });

      if (nextBookingState !== current.bookingState) {
        await tx.bookingStatusHistory.create({
          data: {
            bookingId: params.bookingId,
            fromState: current.bookingState,
            toState: nextBookingState,
            changedById: params.actorId ?? null,
            reason: params.reason ?? null,
          },
        });
      }

      // Redeem coupon usage exactly once, inside the booking row lock.
      if (
        nextBookingState === BookingState.CONFIRMED &&
        current.bookingState !== BookingState.CONFIRMED
      ) {
        const snapshot = current.priceSnapshot as {
          coupon?: { applied?: boolean; code?: string } | null;
        } | null;
        const couponCode = snapshot?.coupon?.applied ? snapshot.coupon.code : undefined;
        if (couponCode) {
          await tx.coupon.updateMany({
            where: { code: couponCode },
            data: { usedCount: { increment: 1 } },
          });
        }
      }

      await recordAuditLog(
        {
          actorId: params.actorId ?? null,
          action: 'BOOKING_STATE_TRANSITION',
          entityType: 'booking',
          entityId: params.bookingId,
          beforeState: {
            bookingState: current.bookingState,
            paymentState: current.paymentState,
          },
          afterState: {
            bookingState: updated.bookingState,
            paymentState: updated.paymentState,
            reason: params.reason ?? null,
          },
          ipAddress: params.ipAddress ?? null,
          correlationId: params.correlationId ?? null,
        },
        tx
      );

      return updated;
    };

    if (existingTx) {
      return run(existingTx);
    }
    return prisma.$transaction(run);
  }
}
