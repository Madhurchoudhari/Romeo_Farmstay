import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { PaymentState, PermissionKey } from '@romeo/shared';
import { useAuth } from '../../auth/AuthContext.js';
import { PaymentLinksPanel } from '../../components/payment-links/PaymentLinksPanel.js';
import { Button, Card, Select, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateInTimezone, formatInrFromPaise } from '../../lib/format.js';
import { PAYMENT_STATE_MAP } from '../../lib/statusMaps.js';

export function AdminPaymentsPage() {
  const { assignedFarmhouses, activeFarmhouse, hasPermission } = useAuth();
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-payments', status, page],
    queryFn: () =>
      api
        .listAdminPayments({ page, limit: 20, status: status || undefined })
        .then((r) => r),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Payments</h1>
        <p className="text-sm text-ink-muted">Transactions for your farmhouse.</p>
      </div>

      <Card>
        <div className="flex items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="pay-status">
              Status
            </label>
            <Select
              id="pay-status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              {Object.values(PaymentState).map((s) => (
                <option key={s} value={s}>
                  {PAYMENT_STATE_MAP[s]?.label ?? s}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </Card>

      <Card>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : isError || !data ? (
          <p className="text-sm text-rose-700">Unable to load payments.</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-ink-muted">No transactions yet.</p>
        ) : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Booking</th>
                  <th className="py-2">Gateway ID</th>
                  <th className="py-2">Amount</th>
                  <th className="py-2">Method</th>
                  <th className="py-2">Status</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2 font-mono text-xs">{t.booking?.referenceCode ?? '—'}</td>
                    <td className="py-2 font-mono text-xs text-ink-muted">{t.gatewayPaymentId}</td>
                    <td className="py-2 font-semibold">{formatInrFromPaise(t.amountPaise)}</td>
                    <td className="py-2 text-ink-muted">{t.method ?? (t.isOffline ? 'Offline' : '—')}</td>
                    <td className="py-2">
                      <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-semibold text-primary">
                        {PAYMENT_STATE_MAP[t.status]?.label ?? t.status}
                      </span>
                    </td>
                    <td className="py-2 text-xs text-ink-muted">
                      {formatDateInTimezone(t.createdAt, 'Asia/Kolkata', true)}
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
              Page {data.meta.page} of {data.meta.totalPages}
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

      <PaymentLinksPanel
        scope="admin"
        farmhouses={assignedFarmhouses}
        defaultFarmhouseId={activeFarmhouse?.id}
        canManage={hasPermission(PermissionKey.PAYMENT_LINK_MANAGE)}
      />
    </div>
  );
}
