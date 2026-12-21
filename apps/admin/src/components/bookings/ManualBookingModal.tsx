import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../lib/apiClient.js';
import { Button, Input, Select } from '../ui/Primitives.js';

export interface ManualBookingInput {
  farmhouseId: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  checkIn?: string;
  checkOut?: string;
  guestCount: number;
  amountRupees?: number;
  slotUsages?: { slotId: string; date: string }[];
  /** When set, a payment link is created for the new booking after it's saved. */
  paymentLink?: { amountRupees: number; expiresInHours?: number };
  /** Booking stays unpaid until the payment link is settled online. */
  paymentPending?: boolean;
}

export interface CreatedPaymentLinkInfo {
  url: string;
  amountRupees: number;
  bookingReference: string;
}

interface ManualBookingModalProps {
  open: boolean;
  farmhouses: { id: string; name: string }[];
  defaultFarmhouseId: string;
  isPending: boolean;
  error: string;
  createdLink?: CreatedPaymentLinkInfo | null;
  onSubmit: (input: ManualBookingInput) => void;
  onClose: () => void;
}

export function ManualBookingModal({
  open,
  farmhouses,
  defaultFarmhouseId,
  isPending,
  error,
  createdLink,
  onSubmit,
  onClose,
}: ManualBookingModalProps) {
  const [farmhouseId, setFarmhouseId] = useState(defaultFarmhouseId);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [guestCount, setGuestCount] = useState('2');
  const [amount, setAmount] = useState('');
  const [kind, setKind] = useState<'overnight' | 'dayuse'>('overnight');
  const [slotDate, setSlotDate] = useState('');
  const [slotId, setSlotId] = useState('');
  const [wantLink, setWantLink] = useState(false);
  const [linkAmount, setLinkAmount] = useState('');
  const [linkExpiry, setLinkExpiry] = useState('72');
  const [copied, setCopied] = useState(false);
  const [formError, setFormError] = useState('');

  const { data: slotsData } = useQuery({
    queryKey: ['admin-day-use-slots', farmhouseId],
    queryFn: () => api.listDayUseSlots(farmhouseId),
    enabled: kind === 'dayuse' && !!farmhouseId,
  });
  const activeSlots = (slotsData?.data ?? []).filter((s) => s.isActive);

  const guestsNum = Math.max(1, Math.min(50, Number(guestCount) || 2));
  const linkAmountTouched = useRef(false);

  // Debounced quote params — refetch price when farmhouse/dates/slot/guests change
  const [quoteParams, setQuoteParams] = useState<Parameters<typeof api.getPublicQuote>[0] | null>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      if (!farmhouseId) return setQuoteParams(null);
      if (kind === 'overnight') {
        if (!checkIn || !checkOut) return setQuoteParams(null);
        setQuoteParams({
          farmhouseId,
          checkIn,
          checkOut,
          guests: guestsNum,
          bookingKind: 'OVERNIGHT',
        });
      } else {
        if (!slotId || !slotDate) return setQuoteParams(null);
        setQuoteParams({
          farmhouseId,
          guests: guestsNum,
          bookingKind: 'DAY_USE',
          slotUsages: [{ slotId, date: slotDate }],
        });
      }
    }, 400);
    return () => clearTimeout(t);
  }, [farmhouseId, kind, checkIn, checkOut, slotId, slotDate, guestsNum]);

  const quoteQuery = useQuery({
    queryKey: ['public-quote', quoteParams],
    queryFn: () => api.getPublicQuote(quoteParams!),
    enabled: Boolean(quoteParams),
  });
  const quote = quoteQuery.data?.data.quote;
  const quoteTotal = quote ? quote.totalPaise / 100 : null;
  const datesUnavailable = quoteQuery.data?.data.availability_status === 'UNAVAILABLE';

  // Auto-fill payment link amount from the calculated quote (until user edits it)
  useEffect(() => {
    if (quoteTotal != null && wantLink && !linkAmountTouched.current) {
      setLinkAmount(String(quoteTotal));
    }
  }, [quoteTotal, wantLink]);

  if (!open) return null;

  if (createdLink) {
    const shareText = `Payment link for booking ${createdLink.bookingReference} — ${createdLink.url}`;
    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      >
        <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="mt-3 font-serif text-xl font-semibold text-ink">Booking Created</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Payment link for <span className="font-semibold">{createdLink.bookingReference}</span>{' '}
            (₹{createdLink.amountRupees.toLocaleString('en-IN')}) is ready. Share it with the guest.
          </p>
          <div className="mt-4 flex gap-2">
            <Input readOnly value={createdLink.url} onFocus={(e) => e.target.select()} />
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                void navigator.clipboard.writeText(createdLink.url).then(() => {
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                });
              }}
            >
              {copied ? 'Copied!' : 'Copy'}
            </Button>
          </div>
          <div className="mt-3 flex justify-end gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-md border border-border px-3 py-2 text-sm font-medium text-ink hover:bg-stone-100"
            >
              Share on WhatsApp
            </a>
            <Button type="button" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    if (!farmhouseId) return setFormError('Select a farmhouse.');
    if (customerName.trim().length < 2) return setFormError('Enter the guest name.');
    const amountRupees = amount.trim() === '' ? undefined : Number(amount);
    if (amountRupees !== undefined && (!Number.isFinite(amountRupees) || amountRupees < 0)) {
      return setFormError('Enter a valid amount.');
    }

    let paymentLink: ManualBookingInput['paymentLink'];
    if (wantLink) {
      const linkAmt = Number(linkAmount);
      if (!Number.isFinite(linkAmt) || linkAmt <= 0) {
        return setFormError('Enter a valid payment link amount.');
      }
      paymentLink = {
        amountRupees: linkAmt,
        expiresInHours: linkExpiry.trim() === '' ? undefined : Number(linkExpiry),
      };
    }

    const base = {
      farmhouseId,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      customerEmail: customerEmail.trim() || undefined,
      guestCount: Math.max(1, Math.min(50, Number(guestCount) || 2)),
      // If no manual amount was entered, the payment-link amount becomes the booking value
      amountRupees: amountRupees ?? paymentLink?.amountRupees,
      paymentPending: wantLink || undefined,
    };

    if (kind === 'dayuse') {
      if (!slotDate) return setFormError('Select a date.');
      if (!slotId) return setFormError('Select a day-use slot.');
      setFormError('');
      onSubmit({ ...base, slotUsages: [{ slotId, date: slotDate }], paymentLink });
      return;
    }

    if (!checkIn || !checkOut) return setFormError('Select check-in and check-out dates.');
    if (checkOut <= checkIn) return setFormError('Check-out must be after check-in.');
    setFormError('');
    onSubmit({ ...base, checkIn, checkOut, paymentLink });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-surface p-6 shadow-xl">
        <h2 className="font-serif text-xl font-semibold text-ink">Manual / Walk-in Booking</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Add a booking taken offline (walk-in, phone, other channel). The dates will show as
          booked on the calendar and block new online bookings.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="mb-1 block text-xs font-medium text-ink-muted">Booking Type</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setKind('overnight')}
                className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium ${
                  kind === 'overnight'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-ink-muted'
                }`}
              >
                Night Stay
              </button>
              <button
                type="button"
                onClick={() => setKind('dayuse')}
                className={`flex-1 rounded-md border px-3 py-2 text-sm font-medium ${
                  kind === 'dayuse'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border text-ink-muted'
                }`}
              >
                Day-Use Slot
              </button>
            </div>
          </div>

          {farmhouses.length > 1 && (
            <div>
              <label htmlFor="mb-farmhouse" className="mb-1 block text-xs font-medium text-ink-muted">
                Farmhouse <span className="text-rose-700">*</span>
              </label>
              <Select
                id="mb-farmhouse"
                value={farmhouseId}
                onChange={(e) => setFarmhouseId(e.target.value)}
              >
                {farmhouses.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="mb-name" className="mb-1 block text-xs font-medium text-ink-muted">
                Guest Name <span className="text-rose-700">*</span>
              </label>
              <Input
                id="mb-name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="e.g. Ramesh Kumar"
              />
            </div>
            <div>
              <label htmlFor="mb-phone" className="mb-1 block text-xs font-medium text-ink-muted">
                Phone
              </label>
              <Input
                id="mb-phone"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="98XXXXXXXX"
              />
            </div>
            <div>
              <label htmlFor="mb-email" className="mb-1 block text-xs font-medium text-ink-muted">
                Email (optional)
              </label>
              <Input
                id="mb-email"
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="guest@email.com"
              />
            </div>
            {kind === 'overnight' ? (
              <>
                <div>
                  <label htmlFor="mb-checkin" className="mb-1 block text-xs font-medium text-ink-muted">
                    Check-in <span className="text-rose-700">*</span>
                  </label>
                  <Input
                    id="mb-checkin"
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="mb-checkout" className="mb-1 block text-xs font-medium text-ink-muted">
                    Check-out <span className="text-rose-700">*</span>
                  </label>
                  <Input
                    id="mb-checkout"
                    type="date"
                    value={checkOut}
                    min={checkIn || undefined}
                    onChange={(e) => setCheckOut(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="mb-slotdate" className="mb-1 block text-xs font-medium text-ink-muted">
                    Date <span className="text-rose-700">*</span>
                  </label>
                  <Input
                    id="mb-slotdate"
                    type="date"
                    value={slotDate}
                    onChange={(e) => setSlotDate(e.target.value)}
                  />
                </div>
                <div>
                  <label htmlFor="mb-slot" className="mb-1 block text-xs font-medium text-ink-muted">
                    Slot <span className="text-rose-700">*</span>
                  </label>
                  <Select
                    id="mb-slot"
                    value={slotId}
                    onChange={(e) => setSlotId(e.target.value)}
                  >
                    <option value="">Select slot…</option>
                    {activeSlots.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.startTime}–{s.endTime}) · ₹
                        {(s.pricePaise / 100).toLocaleString('en-IN')}
                      </option>
                    ))}
                  </Select>
                  {activeSlots.length === 0 && (
                    <p className="mt-1 text-xs text-amber-700">
                      No active day-use slots configured for this farmhouse.
                    </p>
                  )}
                </div>
              </>
            )}
            <div>
              <label htmlFor="mb-guests" className="mb-1 block text-xs font-medium text-ink-muted">
                Guests
              </label>
              <Input
                id="mb-guests"
                type="number"
                min={1}
                max={50}
                value={guestCount}
                onChange={(e) => setGuestCount(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="mb-amount" className="mb-1 block text-xs font-medium text-ink-muted">
                Amount (₹, optional)
              </label>
              <Input
                id="mb-amount"
                type="number"
                min={0}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Total collected"
              />
            </div>
          </div>

          {quoteQuery.isFetching ? (
            <p className="text-xs text-ink-muted">Calculating price…</p>
          ) : quoteTotal != null ? (
            <p className={`text-sm ${datesUnavailable ? 'text-amber-700' : 'text-ink'}`}>
              Estimated total:{' '}
              <span className="font-semibold text-ink">
                ₹{quoteTotal.toLocaleString('en-IN')}
              </span>
              {quote && quote.bookingKind === 'OVERNIGHT' && quote.nights > 0 &&
                ` · ${quote.nights} night${quote.nights > 1 ? 's' : ''}`}
              {quote && quote.bookingKind === 'DAY_USE' && ' · day-use'}
              {datesUnavailable && ' — selected dates/slot may already be booked'}
            </p>
          ) : null}

          <div className="rounded-md border border-border bg-cream/40 p-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-ink">
              <input
                type="checkbox"
                checked={wantLink}
                onChange={(e) => {
                  setWantLink(e.target.checked);
                  linkAmountTouched.current = false;
                }}
                className="h-4 w-4 accent-primary"
              />
              Create payment link for this booking
            </label>
            {wantLink && (
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mb-linkamt" className="mb-1 block text-xs font-medium text-ink-muted">
                    Link Amount (₹) <span className="text-rose-700">*</span>
                  </label>
                  <Input
                    id="mb-linkamt"
                    type="number"
                    min={1}
                    step="0.01"
                    value={linkAmount}
                    onChange={(e) => {
                      linkAmountTouched.current = true;
                      setLinkAmount(e.target.value);
                    }}
                    placeholder="Amount to collect"
                  />
                </div>
                <div>
                  <label htmlFor="mb-linkexp" className="mb-1 block text-xs font-medium text-ink-muted">
                    Expires in (hours)
                  </label>
                  <Input
                    id="mb-linkexp"
                    type="number"
                    min={1}
                    max={720}
                    value={linkExpiry}
                    onChange={(e) => setLinkExpiry(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {(formError || error) && (
            <p role="alert" className="text-sm text-rose-700">
              {formError || error}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={isPending}>
              {isPending ? 'Creating...' : 'Create Booking'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
