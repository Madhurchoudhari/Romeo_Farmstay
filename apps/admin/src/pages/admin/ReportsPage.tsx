import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Input, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

export function AdminReportsPage() {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [applied, setApplied] = useState({ from: '', to: '' });

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-reports-summary', applied.from, applied.to],
    queryFn: () =>
      api
        .getAdminReportsSummary({
          ...(applied.from ? { from: `${applied.from}T00:00:00.000Z` } : {}),
          ...(applied.to ? { to: `${applied.to}T23:59:59.999Z` } : {}),
        })
        .then((r) => r.data),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Reports</h1>
        <p className="text-sm text-ink-muted">Booking and revenue summary for your farmhouse.</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="r-from">
              From
            </label>
            <Input id="r-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="r-to">
              To
            </label>
            <Input id="r-to" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setApplied({ from, to })}
          >
            Apply
          </Button>
        </div>
      </Card>

      {isLoading ? (
        <Skeleton className="h-40" />
      ) : isError || !data ? (
        <p className="text-sm text-rose-700">Unable to load report.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <p className="text-xs font-semibold uppercase text-ink-muted">Total bookings</p>
            <p className="mt-1 font-serif text-2xl font-bold text-ink">{data.totalBookings}</p>
          </Card>
          <Card>
            <p className="text-xs font-semibold uppercase text-ink-muted">Revenue collected</p>
            <p className="mt-1 font-serif text-2xl font-bold text-ink">
              {formatInrFromPaise(data.revenuePaise)}
            </p>
          </Card>
          {Object.entries(data.bookingsByState)
            .slice(0, 6)
            .map(([state, count]) => (
              <Card key={state}>
                <p className="text-xs font-semibold uppercase text-ink-muted">{state}</p>
                <p className="mt-1 font-serif text-2xl font-bold text-ink">{count}</p>
              </Card>
            ))}
        </div>
      )}
    </div>
  );
}
