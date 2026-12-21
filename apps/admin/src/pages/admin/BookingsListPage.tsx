import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookingState, PaymentState, PermissionKey } from '@romeo/shared';
import { useAuth } from '../../auth/AuthContext.js';
import { BookingStatusChip, PaymentStatusChip } from '../../components/bookings/StatusChip.js';
import { ManualBookingModal, type CreatedPaymentLinkInfo, type ManualBookingInput } from '../../components/bookings/ManualBookingModal.js';
import { Button, Card, EmptyState, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateRange, formatInrFromPaise } from '../../lib/format.js';
import { BOOKING_STATE_MAP, PAYMENT_STATE_MAP } from '../../lib/statusMaps.js';

const WEB_BASE =
  (import.meta.env.VITE_WEB_URL as string | undefined) ||
  `${window.location.protocol}//${window.location.hostname}:3000`;

export function BookingsListPage() {
  const { activeFarmhouse, assignedFarmhouses, hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const [manualOpen, setManualOpen] = useState(false);
  const [createdLink, setCreatedLink] = useState<CreatedPaymentLinkInfo | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Number(searchParams.get('page') ?? '1');
  const bookingState = searchParams.get('bookingState') ?? '';
  const paymentState = searchParams.get('paymentState') ?? '';
  const checkInFrom = searchParams.get('checkInFrom') ?? '';
  const checkInTo = searchParams.get('checkInTo') ?? '';

  const updateFilter = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.set('page', '1');
    setSearchParams(next);
  };

  const { data, isLoading, isError, error } = useQuery({
    queryKey: [
      'admin-bookings',
      activeFarmhouse?.id ?? 'all',
      page,
      bookingState,
      paymentState,
      checkInFrom,
      checkInTo,
    ],
    queryFn: () =>
      api.listAdminBookings({
        farmhouseId: activeFarmhouse?.id,
        page,
        limit: 15,
        bookingState: bookingState || undefined,
        paymentState: paymentState || undefined,
        checkInFrom: checkInFrom || undefined,
        checkInTo: checkInTo || undefined,
      }),
  });

  const canCreateManual = hasPermission(PermissionKey.BOOKING_CREATE_MANUAL);

  const manualMutation = useMutation({
    mutationFn: async (input: ManualBookingInput) => {
      const { paymentLink, ...bookingInput } = input;
      const bookingRes = await api.createManualBooking(bookingInput);
      const booking = bookingRes.data;
      if (!paymentLink) return { booking, link: null };
      const linkRes = await api.createPaymentLink('admin', {
        farmhouseId: input.farmhouseId,
        bookingId: booking.id,
        amountRupees: paymentLink.amountRupees,
        note: `Booking ${booking.referenceCode}`,
        guestName: input.customerName,
        guestPhone: input.customerPhone,
        expiresInHours: paymentLink.expiresInHours,
      });
      return { booking, link: linkRes.data };
    },
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['admin-bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-calendar'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['payment-links', 'admin'] });
      if (result.link) {
        setCreatedLink({
          url: `${WEB_BASE}/pay/${result.link.token}`,
          amountRupees: result.link.amountPaise / 100,
          bookingReference: result.booking.referenceCode,
        });
      } else {
        setManualOpen(false);
      }
    },
  });

  const timezone = activeFarmhouse?.timezone ?? 'Asia/Kolkata';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Bookings</h1>
          <p className="text-sm text-ink-muted">
            Manage reservations, requests, check-ins, and payments for{' '}
            {activeFarmhouse ? activeFarmhouse.name : 'your assigned farmhouses'}.
          </p>
        </div>
        {canCreateManual && (
          <Button onClick={() => setManualOpen(true)}>+ Manual / Walk-in Booking</Button>
        )}
      </div>

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="filter-booking-state" className="mb-1 block text-xs font-medium text-ink-muted">
              Booking Status
            </label>
            <Select
              id="filter-booking-state"
              value={bookingState}
              onChange={(e) => updateFilter('bookingState', e.target.value)}
            >
              <option value="">All statuses</option>
              {Object.values(BookingState).map((st) => (
                <option key={st} value={st}>
                  {BOOKING_STATE_MAP[st].label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="filter-payment-state" className="mb-1 block text-xs font-medium text-ink-muted">
              Payment Status
            </label>
            <Select
              id="filter-payment-state"
              value={paymentState}
              onChange={(e) => updateFilter('paymentState', e.target.value)}
            >
              <option value="">All payment statuses</option>
              {Object.values(PaymentState).map((ps) => (
                <option key={ps} value={ps}>
                  {PAYMENT_STATE_MAP[ps].label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor="filter-checkin-from" className="mb-1 block text-xs font-medium text-ink-muted">
              Check-in From
            </label>
            <Input
              id="filter-checkin-from"
              type="date"
              value={checkInFrom}
              onChange={(e) => updateFilter('checkInFrom', e.target.value)}
            />
          </div>

          <div>
            <label htmlFor="filter-checkin-to" className="mb-1 block text-xs font-medium text-ink-muted">
              Check-in To
            </label>
            <Input
              id="filter-checkin-to"
              type="date"
              value={checkInTo}
              onChange={(e) => updateFilter('checkInTo', e.target.value)}
            />
          </div>
        </div>
      </Card>

      {isLoading ? (
        <Card className="space-y-3">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </Card>
      ) : isError ? (
        <Card>
          <p role="alert" className="text-sm text-rose-700">
            {error instanceof Error ? error.message : 'Could not load bookings.'}
          </p>
        </Card>
      ) : !data || data.data.length === 0 ? (
        <EmptyState
          title="No bookings match your filters"
          description="Try clearing the date or status filters to see all reservations."
          action={
            <Button variant="secondary" onClick={() => setSearchParams({})}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Reference</th>
                  <th className="px-4 py-3">Guest</th>
                  <th className="px-4 py-3">Stay Dates</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Booking</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((b) => (
                  <tr key={b.id} className="hover:bg-cream/40">
                    <td className="px-4 py-3 font-medium text-primary">
                      <Link to={`/admin/bookings/${b.id}`} className="hover:underline">
                        {b.referenceCode}
                      </Link>
                      {b.isManual && (
                        <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800">
                          Walk-in
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">
                        {b.customerName ?? b.customer.fullName}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {b.customerPhone ?? b.customer.phone ?? '—'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink">
                      {formatDateRange(b.checkIn, b.checkOut, timezone)}
                      <div className="text-xs text-ink-muted">{b.guestCount} guests</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">
                      {formatInrFromPaise(b.totalPaise)}
                    </td>
                    <td className="px-4 py-3">
                      <BookingStatusChip state={b.bookingState} />
                    </td>
                    <td className="px-4 py-3">
                      <PaymentStatusChip state={b.paymentState} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link to={`/admin/bookings/${b.id}`}>
                        <Button variant="secondary" size="sm">
                          View
                        </Button>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-ink-muted">
            <span>
              Page {data.meta.page} of {data.meta.totalPages} ({data.meta.total} total)
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={data.meta.page <= 1}
                onClick={() => updateFilter('page', String(data.meta.page - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={data.meta.page >= data.meta.totalPages}
                onClick={() => updateFilter('page', String(data.meta.page + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}

      <ManualBookingModal
        open={manualOpen}
        farmhouses={assignedFarmhouses}
        defaultFarmhouseId={activeFarmhouse?.id ?? ''}
        isPending={manualMutation.isPending}
        error={manualMutation.error instanceof Error ? manualMutation.error.message : ''}
        createdLink={createdLink}
        onSubmit={(input) => manualMutation.mutate(input)}
        onClose={() => {
          setManualOpen(false);
          setCreatedLink(null);
          manualMutation.reset();
        }}
      />
    </div>
  );
}
