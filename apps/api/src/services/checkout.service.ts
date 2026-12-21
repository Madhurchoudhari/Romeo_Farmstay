import crypto from 'node:crypto';
import { BookingMode, BookingState, HoldStatus, NotificationChannel, PaymentState, type Prisma } from '@prisma/client';
import {
  ErrorCode,
  NotificationTemplate,
  SETTING_KEYS,
  type CheckoutInput,
} from '@romeo/shared';
import { formatUtcDateIso } from '../lib/date.js';
import { env } from '../config/env.js';
import { AppError, badRequest, conflict, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import { recordAuditLog } from './audit.service.js';
import { DayUseService } from './dayUse.service.js';
import { NotificationService } from './notification.service.js';
import { PricingService } from './pricing.service.js';
import { SettingsService } from './settings.service.js';

export interface CheckoutResponse {
  bookingId: string;
  referenceCode: string;
  booking_state: BookingState;
  payment_state: PaymentState;
  booking_mode: BookingMode;
  amount_due_now: number;
  amount_due_later: number;
  total_paise: number;
  currency: string;
  expires_at: string | null;
  razorpayOrder: {
    id: string;
    amount: number;
    currency: string;
    paymentSessionId?: string;
    mode?: string;
  } | null;
}

export class CheckoutService {
  static async checkout(
    input: CheckoutInput,
    actorUserId: string,
    meta: { ipAddress: string; correlationId?: string }
  ): Promise<CheckoutResponse> {
    // 1. Idempotency check (double-click safe)
    if (input.idempotencyKey) {
      const existing = await prisma.booking.findUnique({
        where: { idempotencyKey: input.idempotencyKey },
        include: {
          paymentOrders: { orderBy: { createdAt: 'desc' }, take: 1 },
        },
      });
      if (existing) {
        const order = existing.paymentOrders[0] ?? null;
        return {
          bookingId: existing.id,
          referenceCode: existing.referenceCode,
          booking_state: existing.bookingState,
          payment_state: existing.paymentState,
          booking_mode: existing.bookingMode,
          amount_due_now: existing.amountDueNow,
          amount_due_later: existing.amountDueLater,
          total_paise: existing.totalPaise,
          currency: existing.currency,
          expires_at: existing.expiresAt ? existing.expiresAt.toISOString() : null,
          razorpayOrder: order
            ? {
                id: order.gatewayOrderId,
                amount: order.amountPaise,
                currency: order.currency,
              }
            : null,
        };
      }
    }

    const now = new Date();
    const hold = await prisma.inventoryHold.findUnique({
      where: { id: input.holdId },
      include: {
        farmhouse: true,
        booking: { select: { id: true } },
        slotUsages: { include: { slot: { select: { id: true, farmhouseId: true } } } },
      },
    });

    if (!hold) {
      throw notFound('Inventory hold not found');
    }
    if (hold.booking) {
      throw conflict('Inventory hold has already been converted to a booking');
    }
    if (hold.status !== HoldStatus.ACTIVE || hold.expiresAt <= now) {
      throw conflict('Inventory hold has expired', ErrorCode.DATE_CONFLICT);
    }

    const checkInIso = formatUtcDateIso(hold.checkIn);
    const checkOutIso = formatUtcDateIso(hold.checkOut);
    const holdSlotUsages = hold.slotUsages.map((u) => ({
      slotId: u.slotId,
      date: formatUtcDateIso(u.usageDate),
    }));

    // 2. Re-validate availability (excluding this hold itself) and capacity on the server
    if (hold.bookingKind === 'DAY_USE') {
      const slotCheck = await DayUseService.checkSlotUsagesAvailability(
        hold.farmhouseId,
        holdSlotUsages,
        prisma,
        now,
        { holdId: hold.id }
      );
      if (!slotCheck.available) {
        throw conflict('Selected slot is no longer available', ErrorCode.DATE_CONFLICT);
      }
    } else {
      const conflicts = await prisma.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM bookings
        WHERE farmhouse_id = ${hold.farmhouseId}::uuid
          AND booking_state IN ('HOLD', 'PENDING_PAYMENT', 'REQUESTED', 'APPROVED', 'CONFIRMED', 'CHECKED_IN')
          AND booking_kind = 'OVERNIGHT'
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        UNION ALL
        SELECT id FROM date_blocks
        WHERE farmhouse_id = ${hold.farmhouseId}::uuid
          AND stay_range && daterange(${checkInIso}::date, ${checkOutIso}::date, '[)')
        LIMIT 1
      `;
      if (conflicts.length > 0) {
        throw conflict('Selected dates are no longer available', ErrorCode.DATE_CONFLICT);
      }

      if (holdSlotUsages.length > 0) {
        const slotCheck = await DayUseService.checkSlotUsagesAvailability(
          hold.farmhouseId,
          holdSlotUsages,
          prisma,
          now,
          { holdId: hold.id }
        );
        if (!slotCheck.available) {
          throw conflict('Selected slot is no longer available', ErrorCode.DATE_CONFLICT);
        }
      }
    }

    const totalCapacity =
      hold.farmhouse.maxGuests +
      (hold.farmhouse.allowExtraGuests ? hold.farmhouse.extraGuestLimit : 0);
    if (hold.guestCount > totalCapacity) {
      throw badRequest('Guest count exceeds farmhouse capacity');
    }

    // 3. Re-calculate quote & fetch policy snapshot
    const [quote, defaultCancelPolicy, requestExpiryMinutes, activePolicy] = await Promise.all([
      PricingService.calculateQuote({
        farmhouseId: hold.farmhouseId,
        checkIn: checkInIso,
        checkOut: checkOutIso,
        guestCount: hold.guestCount,
        couponCode: input.couponCode,
        addOnIds: input.addOnIds,
        bookingKind: hold.bookingKind,
        slotUsages: holdSlotUsages,
      }),
      SettingsService.getSetting(
        SETTING_KEYS.CANCELLATION_POLICY_DEFAULTS,
        { freeCancellationHoursBeforeCheckIn: 48, lateFeePercent: 50, noShowFeePercent: 100 },
        hold.farmhouseId
      ),
      SettingsService.getSetting<number>(SETTING_KEYS.REQUEST_EXPIRY_MINUTES, 1440, hold.farmhouseId),
      prisma.farmhousePolicy.findFirst({
        where: { farmhouseId: hold.farmhouseId, isActive: true },
        orderBy: { version: 'desc' },
      }),
    ]);

    const policySnapshot = activePolicy
      ? {
          version: activePolicy.version,
          cancellationRules: activePolicy.cancellationRules,
          houseRules: activePolicy.houseRules,
        }
      : { version: 1, cancellationRules: defaultCancelPolicy };

    const referenceCode = `RF-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const mode = hold.farmhouse.bookingMode;
    const skipPayment = env.DEMO_SKIP_PAYMENT;

    // 4. For INSTANT mode, create gateway order before committing PENDING_PAYMENT booking
    let gatewayOrder: {
      id: string;
      amount: number;
      currency: string;
      receipt: string;
      paymentSessionId?: string;
      mode?: string;
    } | null = null;
    if (mode === BookingMode.INSTANT && !skipPayment) {
      try {
        const order = await getPaymentGateway().createOrder({
          amountPaise: quote.amountDueNow,
          currency: quote.currency,
          receipt: referenceCode,
          notes: {
            farmhouseId: hold.farmhouseId,
            referenceCode,
          },
          customer: {
            id: actorUserId,
            name: input.name,
            phone: input.phone,
            email: input.email ?? null,
          },
        });
        gatewayOrder = {
          id: order.id,
          amount: order.amount,
          currency: order.currency,
          receipt: order.receipt,
          paymentSessionId: order.paymentSessionId,
          mode: order.mode,
        };
      } catch {
        throw new AppError(
          502,
          ErrorCode.INTERNAL_ERROR,
          'Payment gateway is temporarily unavailable. Please try again.'
        );
      }
    }

    const expiresAt = skipPayment
      ? hold.expiresAt
      : mode === BookingMode.INSTANT
        ? hold.expiresAt
        : new Date(now.getTime() + requestExpiryMinutes * 60 * 1000);

    const initialBookingState = skipPayment
      ? BookingState.CONFIRMED
      : mode === BookingMode.INSTANT
        ? BookingState.PENDING_PAYMENT
        : BookingState.REQUESTED;
    const initialPaymentState = skipPayment
      ? PaymentState.PAID
      : mode === BookingMode.INSTANT
        ? PaymentState.INITIATED
        : PaymentState.NOT_STARTED;

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Convert hold atomically
        await tx.inventoryHold.update({
          where: { id: hold.id },
          data: { status: HoldStatus.CONVERTED },
        });

        const booking = await tx.booking.create({
          data: {
            referenceCode,
            farmhouseId: hold.farmhouseId,
            customerId: actorUserId,
            holdId: hold.id,
            checkIn: hold.checkIn,
            checkOut: hold.checkOut,
            guestCount: hold.guestCount,
            bookingKind: hold.bookingKind,
            bookingState: initialBookingState,
            paymentState: initialPaymentState,
            bookingMode: mode,
            currency: quote.currency,
            totalPaise: quote.totalPaise,
            amountDueNow: skipPayment ? 0 : quote.amountDueNow,
            amountDueLater: skipPayment ? 0 : quote.amountDueLater,
            paidPaise: skipPayment ? quote.totalPaise : 0,
            customerName: input.name,
            customerPhone: input.phone,
            customerEmail: input.email ?? null,
            priceSnapshot: JSON.parse(JSON.stringify(quote)) as Prisma.InputJsonValue,
            policySnapshot: JSON.parse(JSON.stringify(policySnapshot)) as Prisma.InputJsonValue,
            expiresAt,
            idempotencyKey: input.idempotencyKey ?? null,
          },
        });

        // Move the hold's slot usages onto the new booking
        if (hold.slotUsages.length > 0) {
          await tx.slotUsage.updateMany({
            where: { holdId: hold.id },
            data: { holdId: null, bookingId: booking.id },
          });
        }

        await tx.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromState: BookingState.HOLD,
            toState: initialBookingState,
            changedById: actorUserId,
            reason: skipPayment
              ? 'Demo checkout — payment bypassed'
              : mode === BookingMode.INSTANT
                ? 'Instant checkout initiated'
                : 'Request-to-Book submitted',
          },
        });

        if (gatewayOrder) {
          await tx.paymentOrder.create({
            data: {
              bookingId: booking.id,
              gateway:
                env.PAYMENT_GATEWAY === 'cashfree'
                  ? 'CASHFREE'
                  : env.PAYMENT_GATEWAY === 'razorpay'
                    ? 'RAZORPAY'
                    : 'MOCK',
              gatewayOrderId: gatewayOrder.id,
              amountPaise: gatewayOrder.amount,
              currency: gatewayOrder.currency,
              status: PaymentState.INITIATED,
              receipt: gatewayOrder.receipt,
            },
          });
        }

        if (skipPayment) {
          const confirmedPayload = {
            referenceCode,
            farmhouseName: hold.farmhouse.name,
            checkIn: checkInIso,
            checkOut: checkOutIso,
          };
          if (input.phone) {
            await NotificationService.enqueue(
              {
                bookingId: booking.id,
                recipientUserId: actorUserId,
                channel: NotificationChannel.SMS,
                template: NotificationTemplate.BOOKING_CONFIRMED,
                recipientAddress: input.phone,
                payload: confirmedPayload,
              },
              tx
            );
          }
          if (input.email) {
            await NotificationService.enqueue(
              {
                bookingId: booking.id,
                recipientUserId: actorUserId,
                channel: NotificationChannel.EMAIL,
                template: NotificationTemplate.BOOKING_CONFIRMED,
                recipientAddress: input.email,
                payload: confirmedPayload,
              },
              tx
            );
          }
        } else if (mode === BookingMode.REQUEST_TO_BOOK) {
          const requestPayload = { referenceCode, farmhouseName: hold.farmhouse.name };
          await NotificationService.enqueue(
            {
              bookingId: booking.id,
              recipientUserId: actorUserId,
              channel: NotificationChannel.SMS,
              template: NotificationTemplate.REQUEST_RECEIVED,
              recipientAddress: input.phone,
              payload: requestPayload,
            },
            tx
          );
          if (input.email) {
            await NotificationService.enqueue(
              {
                bookingId: booking.id,
                recipientUserId: actorUserId,
                channel: NotificationChannel.EMAIL,
                template: NotificationTemplate.REQUEST_RECEIVED,
                recipientAddress: input.email,
                payload: requestPayload,
              },
              tx
            );
          }
        }

        await recordAuditLog(
          {
            actorId: actorUserId,
            action: 'CHECKOUT_CREATED',
            entityType: 'booking',
            entityId: booking.id,
            afterState: {
              referenceCode,
              bookingState: booking.bookingState,
              paymentState: booking.paymentState,
              totalPaise: booking.totalPaise,
            },
            ipAddress: meta.ipAddress,
            correlationId: meta.correlationId,
          },
          tx
        );

        return booking;
      });

      return {
        bookingId: created.id,
        referenceCode: created.referenceCode,
        booking_state: created.bookingState,
        payment_state: created.paymentState,
        booking_mode: created.bookingMode,
        amount_due_now: created.amountDueNow,
        amount_due_later: created.amountDueLater,
        total_paise: created.totalPaise,
        currency: created.currency,
        expires_at: created.expiresAt ? created.expiresAt.toISOString() : null,
        razorpayOrder: gatewayOrder
          ? {
              id: gatewayOrder.id,
              amount: gatewayOrder.amount,
              currency: gatewayOrder.currency,
              paymentSessionId: gatewayOrder.paymentSessionId,
              mode: gatewayOrder.mode,
            }
          : null,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (
        msg.includes('23P01') ||
        msg.includes('40P01') ||
        msg.includes('no_overlapping_active_bookings')
      ) {
        throw conflict('Selected dates are no longer available', ErrorCode.DATE_CONFLICT);
      }
      throw err;
    }
  }
}
