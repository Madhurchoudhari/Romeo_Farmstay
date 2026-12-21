import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, dateFnsLocalizer } from 'react-big-calendar';
import { format, getDay, parse, startOfMonth, endOfMonth, startOfWeek } from 'date-fns';
import { enIN } from 'date-fns/locale';
import 'react-big-calendar/lib/css/react-big-calendar.css';
import { createDateBlockSchema, type CreateDateBlockInput } from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../auth/AuthContext.js';
import { Button, Card, EmptyState, FormField, Input, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type BookingDetail } from '../../lib/apiClient.js';
import { formatDateRange } from '../../lib/format.js';

const locales = { 'en-IN': enIN };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }),
  getDay,
  locales,
});

interface CalendarEvent {
  id: string;
  title: string;
  start: Date;
  end: Date;
  kind: 'BOOKING' | 'HOLD' | 'BLOCK';
  guestCount?: number;
  expiresAt?: string;
  reason?: string | null;
}

export function CalendarPage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [conflictMessage, setConflictMessage] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const fromIso = format(startOfMonth(currentDate), 'yyyy-MM-dd');
  const toIso = format(endOfMonth(currentDate), 'yyyy-MM-dd');
  const farmhouseId = activeFarmhouse?.id ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['admin-calendar', farmhouseId, fromIso, toIso],
    queryFn: () => api.getCalendar(farmhouseId, fromIso, toIso).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const events = useMemo<CalendarEvent[]>(() => {
    if (!data) return [];
    const list: CalendarEvent[] = [];
    for (const b of data.bookings) {
      list.push({
        id: b.id,
        title: `Booked: ${b.referenceCode} (${b.guestCount}g)`,
        start: new Date(b.checkIn),
        end: new Date(b.checkOut),
        kind: 'BOOKING',
        guestCount: b.guestCount,
      });
    }
    for (const h of data.holds) {
      list.push({
        id: h.id,
        title: `Active Hold (${h.guestCount}g)`,
        start: new Date(h.checkIn),
        end: new Date(h.checkOut),
        kind: 'HOLD',
        guestCount: h.guestCount,
        expiresAt: h.expiresAt,
      });
    }
    for (const bl of data.blocks) {
      list.push({
        id: bl.id,
        title: `Blocked${bl.reason ? `: ${bl.reason}` : ''}`,
        start: new Date(bl.checkIn),
        end: new Date(bl.checkOut),
        kind: 'BLOCK',
        reason: bl.reason,
      });
    }
    return list;
  }, [data]);

  const form = useForm<CreateDateBlockInput>({
    resolver: zodResolver(createDateBlockSchema),
  });

  const createBlockMut = useMutation({
    mutationFn: (input: CreateDateBlockInput) => api.createDateBlock(farmhouseId, input),
    onSuccess: async () => {
      setConflictMessage('');
      showSuccess('Dates blocked successfully.');
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ['admin-calendar', farmhouseId] });
    },
    onError: (err) => {
      const msg = err instanceof ApiClientError ? err.message : 'Could not block dates.';
      setConflictMessage(msg);
      showError(msg);
    },
  });

  const bookingQuery = useQuery({
    queryKey: ['admin-booking-detail', selectedEvent?.kind === 'BOOKING' ? selectedEvent.id : ''],
    queryFn: () => api.getAdminBooking(selectedEvent!.id).then((r) => r.data),
    enabled: selectedEvent?.kind === 'BOOKING',
  });

  const deleteBlockMut = useMutation({
    mutationFn: (blockId: string) => api.deleteDateBlock(farmhouseId, blockId),
    onSuccess: async () => {
      showSuccess('Date block removed.');
      await queryClient.invalidateQueries({ queryKey: ['admin-calendar', farmhouseId] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
  });

  if (!activeFarmhouse) {
    return (
      <EmptyState
        title="No farmhouse selected"
        description="Assign a farmhouse to view its availability calendar."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Calendar &amp; Availability</h1>
        <p className="text-sm text-ink-muted">
          Bookings, active checkout holds, and maintenance blocks for {activeFarmhouse.name}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          {isLoading ? (
            <Skeleton className="h-[460px]" />
          ) : (
            <div className="h-[500px]">
              <Calendar
                localizer={localizer}
                events={events}
                date={currentDate}
                onNavigate={(d) => setCurrentDate(d)}
                onSelectEvent={(e) => setSelectedEvent(e as CalendarEvent)}
                views={['month']}
                defaultView="month"
                eventPropGetter={(event) => {
                  const bg =
                    event.kind === 'BOOKING'
                      ? '#1F4D3A'
                      : event.kind === 'HOLD'
                        ? '#E8B04A'
                        : '#D9774A';
                  return {
                    style: {
                      backgroundColor: bg,
                      color: event.kind === 'HOLD' ? '#1B2420' : '#FFFFFF',
                      borderRadius: '4px',
                      border: 'none',
                      fontSize: '12px',
                    },
                  };
                }}
              />
            </div>
          )}
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="font-serif text-lg font-semibold text-ink">Block Dates</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Blocks are rejected if they overlap a confirmed booking or active hold.
            </p>

            {conflictMessage && (
              <div
                role="alert"
                className="mt-3 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-800"
              >
                {conflictMessage}
              </div>
            )}

            <form
              onSubmit={(e) => void form.handleSubmit((v) => createBlockMut.mutate(v))(e)}
              className="mt-4 space-y-3"
            >
              <FormField
                label="Check-in (inclusive)"
                htmlFor="block-checkin"
                error={form.formState.errors.checkIn?.message}
              >
                <Input id="block-checkin" type="date" {...form.register('checkIn')} />
              </FormField>

              <FormField
                label="Check-out (exclusive)"
                htmlFor="block-checkout"
                error={form.formState.errors.checkOut?.message}
              >
                <Input id="block-checkout" type="date" {...form.register('checkOut')} />
              </FormField>

              <FormField label="Reason" htmlFor="block-reason">
                <Input id="block-reason" placeholder="Pool maintenance" {...form.register('reason')} />
              </FormField>

              <Button type="submit" disabled={createBlockMut.isPending} className="w-full">
                {createBlockMut.isPending ? 'Blocking...' : 'Create Date Block'}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="font-serif text-lg font-semibold text-ink">Active Blocks This Month</h2>
            {!data || data.blocks.length === 0 ? (
              <p className="mt-2 text-xs text-ink-muted">No blocks in this date range.</p>
            ) : (
              <ul className="mt-3 space-y-2">
                {data.blocks.map((bl) => (
                  <li
                    key={bl.id}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-ink">
                        {formatDateRange(bl.checkIn, bl.checkOut, activeFarmhouse.timezone)}
                      </p>
                      <p className="text-ink-muted">{bl.reason ?? 'Blocked'}</p>
                    </div>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={deleteBlockMut.isPending}
                      onClick={() => deleteBlockMut.mutate(bl.id)}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {selectedEvent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setSelectedEvent(null)}
        >
          <div onClick={(e) => e.stopPropagation()}>
          <Card className="w-full max-w-md">
            <div className="flex items-start justify-between">
              <h2 className="font-serif text-lg font-semibold text-ink">
                {selectedEvent.kind === 'BOOKING'
                  ? 'Booking Details'
                  : selectedEvent.kind === 'HOLD'
                    ? 'Active Hold'
                    : 'Date Block'}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="text-ink-muted hover:text-ink"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {selectedEvent.kind === 'BOOKING' ? (
              bookingQuery.isLoading ? (
                <Skeleton className="mt-4 h-40" />
              ) : bookingQuery.isError || !bookingQuery.data ? (
                <p className="mt-4 text-sm text-rose-700">Could not load booking details.</p>
              ) : (
                <BookingDetailView booking={bookingQuery.data} timezone={activeFarmhouse.timezone} />
              )
            ) : selectedEvent.kind === 'HOLD' ? (
              <div className="mt-4 space-y-2 text-sm text-ink">
                <p>
                  <span className="text-ink-muted">Dates:</span>{' '}
                  {formatDateRange(
                    selectedEvent.start.toISOString().slice(0, 10),
                    selectedEvent.end.toISOString().slice(0, 10),
                    activeFarmhouse.timezone,
                  )}
                </p>
                <p>
                  <span className="text-ink-muted">Guests:</span> {selectedEvent.guestCount ?? '—'}
                </p>
                {selectedEvent.expiresAt && (
                  <p>
                    <span className="text-ink-muted">Expires:</span>{' '}
                    {format(new Date(selectedEvent.expiresAt), 'dd MMM yyyy, hh:mm a')}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-ink">
                <p>
                  <span className="text-ink-muted">Dates:</span>{' '}
                  {formatDateRange(
                    selectedEvent.start.toISOString().slice(0, 10),
                    selectedEvent.end.toISOString().slice(0, 10),
                    activeFarmhouse.timezone,
                  )}
                </p>
                {selectedEvent.reason && (
                  <p>
                    <span className="text-ink-muted">Reason:</span> {selectedEvent.reason}
                  </p>
                )}
                <Button
                  variant="danger"
                  size="sm"
                  disabled={deleteBlockMut.isPending}
                  onClick={() => {
                    deleteBlockMut.mutate(selectedEvent.id, {
                      onSuccess: () => setSelectedEvent(null),
                    });
                  }}
                >
                  Remove Block
                </Button>
              </div>
            )}
          </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function BookingDetailView({
  booking,
  timezone,
}: {
  booking: BookingDetail;
  timezone: string;
}) {
  const total = booking.totalPaise / 100;
  return (
    <div className="mt-4 space-y-3 text-sm text-ink">
      <p className="font-medium text-ink">{booking.customerName ?? 'Guest'}</p>
      {booking.customerPhone && (
        <p>
          <span className="text-ink-muted">Phone:</span> {booking.customerPhone}
        </p>
      )}
      <p>
        <span className="text-ink-muted">Reference:</span> {booking.referenceCode}
      </p>
      <p>
        <span className="text-ink-muted">Dates:</span>{' '}
        {formatDateRange(booking.checkIn, booking.checkOut, timezone)}
      </p>
      <p>
        <span className="text-ink-muted">Guests:</span> {booking.guestCount}
      </p>
      <p>
        <span className="text-ink-muted">Total:</span> ₹{total.toLocaleString('en-IN')}
      </p>
      <p>
        <span className="text-ink-muted">Status:</span> {booking.bookingState} · {booking.paymentState}
      </p>
      {booking.slotUsages && booking.slotUsages.length > 0 && (
        <div>
          <p className="text-ink-muted">Day-use slots:</p>
          <ul className="mt-1 list-disc pl-5">
            {booking.slotUsages.map((u) => (
              <li key={u.id}>
                {u.slot.name} — {u.slot.startTime}–{u.slot.endTime} on{' '}
                {format(new Date(u.usageDate), 'dd MMM yyyy')}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Link
        to={`/admin/bookings/${booking.id}`}
        className="inline-block text-sm font-medium text-brand-green underline"
      >
        Open full booking page →
      </Link>
    </div>
  );
}
