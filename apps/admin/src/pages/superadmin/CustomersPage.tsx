import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Input, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateInTimezone } from '../../lib/format.js';

export function SuperAdminCustomersPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-customers', search, page],
    queryFn: () =>
      api.listSuperAdminCustomers({ page, limit: 20, search: search || undefined }).then((r) => r),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Customers</h1>
        <p className="text-sm text-ink-muted">All registered customers across the platform.</p>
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
                  <th className="py-2">Name</th>
                  <th className="py-2">Contact</th>
                  <th className="py-2">City</th>
                  <th className="py-2">Bookings</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-medium text-ink">{c.fullName}</td>
                    <td className="py-2 text-ink-muted">{c.phone ?? c.email ?? '—'}</td>
                    <td className="py-2 text-ink-muted">{c.customerProfile?.city ?? '—'}</td>
                    <td className="py-2 font-semibold">{c._count?.bookings ?? c.bookingCount ?? 0}</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          c.isActive && !c.customerProfile?.isBlocked
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {c.customerProfile?.isBlocked ? 'Blocked' : c.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-ink-muted">
                      {formatDateInTimezone(c.createdAt)}
                    </td>
                  </tr>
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
