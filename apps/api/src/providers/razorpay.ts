import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface GatewayOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
  customer?: {
    id?: string;
    name?: string | null;
    phone?: string | null;
    email?: string | null;
  };
  returnUrl?: string;
}

export interface GatewayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
  /** Cashfree JS SDK checkout session id (cashfree only) */
  paymentSessionId?: string;
  /** Cashfree SDK mode: 'sandbox' | 'production' */
  mode?: string;
}

export interface GatewayPaymentResult {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded';
  method?: string;
}

export interface GatewayRefundResult {
  id: string;
  payment_id: string;
  amount: number;
  currency: string;
  status: 'pending' | 'processed' | 'failed';
}

export interface PaymentGateway {
  createOrder(input: GatewayOrderInput): Promise<GatewayOrderResult>;
  /** Mint a fresh checkout session for an existing order (gateways that need it). */
  createSession?(gatewayOrderId: string): Promise<{ paymentSessionId?: string; mode?: string }>;
  fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentResult[]>;
  initiateRefund(
    gatewayPaymentId: string,
    amountPaise: number,
    notes?: Record<string, string>,
    gatewayOrderId?: string
  ): Promise<GatewayRefundResult>;
  fetchRefund(gatewayRefundId: string, gatewayOrderId?: string): Promise<GatewayRefundResult>;
  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean;
}

/**
 * In-memory / deterministic mock Razorpay adapter for automated tests and offline dev.
 */
export class MockRazorpayAdapter implements PaymentGateway {
  private readonly orders = new Map<string, GatewayOrderResult>();
  private readonly paymentsByOrder = new Map<string, GatewayPaymentResult[]>();
  private readonly refunds = new Map<string, GatewayRefundResult>();

  createOrder(input: GatewayOrderInput): Promise<GatewayOrderResult> {
    const order: GatewayOrderResult = {
      id: `order_mock_${crypto.randomBytes(6).toString('hex')}`,
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      status: 'created',
    };
    this.orders.set(order.id, order);
    return Promise.resolve(order);
  }

  fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentResult[]> {
    return Promise.resolve(this.paymentsByOrder.get(gatewayOrderId) ?? []);
  }

  initiateRefund(gatewayPaymentId: string, amountPaise: number): Promise<GatewayRefundResult> {
    const refund: GatewayRefundResult = {
      id: `rfnd_mock_${crypto.randomBytes(6).toString('hex')}`,
      payment_id: gatewayPaymentId,
      amount: amountPaise,
      currency: 'INR',
      status: 'pending',
    };
    this.refunds.set(refund.id, refund);
    return Promise.resolve(refund);
  }

  fetchRefund(gatewayRefundId: string): Promise<GatewayRefundResult> {
    const found = this.refunds.get(gatewayRefundId);
    if (!found) {
      return Promise.resolve({
        id: gatewayRefundId,
        payment_id: 'pay_mock_unknown',
        amount: 0,
        currency: 'INR',
        status: 'pending',
      });
    }
    return Promise.resolve(found);
  }

  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
    const secret =
      env.RAZORPAY_WEBHOOK_SECRET && env.RAZORPAY_WEBHOOK_SECRET.length > 0
        ? env.RAZORPAY_WEBHOOK_SECRET
        : 'test_webhook_secret';
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  // Test helper methods
  seedMockPayment(payment: GatewayPaymentResult): void {
    const list = this.paymentsByOrder.get(payment.order_id) ?? [];
    list.push(payment);
    this.paymentsByOrder.set(payment.order_id, list);
  }

  setMockRefundStatus(refundId: string, status: GatewayRefundResult['status']): void {
    const existing = this.refunds.get(refundId);
    if (existing) {
      existing.status = status;
    }
  }
}

export class RazorpayAdapter implements PaymentGateway {
  private readonly baseUrl = 'https://api.razorpay.com/v1';

