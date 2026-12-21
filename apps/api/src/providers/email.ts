import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';
import type { NotificationTemplate } from '@romeo/shared';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface EmailSendResult {
  provider: string;
  messageId: string | null;
  accepted: boolean;
}

export interface EmailProvider {
  sendEmail(message: EmailMessage): Promise<EmailSendResult>;
}

const TEMPLATE_SUBJECTS: Record<NotificationTemplate, string> = {
  BOOKING_CONFIRMED: 'Booking confirmed',
  REQUEST_RECEIVED: 'Booking request received',
  REQUEST_APPROVED: 'Booking request approved',
  REQUEST_REJECTED: 'Booking request update',
  PAYMENT_FAILED: 'Payment failed',
  BOOKING_CANCELLED: 'Booking cancelled',
  REFUND_UPDATE: 'Refund update',
  CHAT_MESSAGE: 'New message',
};

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Renders a notification template + payload into subject/plain text/HTML.
 * Never includes OTPs, card data or secrets — payloads are booking metadata only.
 */
export function renderTemplatedEmail(
  template: NotificationTemplate,
  payload: Record<string, unknown>
): { subject: string; text: string; html: string } {
  const subject = TEMPLATE_SUBJECTS[template] ?? 'Booking update';
  const rows = Object.entries(payload).filter(
    ([, v]) => v !== null && v !== undefined && v !== ''
  );
  const text = [`${subject}.`, '', ...rows.map(([k, v]) => `${k}: ${String(v)}`)].join('\n');
  const htmlRows = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 12px 4px 0;color:#5c6b63">${escapeHtml(k)}</td><td style="padding:4px 0"><strong>${escapeHtml(v)}</strong></td></tr>`
    )
    .join('');
  const html = `<div style="font-family:system-ui,sans-serif;max-width:520px"><h2 style="color:#1f6b4a">${escapeHtml(subject)}</h2><table>${htmlRows}</table><p style="color:#5c6b63;font-size:12px">Roamio Farmstay</p></div>`;
  return { subject, text, html };
}

/**
 * Mock email adapter for local dev/testing. Never logs recipient or body.
 */
export class MockEmailAdapter implements EmailProvider {
  sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    logger.info({ subject: message.subject }, 'Email dispatched via mock provider');
    return Promise.resolve({
      provider: 'mock',
      messageId: `mock_email_${Date.now().toString(36)}`,
      accepted: true,
    });
  }
}

/**
 * SMTP adapter (nodemailer). Requires EMAIL_PROVIDER=smtp and SMTP_* env vars.
 */
export class SmtpEmailAdapter implements EmailProvider {
  private transport: ReturnType<typeof nodemailer.createTransport> | null = null;

  private getTransport(): ReturnType<typeof nodemailer.createTransport> {
    if (!env.SMTP_HOST) {
      throw new Error('SMTP_HOST must be configured when EMAIL_PROVIDER=smtp');
    }
    if (!this.transport) {
      this.transport = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_PORT === 465,
        auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
      });
    }
    return this.transport;
  }

  async sendEmail(message: EmailMessage): Promise<EmailSendResult> {
    const info = await this.getTransport().sendMail({
      from: env.EMAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    return {
      provider: 'smtp',
      messageId: info.messageId ?? null,
      accepted: info.accepted === true || (Array.isArray(info.accepted) && info.accepted.length > 0),
    };
  }
}

let activeEmailProvider: EmailProvider =
  env.EMAIL_PROVIDER === 'smtp' ? new SmtpEmailAdapter() : new MockEmailAdapter();

export function getEmailProvider(): EmailProvider {
  return activeEmailProvider;
}

export function setEmailProvider(provider: EmailProvider): void {
  activeEmailProvider = provider;
}

export function resetEmailProvider(): void {
  activeEmailProvider = new MockEmailAdapter();
}
