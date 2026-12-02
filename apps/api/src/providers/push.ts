import { logger } from '../lib/logger.js';

export interface PushMessage {
  token: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushSendResult {
  success: boolean;
  invalidToken?: boolean;
  error?: string;
}

export interface PushProvider {
  send(message: PushMessage): Promise<PushSendResult>;
}

export class MockPushAdapter implements PushProvider {
  send(message: PushMessage): Promise<PushSendResult> {
    logger.info({ title: message.title }, 'Mock push notification dispatched');
    return Promise.resolve({ success: true });
  }
}

export class ExpoPushAdapter implements PushProvider {
  async send(message: PushMessage): Promise<PushSendResult> {
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        to: message.token,
        title: message.title,
        body: message.body,
        data: message.data ?? {},
        sound: 'default',
      }),
    });

    if (!res.ok) {
      return { success: false, error: `Expo Push HTTP ${res.status}` };
    }

    const json = (await res.json()) as {
      data?: { status?: string; details?: { error?: string } };
    };
    if (json.data?.status === 'error') {
      const errCode = json.data.details?.error ?? 'PushError';
      return {
        success: false,
        invalidToken: errCode === 'DeviceNotRegistered',
        error: errCode,
      };
    }
    return { success: true };
  }
}

let activePushProvider: PushProvider =
  process.env.PUSH_PROVIDER === 'expo' ? new ExpoPushAdapter() : new MockPushAdapter();

export function getPushProvider(): PushProvider {
  return activePushProvider;
}

export function setPushProvider(provider: PushProvider): void {
  activePushProvider = provider;
}

export function resetPushProvider(): void {
  activePushProvider = new MockPushAdapter();
}