  private getAuthHeader(): string {
    if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
      throw new Error('RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required');
    }
    const token = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    return `Basic ${token}`;
  }

  async createOrder(input: GatewayOrderInput): Promise<GatewayOrderResult> {
    const res = await fetch(`${this.baseUrl}/orders`, {
      method: 'POST',
      headers: {
        Authorization: this.getAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: input.amountPaise,
        currency: input.currency,
        receipt: input.receipt,
        notes: input.notes ?? {},
      }),
    });
    if (!res.ok) {
      throw new Error(`Razorpay createOrder failed with status ${res.status}`);
    }
    return (await res.json()) as GatewayOrderResult;
  }

  async fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentResult[]> {
    const res = await fetch(`${this.baseUrl}/orders/${encodeURIComponent(gatewayOrderId)}/payments`, {
      headers: { Authorization: this.getAuthHeader() },
    });
    if (!res.ok) {
      throw new Error(`Razorpay fetchOrderPayments failed with status ${res.status}`);
    }
    const data = (await res.json()) as { items?: GatewayPaymentResult[] };
    return data.items ?? [];
  }

  async initiateRefund(
    gatewayPaymentId: string,
    amountPaise: number,
    notes?: Record<string, string>
  ): Promise<GatewayRefundResult> {
    const res = await fetch(`${this.baseUrl}/payments/${encodeURIComponent(gatewayPaymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: this.getAuthHeader(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountPaise, notes: notes ?? {} }),
    });
    if (!res.ok) {
      throw new Error(`Razorpay initiateRefund failed with status ${res.status}`);
    }
    return (await res.json()) as GatewayRefundResult;
  }

  async fetchRefund(gatewayRefundId: string): Promise<GatewayRefundResult> {
    const res = await fetch(`${this.baseUrl}/refunds/${encodeURIComponent(gatewayRefundId)}`, {
      headers: { Authorization: this.getAuthHeader() },
    });
    if (!res.ok) {
      throw new Error(`Razorpay fetchRefund failed with status ${res.status}`);
    }
    return (await res.json()) as GatewayRefundResult;
  }

  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
    if (!env.RAZORPAY_WEBHOOK_SECRET) {
      return false;
    }
    const expected = crypto
      .createHmac('sha256', env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');
    const sigBuf = Buffer.from(signature, 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');
    if (sigBuf.length !== expBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }
}

/**
 * Cashfree Payment Gateway adapter (PG APIs, API version 2025-01-01).
 * Docs: https://www.cashfree.com/docs/api-reference/payments/latest
 */
export class CashfreeAdapter implements PaymentGateway {
  private readonly baseUrl =
    env.CASHFREE_ENV === 'production'
      ? 'https://api.cashfree.com/pg'
      : 'https://sandbox.cashfree.com/pg';
  private readonly apiVersion = '2025-01-01';

  private headers(): Record<string, string> {
    if (!env.CASHFREE_APP_ID || !env.CASHFREE_SECRET_KEY) {
      throw new Error('CASHFREE_APP_ID and CASHFREE_SECRET_KEY are required');
    }
    return {
      'Content-Type': 'application/json',
      'x-client-id': env.CASHFREE_APP_ID,
      'x-client-secret': env.CASHFREE_SECRET_KEY,
      'x-api-version': this.apiVersion,
    };
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Cashfree ${init?.method ?? 'GET'} ${path} failed (${res.status}): ${body.slice(0, 300)}`);
    }
    return (await res.json()) as T;
  }

  async createOrder(input: GatewayOrderInput): Promise<GatewayOrderResult> {
    const phone = input.customer?.phone?.replace(/\D/g, '').slice(-10) || '9999999999';
    const customerId =
      (input.customer?.id ?? input.receipt).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 50) ||
      'guest';
    const body = {
      order_id: input.receipt.slice(0, 50),
      order_amount: input.amountPaise / 100,
      order_currency: input.currency,
      customer_details: {
        customer_id: customerId,
        customer_phone: phone,
        ...(input.customer?.email ? { customer_email: input.customer.email } : {}),
        ...(input.customer?.name ? { customer_name: input.customer.name } : {}),
      },
      order_meta: {
        return_url:
          input.returnUrl ??
          `${env.PUBLIC_WEB_URL}/payment/cashfree-return?order_id={order_id}`,
        notify_url: undefined,
      },
      order_note: input.notes ? JSON.stringify(input.notes).slice(0, 200) : undefined,
    };
    const data = await this.request<{
      order_id: string;
      cf_order_id?: string;
      order_status?: string;
      payment_session_id?: string;
    }>('/orders', { method: 'POST', body: JSON.stringify(body) });

    return {
      id: data.order_id ?? input.receipt,
      amount: input.amountPaise,
      currency: input.currency,
      receipt: input.receipt,
      status: 'created',
      paymentSessionId: data.payment_session_id,
      mode: env.CASHFREE_ENV,
    };
  }

  async createSession(gatewayOrderId: string) {
    // Cashfree has no dedicated session endpoint — the order resource
    // returns the current payment_session_id for the JS SDK checkout.
    const data = await this.request<{ payment_session_id?: string }>(
      `/orders/${encodeURIComponent(gatewayOrderId)}`
    );
    return { paymentSessionId: data.payment_session_id, mode: env.CASHFREE_ENV };
  }

  async fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentResult[]> {
    const items = await this.request<
      Array<{
        cf_payment_id: string;
        order_id: string;
        payment_status: string;
        payment_amount: number;
        payment_currency: string;
        payment_group?: string;
        is_captured?: boolean;
      }>
    >(`/orders/${encodeURIComponent(gatewayOrderId)}/payments`);
    return (items ?? []).map((p) => ({
      id: p.cf_payment_id,
      order_id: p.order_id,
      amount: Math.round(p.payment_amount * 100),
      currency: p.payment_currency,
      status:
        p.payment_status === 'SUCCESS' && p.is_captured !== false
          ? ('captured' as const)
          : p.payment_status === 'FAILED' || p.payment_status === 'CANCELLED'
            ? ('failed' as const)
            : ('created' as const),
      method: p.payment_group,
    }));
  }

  async initiateRefund(
    gatewayPaymentId: string,
    amountPaise: number,
    notes?: Record<string, string>,
    gatewayOrderId?: string
  ): Promise<GatewayRefundResult> {
    const orderId = gatewayOrderId ?? gatewayPaymentId;
    const refundId = `rfnd_${Date.now().toString(36)}${crypto.randomBytes(3).toString('hex')}`;
    const data = await this.request<{
      cf_refund_id?: string;
      refund_id?: string;
      refund_status?: string;
      refund_amount?: number;
    }>(`/orders/${encodeURIComponent(orderId)}/refunds`, {
      method: 'POST',
      headers: { 'x-idempotency-key': refundId },
      body: JSON.stringify({
        refund_amount: amountPaise / 100,
        refund_id: refundId,
        refund_note: notes ? JSON.stringify(notes).slice(0, 100) : undefined,
        refund_speed: 'STANDARD',
      }),
    });
    const status =
      data.refund_status === 'SUCCESS'
        ? ('processed' as const)
        : data.refund_status === 'FAILED' || data.refund_status === 'REJECTED'
          ? ('failed' as const)
          : ('pending' as const);
    return {
      id: data.refund_id ?? data.cf_refund_id ?? '',
      payment_id: gatewayPaymentId,
      amount: amountPaise,
      currency: 'INR',
      status,
    };
  }

  async fetchRefund(gatewayRefundId: string, gatewayOrderId?: string): Promise<GatewayRefundResult> {
    if (!gatewayOrderId) {
      return { id: gatewayRefundId, payment_id: '', amount: 0, currency: 'INR', status: 'pending' };
    }
    const data = await this.request<{ refund_status?: string; refund_amount?: number }>(
      `/orders/${encodeURIComponent(gatewayOrderId)}/refunds/${encodeURIComponent(gatewayRefundId)}`
    );
    return {
      id: gatewayRefundId,
      payment_id: '',
      amount: Math.round((data.refund_amount ?? 0) * 100),
      currency: 'INR',
      status:
        data.refund_status === 'SUCCESS'
          ? 'processed'
          : data.refund_status === 'FAILED' ||
              data.refund_status === 'REJECTED' ||
              data.refund_status === 'CANCELLED'
            ? 'failed'
            : 'pending',
    };
  }

  verifyWebhookSignature(rawBody: Buffer | string, signature: string): boolean {
    // Cashfree signs timestamp+body and sends both in dedicated headers;
    // this interface only receives the signature, so verification happens
    // in the cashfree webhook route which has access to headers.
    return false;
  }
}

let activeGateway: PaymentGateway =
  env.PAYMENT_GATEWAY === 'razorpay'
    ? new RazorpayAdapter()
    : env.PAYMENT_GATEWAY === 'cashfree'
      ? new CashfreeAdapter()
      : new MockRazorpayAdapter();

export function getPaymentGateway(): PaymentGateway {
  return activeGateway;
}

export function setPaymentGateway(gateway: PaymentGateway): void {
  activeGateway = gateway;
}
