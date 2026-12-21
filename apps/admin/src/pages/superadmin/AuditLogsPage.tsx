import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button, Card, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { api } from '../../lib/apiClient.js';
import { formatDateInTimezone } from '../../lib/format.js';

export function SuperAdminAuditLogsPage() {
  const [action, setAction] = useState('');
  const [entityType, setEntityType] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-audit-logs', action, entityType, page],
    queryFn: () =>
      api
        .listAuditLogs({
          page,
          limit: 25,
          action: action || undefined,
          entityType: entityType || undefined,
        })
        .then((r) => r),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Audit Logs</h1>
        <p className="text-sm text-ink-muted">Immutable record of administrative actions.</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="al-action">
              Action contains
            </label>
            <Input
              id="al-action"
              placeholder="e.g. BOOKING_STATE"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-muted" htmlFor="al-entity">
              Entity type
            </label>
            <Select
              id="al-entity"
              value={entityType}
              onChange={(e) => {
                setEntityType(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All</option>
              {['booking', 'farmhouse', 'coupon', 'setting', 'user', 'refund', 'payment'].map((t) => (
                <option key={t} value={t}>
                  {t}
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
          <p className="text-sm text-rose-700">Unable to load audit logs.</p>
        ) : data.data.length === 0 ? (
          <p className="text-sm text-ink-muted">No audit entries found.</p>
        ) : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Time</th>
                  <th className="py-2">Actor</th>
                  <th className="py-2">Action</th>
                  <th className="py-2">Entity</th>
                  <th className="py-2">Entity ID</th>
                  <th className="py-2">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.data.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2 text-xs text-ink-muted">
                      {formatDateInTimezone(log.createdAt, 'Asia/Kolkata', true)}
                    </td>
                    <td className="py-2">{log.actor?.fullName ?? 'System'}</td>
                    <td className="py-2">
                      <span className="rounded bg-stone-100 px-2 py-0.5 font-mono text-xs">
                        {log.action}
                      </span>
                    </td>
                    <td className="py-2 text-ink-muted">{log.entityType}</td>
                    <td className="py-2 font-mono text-xs text-ink-muted">
                      {log.entityId ? `${log.entityId.slice(0, 8)}…` : '—'}
                    </td>
                    <td className="py-2 text-xs text-ink-muted">{log.ipAddress ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.meta.totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between text-sm">
            <span className="text-ink-muted">
              Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} entries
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
