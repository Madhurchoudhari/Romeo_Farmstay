import crypto from 'node:crypto';
import { env } from '../config/env.js';

export interface GatewayOrderInput {
  amountPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}

export interface GatewayOrderResult {
  id: string;
  amount: number;
  currency: string;
  receipt: string;
  status: string;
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
  fetchOrderPayments(gatewayOrderId: string): Promise<GatewayPaymentResult[]>;
  initiateRefund(gatewayPaymentId: string, amountPaise: number, notes?: Record<string, string>): Promise<GatewayRefundResult>;
  fetchRefund(gatewayRefundId: string): Promise<GatewayRefundResult>;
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

let activeGateway: PaymentGateway =
  env.PAYMENT_GATEWAY === 'razorpay' ? new RazorpayAdapter() : new MockRazorpayAdapter();

export function getPaymentGateway(): PaymentGateway {
  return activeGateway;
}

export function setPaymentGateway(gateway: PaymentGateway): void {
  activeGateway = gateway;
}
