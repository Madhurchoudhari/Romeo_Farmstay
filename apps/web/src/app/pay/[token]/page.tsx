'use client';

import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { webApi, WebApiError, type PaymentLinkPublicView } from '@/lib/apiClient';
import { formatInrFromPaise } from '@/lib/format';
import { openCashfreeCheckout } from '@/lib/cashfree';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

type PageState = 'loading' | 'ready' | 'processing' | 'paid' | 'error';

function loadRazorpayScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const existing = document.querySelector('script[src*="checkout.razorpay.com"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load payment gateway'));
    document.body.appendChild(s);
  });
}

export default function PayLinkPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ?? '';

  const [link, setLink] = useState<PaymentLinkPublicView | null>(null);
  const [state, setState] = useState<PageState>('loading');
  const [error, setError] = useState('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refreshStatus = useCallback(async () => {
    try {
      const res = await webApi.getPaymentLink(token);
      setLink(res.data);
      if (res.data.status === 'PAID') {
        setState('paid');
        if (pollRef.current) clearInterval(pollRef.current);
      } else if (res.data.status !== 'ACTIVE') {
        setState('error');
        setError(`This payment link is ${res.data.status.toLowerCase()}.`);
        if (pollRef.current) clearInterval(pollRef.current);
      }
    } catch {
      // keep polling silently
    }
  }, [token]);

  useEffect(() => {
    void (async () => {
      try {
        const res = await webApi.getPaymentLink(token);
        setLink(res.data);
        if (res.data.status === 'PAID') setState('paid');
        else if (res.data.status !== 'ACTIVE') {
          setState('error');
          setError(`This payment link is ${res.data.status.toLowerCase()}.`);
        } else setState('ready');
      } catch (err) {
        setState('error');
        setError(err instanceof WebApiError ? err.message : 'Payment link not found.');
      }
    })();
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [token]);

  const devPay = async () => {
    setState('processing');
    setError('');
    try {
      await webApi.devPayPaymentLink(token);
      await refreshStatus();
    } catch (err) {
      setState('ready');
      setError(err instanceof WebApiError ? err.message : 'Could not simulate payment.');
    }
  };

  const startPayment = async () => {
    if (!link) return;
    setState('processing');
    setError('');
    try {
      const orderRes = await webApi.payPaymentLink(token);

      // Cashfree checkout (payment session from API)
      if (orderRes.data.paymentSessionId && typeof window !== 'undefined') {
        try {
          await openCashfreeCheckout(
            orderRes.data.paymentSessionId,
            orderRes.data.mode ?? 'sandbox'
          );
        } catch {
          // dismissed — fall through to status refresh
        }
        pollRef.current = setInterval(() => void refreshStatus(), 2000);
        setTimeout(() => void refreshStatus(), 1500);
        setState('ready');
        return;
      }

      const rzpKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;

      if (!rzpKey || typeof window === 'undefined' || !window.Razorpay) {
        // Mock/dev mode — poll status; gateway webhook marks it paid in production
        setError('Online payment is not configured in this environment.');
        setState('ready');
        return;
      }

      await loadRazorpayScript();
      const rzp = new window.Razorpay!({
        key: rzpKey,
        amount: orderRes.data.amount,
        currency: orderRes.data.currency,
        order_id: orderRes.data.orderId,
        name: 'Roamio Farmstay',
        description: link.note ?? `Payment for ${link.farmhouse.name}`,
        prefill: link.guestName ? { name: link.guestName } : undefined,
        handler: () => {
          // Poll server — payment confirms via webhook, never trust client callback
          pollRef.current = setInterval(() => void refreshStatus(), 2000);
          setTimeout(() => void refreshStatus(), 1500);
        },
        modal: {
          ondismiss: () => {
            setState('ready');
            if (pollRef.current) clearInterval(pollRef.current);
          },
        },
      });
      rzp.open();
    } catch (err) {
      setState('ready');
      setError(err instanceof WebApiError ? err.message : 'Could not start payment.');
    }
  };

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center px-4 py-12">
      <div className="rounded-2xl border border-border bg-surface p-6 shadow-sm">
        {state === 'loading' && (
          <p className="text-center text-sm text-ink-muted">Loading payment details...</p>
        )}

        {state === 'paid' && link && (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl">
              ✓
            </div>
            <h1 className="font-serif text-2xl font-bold text-ink">Payment Successful</h1>
            <p className="mt-2 text-sm text-ink-muted">
              {formatInrFromPaise(link.amountPaise)} paid to {link.farmhouse.name}.
              {link.bookingReference ? ` Booking ${link.bookingReference} updated.` : ''}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              You can close this page. A confirmation will be shared shortly.
            </p>
          </div>
        )}

        {(state === 'ready' || state === 'processing') && link && (
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              {link.farmhouse.name}
              {link.farmhouse.city ? ` · ${link.farmhouse.city}` : ''}
            </p>
            <h1 className="mt-1 font-serif text-2xl font-bold text-ink">
              {formatInrFromPaise(link.amountPaise)}
            </h1>
            {link.note && <p className="mt-2 text-sm text-ink-muted">{link.note}</p>}
            {link.guestName && (
              <p className="mt-1 text-xs text-ink-muted">For: {link.guestName}</p>
            )}
            {link.bookingReference && (
              <p className="mt-1 text-xs text-ink-muted">Booking: {link.bookingReference}</p>
            )}
            <p className="mt-3 text-xs text-ink-muted">
              Secure payment via Razorpay · UPI, cards, netbanking & wallets
            </p>

            {error && (
              <p role="alert" className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}

            <button
              type="button"
              onClick={() => void startPayment()}
              disabled={state === 'processing'}
              className="mt-5 w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-dark disabled:opacity-60"
            >
              {state === 'processing' ? 'Processing...' : `Pay ${formatInrFromPaise(link.amountPaise)}`}
            </button>

            {!process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && state === 'ready' && (
              <button
                type="button"
                onClick={() => void devPay()}
                className="mt-2 w-full rounded-lg border border-dashed border-amber-400 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
              >
                Simulate Payment (dev mode — no gateway configured)
              </button>
            )}
          </div>
        )}

        {state === 'error' && (
          <div className="text-center">
            <h1 className="font-serif text-xl font-bold text-ink">Payment unavailable</h1>
            <p className="mt-2 text-sm text-rose-700">{error || 'This link is no longer valid.'}</p>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-ink-muted">Powered by Roamio Farmstay</p>
    </div>
  );
}
