'use client';

import { useState } from 'react';
import { webApi } from '@/lib/apiClient';

const CATEGORIES = [
  { value: 'BOOKING', label: 'Booking issue' },
  { value: 'PAYMENT', label: 'Payment issue' },
  { value: 'FARMHOUSE', label: 'Farmhouse / property' },
  { value: 'ACCOUNT', label: 'Account / login' },
  { value: 'OTHER', label: 'Other' },
] as const;

export function ReportIssueForm() {
  const [category, setCategory] = useState('OTHER');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await webApi.submitSupportTicket({
        category,
        subject,
        message,
        reporterName: name || undefined,
        reporterPhone: phone || undefined,
        reporterEmail: email || undefined,
      });
      setDone(res.data.referenceCode);
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-muted/60 focus:border-primary focus:outline-none';

  return (
    <section className="mx-auto mt-10 max-w-3xl px-4 pb-12">
      <div className="rounded-lg border border-border bg-surface p-6">
        <h2 className="font-serif text-xl font-semibold text-ink">Report an Issue</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Facing a problem with a booking, payment, or anything else? Tell us and our team will
          look into it.
        </p>

        {done ? (
          <div className="mt-5 rounded-md border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Thanks! Your ticket <span className="font-mono font-semibold">{done}</span> has been
            submitted. Our team will review it shortly.
          </div>
        ) : (
          <form onSubmit={(e) => void submit(e)} className="mt-5 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ticket-category" className="mb-1 block text-xs font-medium text-ink-muted">
                  Category
                </label>
                <select
                  id="ticket-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputCls}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="ticket-name" className="mb-1 block text-xs font-medium text-ink-muted">
                  Your name (optional)
                </label>
                <input
                  id="ticket-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={inputCls}
                  placeholder="Full name"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ticket-phone" className="mb-1 block text-xs font-medium text-ink-muted">
                  Phone (optional)
                </label>
                <input
                  id="ticket-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputCls}
                  placeholder="+91…"
                />
              </div>
              <div>
                <label htmlFor="ticket-email" className="mb-1 block text-xs font-medium text-ink-muted">
                  Email (optional)
                </label>
                <input
                  id="ticket-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ticket-subject" className="mb-1 block text-xs font-medium text-ink-muted">
                Subject
              </label>
              <input
                id="ticket-subject"
                required
                minLength={3}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className={inputCls}
                placeholder="e.g. Payment deducted but booking not confirmed"
              />
            </div>
            <div>
              <label htmlFor="ticket-message" className="mb-1 block text-xs font-medium text-ink-muted">
                Describe the issue
              </label>
              <textarea
                id="ticket-message"
                required
                minLength={10}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className={inputCls}
                placeholder="What happened? Include booking reference or farmhouse name if applicable."
              />
            </div>
            {error && <p className="text-sm text-rose-700">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:opacity-50"
            >
              {busy ? 'Submitting…' : 'Submit Ticket'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
