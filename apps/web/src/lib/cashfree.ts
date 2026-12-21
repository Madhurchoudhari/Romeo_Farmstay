declare global {
  interface Window {
    Cashfree?: (options: { mode: string }) => {
      checkout: (options: {
        paymentSessionId: string;
        redirectTarget?: '_modal' | '_self' | '_blank';
      }) => Promise<unknown>;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadCashfreeScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.Cashfree) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src*="sdk.cashfree.com"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      return;
    }
    const s = document.createElement('script');
    s.src = 'https://sdk.cashfree.com/js/v3/cashfree.js';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load Cashfree checkout'));
    document.body.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Opens the Cashfree hosted checkout modal for a payment session.
 * Resolves when the modal closes (paid or dismissed) — the caller should
 * then poll the server for the authoritative payment status.
 */
export async function openCashfreeCheckout(
  paymentSessionId: string,
  mode = 'sandbox'
): Promise<void> {
  await loadCashfreeScript();
  const cashfree = window.Cashfree!({ mode });
  const result = (await cashfree.checkout({
    paymentSessionId,
    redirectTarget: '_modal',
  })) as { error?: { code?: string; message?: string }; redirect?: boolean } | undefined;

  // cashfree.checkout() RESOLVES with {error} instead of rejecting —
  // surface real errors, treat user-dismiss as normal close.
  const err = result?.error;
  if (err) {
    const code = `${err.code ?? ''} ${err.message ?? ''}`.toLowerCase();
    if (code.includes('drop') || code.includes('cancel') || code.includes('close')) {
      return; // user closed the modal
    }
    throw new Error(err.message || 'Cashfree checkout failed');
  }
}
