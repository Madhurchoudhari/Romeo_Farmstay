import crypto from 'node:crypto';
import {
  PaymentState,
  RoleName,
  type CreatePaymentLinkInput,
  type ListPaymentLinksQuery,
} from '@romeo/shared';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { TenantScopeService } from './tenantAccess.service.js';
import { getPaymentGateway } from '../providers/razorpay.js';
import { env } from '../config/env.js';
import { recordAuditLog } from './audit.service.js';
import type { AuthContext } from '../types/express.js';

const DEFAULT_EXPIRY_HOURS = 72;
const TOKEN_BYTES = 24;
const linkVerifyLimiter = new Map<string, number>();

export interface PaymentLinkPublicView {
  token: string;
  status: string;
  amountPaise: number;
  currency: string;
  note: string | null;
  guestName: string | null;
  expiresAt: string;
  paidAt: string | null;
  farmhouse: { name: string; slug: string; city: string | null };
  bookingReference: string | null;
}

function toPublicView(link: {
  token: string;
  status: string;
  amountPaise: number;
  currency: string;
  note: string | null;
  guestName: string | null;
  expiresAt: Date;
  paidAt: Date | null;
  farmhouse: { name: string; slug: string; city: string | null };
  booking: { referenceCode: string } | null;
}): PaymentLinkPublicView {
  return {
    token: link.token,
    status: link.status,
    amountPaise: link.amountPaise,
    currency: link.currency,
    note: link.note,
    guestName: link.guestName,
    expiresAt: link.expiresAt.toISOString(),
    paidAt: link.paidAt?.toISOString() ?? null,
    farmhouse: link.farmhouse,
    bookingReference: link.booking?.referenceCode ?? null,
  };
}

const LINK_INCLUDE = {
  farmhouse: { select: { name: true, slug: true, city: true } },
  booking: { select: { referenceCode: true } },
} as const;

