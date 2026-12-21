import { Fragment, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Button, Card, Input, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateInTimezone, formatDateRange, formatInrFromPaise } from '../../lib/format.js';
import type { PlatformCustomer } from '../../lib/apiClient.js';

const STATE_STYLES: Record<string, string> = {
  CONFIRMED: 'bg-emerald-100 text-emerald-800',
  CHECKED_IN: 'bg-blue-100 text-blue-800',
  COMPLETED: 'bg-stone-200 text-stone-700',
  CANCELLED: 'bg-rose-100 text-rose-800',
  REJECTED: 'bg-rose-100 text-rose-800',
};

function CustomerBookings({ customerId }: { customerId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ['superadmin-customer-bookings', customerId],
    queryFn: () => api.listSuperAdminCustomerBookings(customerId),
  });

  if (isLoading) return <Skeleton className="h-16" />;
  const bookings = data?.data ?? [];
  if (bookings.length === 0) {
    return <p className="text-xs text-ink-muted">No bookings yet.</p>;
  }
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="text-ink-muted">
          <th className="py-1.5 pr-3">Reference</th>
          <th className="py-1.5 pr-3">Farmhouse</th>
          <th className="py-1.5 pr-3">Dates</th>
          <th className="py-1.5 pr-3">Guests</th>
          <th className="py-1.5 pr-3">Total</th>
          <th className="py-1.5 pr-3">Paid</th>
          <th className="py-1.5">State</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/60">
        {bookings.map((b) => (
          <tr key={b.id}>
            <td className="py-1.5 pr-3">
              <Link
                to={`/admin/bookings/${b.id}`}
                className="font-mono font-semibold text-primary underline-offset-2 hover:underline"
              >
                {b.referenceCode}
              </Link>
            </td>
            <td className="py-1.5 pr-3 text-ink">{b.farmhouse.name}</td>
            <td className="py-1.5 pr-3 text-ink-muted">
              {formatDateRange(b.checkIn, b.checkOut)}
            </td>
            <td className="py-1.5 pr-3 text-ink-muted">{b.guestCount}</td>
            <td className="py-1.5 pr-3 text-ink">{formatInrFromPaise(b.totalPaise)}</td>
            <td className="py-1.5 pr-3 text-ink">{formatInrFromPaise(b.paidPaise)}</td>
            <td className="py-1.5">
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${STATE_STYLES[b.bookingState] ?? 'bg-stone-100 text-stone-600'}`}>
                {b.bookingState.replace(/_/g, ' ')}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SuperAdminCustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-customers', search, page],
    queryFn: () =>
      api.listSuperAdminCustomers({ page, limit: 20, search: search || undefined }).then((r) => r),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Customers</h1>
        <p className="text-sm text-ink-muted">
          All registered customers — click a row to see their bookings.
        </p>
      </div>

      <Card>
        <Input
          aria-label="Search customers"
          placeholder="Search by name, email or phone…"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
      </Card>

      <Card>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : isError || !data ? (
          <p className="text-sm text-rose-700">Unable to load customers.</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-ink-muted">No customers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border text-xs uppercase text-ink-muted">
                <tr>
                  <th className="w-8 py-2" />
                  <th className="py-2">Name</th>
                  <th className="py-2">Contact</th>
                  <th className="py-2">City</th>
                  <th className="py-2">Stays</th>
                  <th className="py-2">Farmhouses</th>
                  <th className="py-2">Total Paid</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((c: PlatformCustomer) => (
                  <Fragment key={c.id}>
                    <tr
                      className="cursor-pointer hover:bg-cream/50"
                      onClick={() => setExpandedId(expandedId === c.id ? null : c.id)}
                    >
                      <td className="py-2">
                        {expandedId === c.id ? (
                          <ChevronDown className="h-4 w-4 text-ink-muted" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-ink-muted" />
                        )}
                      </td>
                      <td className="py-2 font-medium text-ink">{c.fullName}</td>
                      <td className="py-2 text-ink-muted">{c.phone ?? c.email ?? '—'}</td>
                      <td className="py-2 text-ink-muted">{c.customerProfile?.city ?? '—'}</td>
                      <td className="py-2 font-semibold">
                        {c.stats?.stays ?? c._count?.bookings ?? c.bookingCount ?? 0}
                      </td>
                      <td className="py-2 text-ink-muted">
                        {c.stats && c.stats.farmhouseNames.length > 0 ? (
                          <span title={c.stats.farmhouseNames.join(', ')}>
                            {c.stats.farmhouseNames.length} farmhouse
                            {c.stats.farmhouseNames.length > 1 ? 's' : ''}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2 font-medium text-ink">
                        {c.stats && c.stats.paidPaise > 0
                          ? formatInrFromPaise(c.stats.paidPaise)
                          : '—'}
                      </td>
                      <td className="py-2">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            c.isActive && !c.customerProfile?.isBlocked
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {c.customerProfile?.isBlocked
                            ? 'Blocked'
                            : c.isActive
                              ? 'Active'
                              : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2 text-xs text-ink-muted">
                        {formatDateInTimezone(c.createdAt)}
                      </td>
                    </tr>
                    {expandedId === c.id && (
                      <tr>
                        <td colSpan={9} className="bg-cream/60 px-4 py-3">
                          <CustomerBookings customerId={c.id} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-ink-muted">
              Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} customers
            </span>
            <div className="flex gap-2">
              <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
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
