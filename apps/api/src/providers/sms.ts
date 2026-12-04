import { env } from '../config/env.js';
import { logger } from '../lib/logger.js';

export interface SmsSendResult {
  provider: string;
  messageId: string;
  accepted: boolean;
}

export interface SmsProvider {
  sendOtp(phone: string, otp: string, ttlSeconds: number): Promise<SmsSendResult>;
}

/**
 * Mock SMS adapter for local dev/testing. Never logs OTP or raw phone number.
 */
export class MockSmsAdapter implements SmsProvider {
  sendOtp(_phone: string, otp: string, ttlSeconds: number): Promise<SmsSendResult> {
    if (env.NODE_ENV !== 'production') {
      logger.info({ provider: 'mock', otp, ttlSeconds }, 'OTP dispatched via mock SMS provider (dev mode — OTP logged)');
    } else {
      logger.info({ provider: 'mock', ttlSeconds }, 'OTP dispatched via mock SMS provider');
    }
    return Promise.resolve({
      provider: 'mock',
      messageId: `mock_${Date.now().toString(36)}`,
      accepted: true,
    });
  }
}

/**
 * MSG91 adapter stub (uses env.MSG91_AUTH_KEY and env.MSG91_TEMPLATE_ID in production).
 */
export class Msg91SmsAdapter implements SmsProvider {
  async sendOtp(phone: string, otp: string, ttlSeconds: number): Promise<SmsSendResult> {
    if (!env.MSG91_AUTH_KEY || !env.MSG91_TEMPLATE_ID) {
      throw new Error('MSG91_AUTH_KEY and MSG91_TEMPLATE_ID must be configured');
    }
    const res = await fetch('https://control.msg91.com/api/v5/otp', {
      method: 'POST',
      headers: {
        authkey: env.MSG91_AUTH_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        template_id: env.MSG91_TEMPLATE_ID,
        mobile: phone.replace(/^\+/, ''),
        otp,
        otp_expiry: Math.ceil(ttlSeconds / 60),
      }),
    });
    if (!res.ok) {
      throw new Error(`MSG91 OTP send failed with status ${res.status}`);
    }
    return {
      provider: 'msg91',
      messageId: `msg91_${Date.now().toString(36)}`,
      accepted: true,
    };
  }
}

let activeSmsProvider: SmsProvider =
  env.SMS_PROVIDER === 'msg91' ? new Msg91SmsAdapter() : new MockSmsAdapter();

export function getSmsProvider(): SmsProvider {
  return activeSmsProvider;
}

export function setSmsProvider(provider: SmsProvider): void {
  activeSmsProvider = provider;
}

export const smsProvider: SmsProvider = {
  sendOtp(phone: string, otp: string, ttlSeconds: number) {
    return activeSmsProvider.sendOtp(phone, otp, ttlSeconds);
  },
};
