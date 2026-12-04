import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { BookingState } from '@romeo/shared';
import { Button, Card, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateRange, formatInrFromPaise } from '../../lib/format.js';

export function SuperAdminBookingsPage() {
  const [state, setState] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-bookings', state, search, page],
    queryFn: () =>
      api
        .listSuperAdminBookings({
          page,
          limit: 20,
          bookingState: state || undefined,
          search: search || undefined,
        })
        .then((r) => r),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">All Bookings</h1>
        <p className="text-sm text-ink-muted">Platform-wide booking list.</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="sb-state">
              State
            </label>
            <Select
              id="sb-state"
              value={state}
              onChange={(e) => {
                setState(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All states</option>
              {Object.values(BookingState).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex-1">
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="sb-search">
              Search (name / phone / reference)
            </label>
            <Input
              id="sb-search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Type to filter…"
            />
          </div>
        </div>
      </Card>

      <Card>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : isError || !data ? (
          <p className="text-sm text-rose-700">Unable to load bookings.</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-ink-muted">No bookings found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Reference</th>
                  <th className="py-2">Farmhouse</th>
                  <th className="py-2">Customer</th>
                  <th className="py-2">Dates</th>
                  <th className="py-2">State</th>
                  <th className="py-2">Payment</th>
                  <th className="py-2">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((b) => (
                  <tr key={b.id}>
                    <td className="py-2 font-mono text-xs">
                      <Link to={`/admin/bookings/${b.id}`} className="text-primary underline">
                        {b.referenceCode}
                      </Link>
                    </td>
                    <td className="py-2">{b.farmhouse.name}</td>
                    <td className="py-2">{b.customer.fullName}</td>
                    <td className="py-2 text-xs text-ink-muted">
                      {formatDateRange(b.checkIn, b.checkOut)}
                    </td>
                    <td className="py-2">
                      <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-primary">
                        {b.bookingState}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-ink-muted">{b.paymentState}</td>
                    <td className="py-2 font-semibold">{formatInrFromPaise(b.totalPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-ink-muted">
              Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} bookings
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Prev
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}