export class PaymentLinkService {
  static async create(auth: AuthContext, input: CreatePaymentLinkInput) {
    // Resolve farmhouse: explicit id, else the actor's first assigned farmhouse
    let farmhouseId = input.farmhouseId;
    if (!farmhouseId) {
      const assigned = await prisma.adminFarmhouseAssignment.findMany({
        where: { userId: auth.userId },
        select: { farmhouseId: true },
        take: 2,
      });
      if (assigned.length !== 1) {
        throw badRequest('farmhouseId is required');
      }
      farmhouseId = assigned[0]!.farmhouseId;
    }
    TenantScopeService.assertFarmhouseAccess(auth, farmhouseId);

    const farmhouse = await prisma.farmhouse.findUnique({
      where: { id: farmhouseId },
      select: { id: true, isActive: true },
    });
    if (!farmhouse) throw notFound('Farmhouse not found');
    if (!farmhouse.isActive) throw badRequest('Farmhouse is not active');

    if (input.bookingId) {
      const booking = await prisma.booking.findFirst({
        where: { id: input.bookingId, farmhouseId },
        select: { id: true },
      });
      if (!booking) throw notFound('Booking not found for this farmhouse');
    }

    const token = crypto.randomBytes(TOKEN_BYTES).toString('base64url');
    const expiresAt = new Date(
      Date.now() + (input.expiresInHours ?? DEFAULT_EXPIRY_HOURS) * 3600 * 1000
    );

    const link = await prisma.paymentLink.create({
      data: {
        token,
        farmhouseId,
        bookingId: input.bookingId ?? null,
        createdById: auth.userId,
        amountPaise: Math.round(input.amountRupees * 100),
        note: input.note ?? null,
        guestName: input.guestName ?? null,
        guestPhone: input.guestPhone ?? null,
        expiresAt,
      },
      include: { farmhouse: { select: { name: true } } },
    });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'PAYMENT_LINK_CREATED',
      entityType: 'payment_link',
      entityId: link.id,
      afterState: {
        token: link.token,
        farmhouseId,
        amountPaise: link.amountPaise,
        bookingId: input.bookingId ?? null,
      },
      ipAddress: auth.ipAddress,
    });

    return link;
  }

  static async list(auth: AuthContext, query: ListPaymentLinksQuery) {
    const isSuperAdmin = auth.roles.includes(RoleName.SUPER_ADMIN);
    const where: Prisma.PaymentLinkWhereInput = {};

    if (!isSuperAdmin) {
      const assigned = await prisma.adminFarmhouseAssignment.findMany({
        where: { userId: auth.userId },
        select: { farmhouseId: true },
      });
      const ids = assigned.map((a) => a.farmhouseId);
      if (query.farmhouseId) {
        TenantScopeService.assertFarmhouseAccess(auth, query.farmhouseId);
        where.farmhouseId = query.farmhouseId;
      } else {
        where.farmhouseId = { in: ids };
      }
    } else if (query.farmhouseId) {
      where.farmhouseId = query.farmhouseId;
    }

    if (query.status && query.status !== 'ALL') where.status = query.status;

    const [data, total] = await Promise.all([
      prisma.paymentLink.findMany({
        where,
        include: {
          farmhouse: { select: { name: true, slug: true } },
          booking: { select: { referenceCode: true } },
          creator: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      }),
      prisma.paymentLink.count({ where }),
    ]);

    return {
      data,
      meta: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.limit)),
      },
    };
  }

  static async cancel(auth: AuthContext, id: string) {
    const link = await prisma.paymentLink.findUnique({ where: { id } });
    if (!link) throw notFound('Payment link not found');
    TenantScopeService.assertFarmhouseAccess(auth, link.farmhouseId);
    if (link.status !== 'ACTIVE') {
      throw conflict(`Payment link is already ${link.status.toLowerCase()}`);
    }

    const updated = await prisma.paymentLink.update({
      where: { id },
      data: { status: 'CANCELLED' },
    });

    await recordAuditLog({
      actorId: auth.userId,
      action: 'PAYMENT_LINK_CANCELLED',
      entityType: 'payment_link',
      entityId: id,
      beforeState: { status: link.status },
      afterState: { status: 'CANCELLED' },
      ipAddress: auth.ipAddress,
    });

    return updated;
  }

  // ---------- Public (customer-facing) ----------

  private static async getActiveLink(token: string) {
    const link = await prisma.paymentLink.findUnique({
      where: { token },
      include: LINK_INCLUDE,
    });
    if (!link) throw notFound('Payment link not found');

    if (link.status === 'ACTIVE' && link.expiresAt.getTime() < Date.now()) {
      await prisma.paymentLink.update({
        where: { id: link.id },
        data: { status: 'EXPIRED' },
      });
      return { ...link, status: 'EXPIRED' };
    }
    return link;
  }

  static async getPublic(token: string): Promise<PaymentLinkPublicView> {
    let link = await this.getActiveLink(token);

    // Server-side verify (rate-limited): marks the link paid by asking the
    // gateway directly — covers environments where webhooks can't reach us.
    if (link.status === 'ACTIVE' && link.gatewayOrderId) {
      const last = linkVerifyLimiter.get(link.id) ?? 0;
      if (Date.now() - last > 5000) {
        linkVerifyLimiter.set(link.id, Date.now());
        try {
          const payments = await getPaymentGateway().fetchOrderPayments(link.gatewayOrderId);
          const captured = payments.find(
            (p) =>
              p.status === 'captured' &&
              p.amount === link.amountPaise &&
              p.currency === link.currency
          );
          if (captured) {
            await this.markPaidFromWebhook({
              gatewayOrderId: link.gatewayOrderId,
              gatewayPaymentId: captured.id,
              amountPaise: captured.amount,
              currency: captured.currency,
              method: captured.method,
            });
            link = await this.getActiveLink(token);
          }
        } catch {
          // Verification is best-effort — webhook/retry will catch up
        }
      }
    }

    return toPublicView(link);
  }

  /** Creates (or reuses) a gateway order for an active link. */
  static async createPublicOrder(token: string) {
    const link = await this.getActiveLink(token);
    if (link.status !== 'ACTIVE') {
      throw conflict(`This payment link is ${link.status.toLowerCase()}`);
    }

    // Reuse an existing gateway order if present (idempotent retries)
    let gatewayOrderId = link.gatewayOrderId;
    let paymentSessionId: string | undefined;
    let mode: string | undefined;
    if (!gatewayOrderId) {
      const order = await getPaymentGateway().createOrder({
        amountPaise: link.amountPaise,
        currency: link.currency,
        receipt: `PL-${link.token.slice(0, 24)}`,
        notes: { paymentLinkToken: link.token, farmhouseId: link.farmhouseId },
        customer: {
          id: link.id,
          name: link.guestName,
          phone: link.guestPhone,
        },
      });
      const updated = await prisma.paymentLink.update({
        where: { id: link.id },
        data: { gatewayOrderId: order.id },
      });
      gatewayOrderId = updated.gatewayOrderId;
      paymentSessionId = order.paymentSessionId;
      mode = order.mode;
    } else {
      // Reused gateway order — mint a fresh checkout session (Cashfree sessions
      // are short-lived; Razorpay orders are reusable as-is).
      const gw = getPaymentGateway();
      if (gw.createSession) {
        const session = await gw.createSession(gatewayOrderId);
        paymentSessionId = session.paymentSessionId;
        mode = session.mode;
      }
    }
    if (!gatewayOrderId) {
      throw new Error('Failed to create gateway order for payment link');
    }

    return {
      orderId: gatewayOrderId,
      amount: link.amountPaise,
      currency: link.currency,
      paymentSessionId,
      mode,
    };
  }

  /**
   * Dev-only: simulate a successful payment when the mock gateway is active.
   * Never available when PAYMENT_GATEWAY=razorpay.
   */
  static async devConfirmPayment(token: string) {
    if (env.PAYMENT_GATEWAY !== 'mock') {
      throw notFound('Route not found');
    }
    const order = await this.createPublicOrder(token);
    await this.markPaidFromWebhook({
      gatewayOrderId: order.orderId,
      gatewayPaymentId: `pay_mock_dev_${crypto.randomBytes(8).toString('hex')}`,
      amountPaise: order.amount,
      currency: order.currency,
      method: 'mock',
    });
    return this.getPublic(token);
  }

  /**
   * Marks a link paid after a verified gateway capture (webhook path).
   * Idempotent — safe to call multiple times for the same payment.
   */
  static async markPaidFromWebhook(params: {
    gatewayOrderId: string;
    gatewayPaymentId: string;
    amountPaise: number;
    currency: string;
    method?: string;
  }): Promise<boolean> {
    const link = await prisma.paymentLink.findUnique({
      where: { gatewayOrderId: params.gatewayOrderId },
    });
    if (!link) return false;
    if (link.status === 'PAID') return true;
    if (params.amountPaise !== link.amountPaise || params.currency !== link.currency) {
      return false;
    }

    await prisma.$transaction(async (tx) => {
      await tx.paymentLink.update({
        where: { id: link.id },
        data: {
          status: 'PAID',
          paidAt: new Date(),
          gatewayPaymentId: params.gatewayPaymentId,
        },
      });

      await tx.paymentTransaction.upsert({
        where: { gatewayPaymentId: params.gatewayPaymentId },
        update: { status: PaymentState.CAPTURED },
        create: {
          bookingId: link.bookingId,
          gatewayPaymentId: params.gatewayPaymentId,
          amountPaise: params.amountPaise,
          currency: params.currency,
          method: params.method ?? null,
          status: PaymentState.CAPTURED,
          rawMetadata: { source: 'payment_link', token: link.token } as Prisma.InputJsonValue,
        },
      });

      // If linked to a booking, reflect the collected amount on it
      if (link.bookingId) {
        await tx.booking.update({
          where: { id: link.bookingId },
          data: {
            paidPaise: { increment: params.amountPaise },
            paymentState: PaymentState.PAID,
          },
        });
      }
    });

    return true;
  }
}
