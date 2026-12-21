import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Card, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateInTimezone, formatInrFromPaise } from '../../lib/format.js';

export function SuperAdminDashboardPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-dashboard'],
    queryFn: () => api.getSuperAdminDashboard().then((r) => r.data),
    refetchInterval: 60_000,
  });

  const errorsQuery = useQuery({
    queryKey: ['superadmin-error-logs-preview'],
    queryFn: () => api.listErrorLogs(),
    refetchInterval: 60_000,
  });
  const recentErrors = (errorsQuery.data?.data ?? []).slice(0, 5);

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
    );
  }

  if (isError || !data) {
    return <p className="text-sm text-rose-700">Unable to load dashboard.</p>;
  }

  const cards = [
    { label: 'Farmhouses', value: `${data.farmhouses.active} / ${data.farmhouses.total}`, hint: `${data.farmhouses.published} published` },
    { label: 'Total bookings', value: String(data.bookings.total), hint: `${data.bookings.confirmedArrivalsNext30Days} confirmed arrivals (30d)` },
    { label: 'Revenue collected', value: formatInrFromPaise(data.revenuePaise), hint: 'Captured/paid bookings' },
    { label: 'Pending requests', value: String(data.pending.bookingRequests), hint: 'Awaiting approve/reject' },
    { label: 'Refund queue', value: String(data.pending.refunds), hint: 'Refund pending/review' },
    { label: 'Upcoming arrivals', value: String(data.bookings.upcomingArrivalsNext30Days), hint: 'Next 30 days' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Platform Dashboard</h1>
        <p className="text-sm text-ink-muted">Live overview across all farmhouses.</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <Card key={c.label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{c.label}</p>
            <p className="mt-1 font-serif text-2xl font-bold text-ink">{c.value}</p>
            <p className="mt-1 text-xs text-ink-muted">{c.hint}</p>
          </Card>
        ))}
      </div>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-ink">Recent bookings</h2>
          <Link to="/superadmin/bookings" className="text-xs font-semibold text-primary underline">
            View all
          </Link>
        </div>
        <div className="mt-3 max-h-[65vh] overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
              <tr>
                <th className="py-2">Reference</th>
                <th className="py-2">Farmhouse</th>
                <th className="py-2">Customer</th>
                <th className="py-2">Dates</th>
                <th className="py-2">State</th>
                <th className="py-2">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.recentBookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 font-mono text-xs">{b.referenceCode}</td>
                  <td className="py-2">{b.farmhouse.name}</td>
                  <td className="py-2">{b.customer.fullName}</td>
                  <td className="py-2 text-xs text-ink-muted">
                    {b.checkIn.slice(0, 10)} → {b.checkOut.slice(0, 10)}
                  </td>
                  <td className="py-2">
                    <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-primary">
                      {b.bookingState}
                    </span>
                  </td>
                  <td className="py-2 font-semibold">{formatInrFromPaise(b.totalPaise)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-lg font-semibold text-ink">Recent application errors</h2>
          <Link to="/superadmin/support" className="text-xs font-semibold text-primary underline">
            View support &amp; logs
          </Link>
        </div>
        {recentErrors.length === 0 ? (
          <p className="mt-3 text-sm text-ink-muted">No errors recorded — everything is running smoothly.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Time</th>
                  <th className="py-2">Endpoint</th>
                  <th className="py-2">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {recentErrors.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 text-xs text-ink-muted">{formatDateInTimezone(e.createdAt)}</td>
                    <td className="py-2 font-mono text-xs text-ink-muted">
                      {e.method ?? ''} {e.path ?? ''}
                    </td>
                    <td className="max-w-[420px] truncate py-2 text-xs text-rose-700">{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
