import crypto from 'node:crypto';
import {
  BookingMode,
  BookingState,
  NotificationChannel,
  PaymentState,
} from '@prisma/client';
import {
  ErrorCode,
  NotificationTemplate,
  SETTING_KEYS,
  type AdminApproveBookingInput,
  type AdminCancelBookingInput,
  type AdminRejectBookingInput,
  type CancelBookingInput,
  type OfflinePaymentInput,
} from '@romeo/shared';
import { env } from '../config/env.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import type { AuthContext } from '../types/express.js';
import { recordAuditLog } from './audit.service.js';
import { NotificationService } from './notification.service.js';
import { RefundService } from './refund.service.js';
import { SettingsService } from './settings.service.js';
import { StateMachineService } from './stateMachine.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

interface CancellationPolicySnapshot {
  cancellationRules?: {
    freeCancellationHoursBeforeCheckIn?: number;
    lateFeePercent?: number;
    noShowFeePercent?: number;
  };
}

// Simple per-booking rate-limit cache for GET /status gateway re-query
const statusPollLimiter = new Map<string, number>();

export class BookingLifecycleService {
  static async approveRequest(
    bookingId: string,
    input: AdminApproveBookingInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: { farmhouse: true },
    });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);

    if (booking.bookingMode !== BookingMode.REQUEST_TO_BOOK) {
      throw badRequest('Only Request-to-Book bookings require approval');
    }
    if (booking.bookingState !== BookingState.REQUESTED) {
      throw conflict(`Cannot approve booking in state ${booking.bookingState}`);
    }

    const linkExpiryMinutes = await SettingsService.getSetting<number>(
      SETTING_KEYS.PAYMENT_LINK_EXPIRY_MINUTES,
      60,
      booking.farmhouseId
    );
    const expiresAt = new Date(Date.now() + linkExpiryMinutes * 60 * 1000);

    const gwOrder = await getPaymentGateway().createOrder({
      amountPaise: booking.amountDueNow,
      currency: booking.currency,
      receipt: booking.referenceCode,
      notes: { bookingId: booking.id, referenceCode: booking.referenceCode },
      customer: {
        id: booking.customerId,
        name: booking.customerName,
        phone: booking.customerPhone,
        email: booking.customerEmail,
      },
    });

    return prisma.$transaction(async (tx) => {
      const updated = await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.APPROVED,
          toPaymentState: PaymentState.INITIATED,
          actorId: auth.userId,
          reason: input.note ?? 'Request approved by Farmhouse Admin',
          ipAddress: auth.ipAddress,
          correlationId,
          extraUpdate: { expiresAt },
        },
        tx
      );

      await tx.paymentOrder.create({
        data: {
          bookingId: booking.id,
          gateway:
            env.PAYMENT_GATEWAY === 'cashfree'
              ? 'CASHFREE'
              : env.PAYMENT_GATEWAY === 'razorpay'
                ? 'RAZORPAY'
                : 'MOCK',
          gatewayOrderId: gwOrder.id,
          amountPaise: gwOrder.amount,
          currency: gwOrder.currency,
          status: PaymentState.INITIATED,
          receipt: gwOrder.receipt,
        },
      });

      const approvedPayload = {
        referenceCode: booking.referenceCode,
        razorpayOrderId: gwOrder.id,
        amountDueNow: booking.amountDueNow,
        expiresAt: expiresAt.toISOString(),
      };
      if (booking.customerPhone) {
        await NotificationService.enqueue(
          {
            bookingId: booking.id,
            recipientUserId: booking.customerId,
            channel: NotificationChannel.SMS,
            template: NotificationTemplate.REQUEST_APPROVED,
            recipientAddress: booking.customerPhone,
            payload: approvedPayload,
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
            template: NotificationTemplate.REQUEST_APPROVED,
            recipientAddress: booking.customerEmail,
            payload: approvedPayload,
          },
          tx
        );
      }

      return { booking: updated, razorpayOrder: gwOrder };
    });
  }

  static async rejectRequest(
    bookingId: string,
    input: AdminRejectBookingInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        transactions: {
          where: { status: { in: [PaymentState.CAPTURED, PaymentState.PAID] }, isOffline: false },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);

    const hasPaidOnline = booking.paidPaise > 0 && booking.transactions.length > 0;

    return prisma.$transaction(async (tx) => {
      const rejected = await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.REJECTED,
          actorId: auth.userId,
          reason: input.reason,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      let finalBooking = rejected;
      if (hasPaidOnline) {
        await RefundService.createPendingRefundTx(tx, {
          bookingId: booking.id,
          paymentTransactionId: booking.transactions[0]?.id ?? null,
          amountPaise: booking.paidPaise,
          currency: booking.currency,
          reason: `Booking rejected: ${input.reason}`,
          requestedById: auth.userId,
        });

        finalBooking = await StateMachineService.transitionBooking(
          {
            bookingId: booking.id,
            toBookingState: BookingState.REFUND_PENDING,
            toPaymentState: PaymentState.REFUND_PENDING,
            actorId: auth.userId,
            reason: 'Refund workflow started after rejection',
            ipAddress: auth.ipAddress,
            correlationId,
          },
          tx
        );
      }

      const rejectedPayload = { referenceCode: booking.referenceCode, reason: input.reason };
      if (booking.customerPhone) {
        await NotificationService.enqueue(
          {
            bookingId: booking.id,
            recipientUserId: booking.customerId,
            channel: NotificationChannel.SMS,
            template: NotificationTemplate.REQUEST_REJECTED,
            recipientAddress: booking.customerPhone,
            payload: rejectedPayload,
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
            template: NotificationTemplate.REQUEST_REJECTED,
            recipientAddress: booking.customerEmail,
            payload: rejectedPayload,
          },
          tx
        );
      }

      return finalBooking;
    });
  }

  static async cancelByCustomer(
    bookingId: string,
    input: CancelBookingInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!existing) throw notFound('Booking not found');
    TenantScopeService.assertCustomerBookingAccess(auth, existing);

    return this.executeCancellation(
      bookingId,
      auth.userId,
      input.reason ?? 'Cancelled by customer',
      auth.ipAddress,
      correlationId
    );
  }

  static async cancelByAdmin(
    bookingId: string,
    input: AdminCancelBookingInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const existing = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!existing) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, existing.farmhouseId);

    return this.executeCancellation(
      bookingId,
      auth.userId,
      input.reason,
      auth.ipAddress,
      correlationId
    );
  }

  private static async executeCancellation(
    bookingId: string,
    actorId: string,
    reason: string,
    ipAddress: string,
    correlationId?: string
  ) {
    return prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${bookingId}::uuid FOR UPDATE`;

      const booking = await tx.booking.findUnique({
        where: { id: bookingId },
        include: {
          transactions: {
            where: { status: { in: [PaymentState.CAPTURED, PaymentState.PAID] }, isOffline: false },
            orderBy: { createdAt: 'desc' },
            take: 1,
          },
        },
      });
      if (!booking) throw notFound('Booking not found');

      if (
        booking.bookingState === BookingState.CANCELLED ||
        booking.bookingState === BookingState.REFUND_PENDING ||
        booking.bookingState === BookingState.REFUNDED
      ) {
        throw conflict('Booking is already cancelled');
      }

      // Compute cancellation fee from saved policy snapshot
      const policy = booking.policySnapshot as CancellationPolicySnapshot;
      const freeHours = policy.cancellationRules?.freeCancellationHoursBeforeCheckIn ?? 48;
      const lateFeePercent = policy.cancellationRules?.lateFeePercent ?? 50;

      const hoursUntilCheckIn =
        (booking.checkIn.getTime() - Date.now()) / (60 * 60 * 1000);
      const feePercent = hoursUntilCheckIn >= freeHours ? 0 : lateFeePercent;
      const feePaise = Math.round((booking.paidPaise * feePercent) / 100);
      const refundablePaise = Math.max(0, booking.paidPaise - feePaise);

      const cancelled = await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.CANCELLED,
          actorId,
          reason,
          ipAddress,
          correlationId,
          extraUpdate: {
            cancelledAt: new Date(),
            cancelledById: actorId,
            cancellationReason: reason,
            cancellationFeePaise: feePaise,
          },
        },
        tx
      );

      let finalBooking = cancelled;
      if (refundablePaise > 0 && booking.transactions.length > 0) {
        await RefundService.createPendingRefundTx(tx, {
          bookingId: booking.id,
          paymentTransactionId: booking.transactions[0]?.id ?? null,
          amountPaise: refundablePaise,
          currency: booking.currency,
          reason: `Cancellation refund (${feePercent}% fee applied)`,
          requestedById: actorId,
        });

        finalBooking = await StateMachineService.transitionBooking(
          {
            bookingId: booking.id,
            toBookingState: BookingState.REFUND_PENDING,
            toPaymentState: PaymentState.REFUND_PENDING,
            actorId,
            reason: 'Cancellation refund initiated',
            ipAddress,
            correlationId,
          },
          tx
        );
      }

      const cancelledPayload = {
        referenceCode: booking.referenceCode,
        feePaise,
        refundablePaise,
      };
      if (booking.customerPhone) {
        await NotificationService.enqueue(
          {
            bookingId: booking.id,
            recipientUserId: booking.customerId,
            channel: NotificationChannel.SMS,
            template: NotificationTemplate.BOOKING_CANCELLED,
            recipientAddress: booking.customerPhone,
            payload: cancelledPayload,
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
            template: NotificationTemplate.BOOKING_CANCELLED,
            recipientAddress: booking.customerEmail,
            payload: cancelledPayload,
          },
          tx
        );
      }

      return { booking: finalBooking, feePaise, refundablePaise };
    });
  }

  static async recordOfflinePayment(
    bookingId: string,
    input: OfflinePaymentInput,
    auth: AuthContext,
    correlationId?: string
  ) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);

    return prisma.$transaction(async (tx) => {
      const newPaidPaise = booking.paidPaise + input.amountPaise;
      const nextPaymentState =
        newPaidPaise >= booking.totalPaise ? PaymentState.PAID : PaymentState.PARTIALLY_PAID;

      const offlineTx = await tx.paymentTransaction.create({
        data: {
          bookingId: booking.id,
          gatewayPaymentId: `offline_${crypto.randomUUID()}`,
          amountPaise: input.amountPaise,
          currency: booking.currency,
          method: input.mode,
          status: nextPaymentState,
          isOffline: true,
          offlineMode: input.mode,
          offlineReference: input.reference,
          recordedById: auth.userId,
        },
      });

      const updatedBooking = await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toPaymentState: nextPaymentState,
          actorId: auth.userId,
          reason: `Offline payment (${input.mode}: ${input.reference})`,
          ipAddress: auth.ipAddress,
          correlationId,
          extraUpdate: { paidPaise: newPaidPaise },
        },
        tx
      );

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'OFFLINE_PAYMENT_RECORDED',
          entityType: 'payment_transaction',
          entityId: offlineTx.id,
          afterState: offlineTx,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return { booking: updatedBooking, transaction: offlineTx };
    });
  }

  static async checkInBooking(bookingId: string, auth: AuthContext, correlationId?: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);

    return StateMachineService.transitionBooking({
      bookingId,
      toBookingState: BookingState.CHECKED_IN,
      actorId: auth.userId,
      reason: 'Guest checked in',
      ipAddress: auth.ipAddress,
      correlationId,
    });
  }

  static async checkOutBooking(bookingId: string, auth: AuthContext, correlationId?: string) {
    const booking = await prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertFarmhouseAccess(auth, booking.farmhouseId);

    return StateMachineService.transitionBooking({
      bookingId,
      toBookingState: BookingState.COMPLETED,
      actorId: auth.userId,
      reason: 'Guest checked out',
      ipAddress: auth.ipAddress,
      correlationId,
    });
  }

  /**
   * Returns authoritative server state for a booking by referenceCode.
   * If payment is still pending, queries Razorpay server-side (rate-limited).
   */
  static async getBookingStatusByRef(referenceCode: string, auth: AuthContext) {
    const booking = await prisma.booking.findUnique({
      where: { referenceCode },
      include: {
        paymentOrders: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    if (!booking) throw notFound('Booking not found');
    TenantScopeService.assertCustomerBookingAccess(auth, booking);

    const latestOrder = booking.paymentOrders[0];
    if (
      latestOrder &&
      (booking.bookingState === BookingState.PENDING_PAYMENT ||
        booking.bookingState === BookingState.APPROVED) &&
      (booking.paymentState === PaymentState.INITIATED ||
        booking.paymentState === PaymentState.AUTHORIZED)
    ) {
      const lastPolled = statusPollLimiter.get(booking.id) ?? 0;
      if (Date.now() - lastPolled < 5000) {
        throw conflict('Please wait a few seconds before rechecking payment status', ErrorCode.RATE_LIMITED);
      }
      statusPollLimiter.set(booking.id, Date.now());

      const payments = await getPaymentGateway().fetchOrderPayments(latestOrder.gatewayOrderId);
      const captured = payments.find(
        (p) =>
          p.status === 'captured' &&
          p.amount === latestOrder.amountPaise &&
          p.currency === latestOrder.currency
      );

      if (captured) {
        await prisma.$transaction(async (tx) => {
          await tx.paymentTransaction.upsert({
            where: { gatewayPaymentId: captured.id },
            update: { status: PaymentState.CAPTURED },
            create: {
              bookingId: booking.id,
              paymentOrderId: latestOrder.id,
              gatewayPaymentId: captured.id,
              amountPaise: captured.amount,
              currency: captured.currency,
              method: captured.method ?? null,
              status: PaymentState.CAPTURED,
            },
          });
          await StateMachineService.transitionBooking(
            {
              bookingId: booking.id,
              toBookingState: BookingState.CONFIRMED,
              toPaymentState: PaymentState.CAPTURED,
              reason: 'Verified via server-side gateway status poll',
              extraUpdate: { paidPaise: booking.paidPaise + captured.amount },
            },
            tx
          );
        });
      }
    }

    const fresh = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    return {
      bookingId: fresh.id,
      referenceCode: fresh.referenceCode,
      booking_state: fresh.bookingState,
      payment_state: fresh.paymentState,
      amount_due_now: fresh.amountDueNow,
      amount_due_later: fresh.amountDueLater,
      expires_at: fresh.expiresAt ? fresh.expiresAt.toISOString() : null,
    };
  }
}
