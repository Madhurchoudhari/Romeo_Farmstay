const SENTRY_DSN: string = (process.env.EXPO_PUBLIC_SENTRY_DSN as string | undefined) ?? '';

export function redactPii(text: string): string {
  return text
    .replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\+?\d[\d\s-]{7,14}\d/g, '[REDACTED_PHONE]')
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED_TOKEN]');
}

export function captureAppError(err: unknown, context?: string): void {
  if (!SENTRY_DSN) return;
  const message = err instanceof Error ? err.message : String(err);
  const sanitized = redactPii(message);
  if (sanitized && context) {
    // Hook point for @sentry/react-native when configured in production builds
  }
}
