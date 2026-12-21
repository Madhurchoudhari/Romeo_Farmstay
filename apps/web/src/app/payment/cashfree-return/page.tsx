'use client';

import { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

function CashfreeReturnContent() {
  const sp = useSearchParams();
  const orderId = sp.get('order_id') ?? '';

  return (
    <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 py-12 text-center">
      <div className="rounded-2xl border border-border bg-surface p-8">
        <h1 className="font-serif text-xl font-bold text-ink">Payment received</h1>
        <p className="mt-2 text-sm text-ink-muted">
          If your payment was successful, your booking will be confirmed automatically.
          You can safely close this page.
        </p>
        {orderId && (
          <p className="mt-3 font-mono text-xs text-ink-muted">Order: {orderId}</p>
        )}
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white"
        >
          Back to Home
        </Link>
      </div>
    </div>
  );
}

export default function CashfreeReturnPage() {
  return (
    <Suspense>
      <CashfreeReturnContent />
    </Suspense>
  );
}
