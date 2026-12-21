import {
  BookingState,
  NotificationChannel,
  PaymentState,
  RefundStatus,
  type Prisma,
} from '@prisma/client';
import { NotificationTemplate } from '@romeo/shared';
import { badRequest, notFound } from '../lib/errors.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import type { AuthContext } from '../types/express.js';
import { recordAuditLog } from './audit.service.js';
import { NotificationService } from './notification.service.js';
import { StateMachineService } from './stateMachine.service.js';
import { TenantScopeService } from './tenantAccess.service.js';

export class RefundService {
  /**
   * Farmhouse Admin requests a refund (creates PENDING refund without calling gateway directly).
   */
  static async requestRefundByAdmin(
    bookingId: string,
    input: { amountPaise?: number; reason: string },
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

    const amountPaise = input.amountPaise ?? booking.paidPaise;
    if (amountPaise <= 0 || amountPaise > booking.paidPaise) {
      throw badRequest('Invalid refund amount');
    }

    const existingRefund = await prisma.refund.findFirst({
      where: {
        bookingId: booking.id,
        status: { in: [RefundStatus.PENDING, RefundStatus.PROCESSED] },
      },
    });
    if (existingRefund) {
      throw badRequest('A refund is already pending or processed for this booking');
    }

    const refund = await prisma.$transaction(async (tx) => {
      const refund = await tx.refund.create({
        data: {
          bookingId: booking.id,
          paymentTransactionId: booking.transactions[0]?.id ?? null,
          amountPaise,
          currency: booking.currency,
          status: RefundStatus.PENDING,
          reason: input.reason,
          requestedById: auth.userId,
        },
      });

      await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.REFUND_PENDING,
          toPaymentState: PaymentState.REFUND_PENDING,
          actorId: auth.userId,
          reason: `Refund requested: ${input.reason}`,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      await recordAuditLog(
        {
          actorId: auth.userId,
          action: 'REFUND_REQUESTED',
          entityType: 'refund',
          entityId: refund.id,
          afterState: refund,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return refund;
    });

    // Execute the gateway refund immediately when an online captured
    // transaction exists; offline/manual payments stay PENDING for ops.
    const txRecord = booking.transactions[0];
    if (txRecord?.gatewayPaymentId) {
      return this.executeGatewayRefund(refund.id, txRecord.gatewayPaymentId, auth.userId, correlationId);
    }
    return refund;
  }

  /**
   * Super Admin initiates a refund against Razorpay.
   * Stays PENDING / REFUND_PENDING until gateway confirms via webhook or verified fetch.
   */
  static async initiateRefundBySuperAdmin(
    bookingId: string,
    input: { amountPaise?: number; reason: string },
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
    const amountPaise = input.amountPaise ?? booking.paidPaise;
    if (amountPaise <= 0 || amountPaise > booking.paidPaise) {
      throw badRequest('Invalid refund amount');
    }

    const txRecord = booking.transactions[0];
    if (!txRecord) {
      throw badRequest('No captured online payment transaction found for this booking');
    }

    const refund = await prisma.$transaction(async (tx) => {
      const created = await tx.refund.create({
        data: {
          bookingId: booking.id,
          paymentTransactionId: txRecord.id,
          amountPaise,
          currency: booking.currency,
          status: RefundStatus.PENDING,
          reason: input.reason,
          requestedById: auth.userId,
        },
      });

      await StateMachineService.transitionBooking(
        {
          bookingId: booking.id,
          toBookingState: BookingState.REFUND_PENDING,
          toPaymentState: PaymentState.REFUND_PENDING,
          actorId: auth.userId,
          reason: `Super Admin initiated refund: ${input.reason}`,
          ipAddress: auth.ipAddress,
          correlationId,
        },
        tx
      );

      return created;
    });

    return this.executeGatewayRefund(refund.id, txRecord.gatewayPaymentId, auth.userId, correlationId);
  }

  static async executeGatewayRefund(
    refundId: string,
    gatewayPaymentId: string,
    actorId: string | null = null,
    correlationId?: string
  ) {
    const refund = await prisma.refund.findUnique({
      where: { id: refundId },
      include: {
        paymentTransaction: { include: { paymentOrder: true } },
      },
    });
    if (!refund) throw notFound('Refund not found');

    try {
      const gwRefund = await getPaymentGateway().initiateRefund(
        gatewayPaymentId,
        refund.amountPaise,
        { bookingId: refund.bookingId, refundId: refund.id },
        refund.paymentTransaction?.paymentOrder?.gatewayOrderId
      );

      const updated = await prisma.refund.update({
        where: { id: refund.id },
        data: {
          gatewayRefundId: gwRefund.id,
          attempts: refund.attempts + 1,
          lastError: null,
        },
      });

      // Only mark PROCESSED / REFUNDED if gateway explicitly returns processed
      if (gwRefund.status === 'processed') {
        await this.markRefundProcessed(gwRefund.id, refund.amountPaise, actorId, correlationId);
      }

      return updated;
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      logger.error({ refundId: refund.id, err: errMsg }, 'Gateway refund initiation failed');
      return prisma.refund.update({
        where: { id: refund.id },
        data: {
          status: RefundStatus.FAILED,
          attempts: refund.attempts + 1,
          lastError: errMsg,
          nextRetryAt: new Date(Date.now() + 5 * 60 * 1000),
        },
      });
    }
  }

  static async markRefundProcessed(
    gatewayRefundId: string,
    amountPaise: number,
    actorId: string | null = null,
    correlationId?: string
  ) {
    const refund = await prisma.refund.findUnique({
      where: { gatewayRefundId },
      include: { booking: true },
    });
    if (!refund) return null;

    if (refund.status === RefundStatus.PROCESSED) {
      return refund;
    }

    return prisma.$transaction(async (tx) => {
      const updatedRefund = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: RefundStatus.PROCESSED,
          processedAt: new Date(),
          lastError: null,
        },
      });

      const isFull = amountPaise >= refund.booking.paidPaise;
      const nextPaymentState = isFull
        ? PaymentState.REFUNDED
        : PaymentState.PARTIALLY_REFUNDED;

      const nextBookingState =
        refund.booking.bookingState === BookingState.REFUND_PENDING
          ? BookingState.REFUNDED
          : refund.booking.bookingState;

      await StateMachineService.transitionBooking(
        {
          bookingId: refund.bookingId,
          toBookingState: nextBookingState,
          toPaymentState: nextPaymentState,
          actorId,
          reason: `Gateway refund ${gatewayRefundId} processed`,
          correlationId,
        },
        tx
      );

      const refundPayload = {
        referenceCode: refund.booking.referenceCode,
        status: 'PROCESSED',
        amountPaise,
      };
      if (refund.booking.customerPhone) {
        await NotificationService.enqueue(
          {
            bookingId: refund.bookingId,
            recipientUserId: refund.booking.customerId,
            channel: NotificationChannel.SMS,
            template: NotificationTemplate.REFUND_UPDATE,
            recipientAddress: refund.booking.customerPhone,
            payload: refundPayload,
          },
          tx
        );
      }
      if (refund.booking.customerEmail) {
        await NotificationService.enqueue(
          {
            bookingId: refund.bookingId,
            recipientUserId: refund.booking.customerId,
            channel: NotificationChannel.EMAIL,
            template: NotificationTemplate.REFUND_UPDATE,
            recipientAddress: refund.booking.customerEmail,
            payload: refundPayload,
          },
          tx
        );
      }

      return updatedRefund;
    });
  }

  static async createPendingRefundTx(
    tx: Prisma.TransactionClient,
    params: {
      bookingId: string;
      paymentTransactionId: string | null;
      amountPaise: number;
      currency: string;
      reason: string;
      requestedById: string | null;
    }
  ) {
    return tx.refund.create({
      data: {
        bookingId: params.bookingId,
        paymentTransactionId: params.paymentTransactionId,
        amountPaise: params.amountPaise,
        currency: params.currency,
        status: RefundStatus.PENDING,
        reason: params.reason,
        requestedById: params.requestedById,
        nextRetryAt: new Date(),
      },
    });
  }
}
