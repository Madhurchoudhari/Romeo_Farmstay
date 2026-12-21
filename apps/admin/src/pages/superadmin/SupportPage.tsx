import { Fragment, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';
import { formatDateInTimezone } from '../../lib/format.js';

const STATUS_OPTIONS = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
const STATUS_STYLES: Record<string, string> = {
  OPEN: 'bg-amber-100 text-amber-800',
  IN_PROGRESS: 'bg-blue-100 text-blue-800',
  RESOLVED: 'bg-emerald-100 text-emerald-800',
  CLOSED: 'bg-stone-200 text-stone-600',
};

export function SupportPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const ticketsQuery = useQuery({
    queryKey: ['superadmin-support-tickets', statusFilter],
    queryFn: () =>
      api.listSupportTickets({ page: 1, limit: 50, status: statusFilter || undefined }),
  });

  const errorsQuery = useQuery({
    queryKey: ['superadmin-error-logs'],
    queryFn: () => api.listErrorLogs(),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.updateSupportTicket(id, { status }),
    onSuccess: async () => {
      showSuccess('Ticket updated.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-support-tickets'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const tickets = ticketsQuery.data?.data ?? [];
  const errors = errorsQuery.data?.data ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Support</h1>
        <p className="text-sm text-ink-muted">
          Customer &amp; admin reported issues, plus application error logs.
        </p>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-serif text-lg font-semibold text-ink">Support Tickets</h2>
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-44"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s.replace('_', ' ')}
              </option>
            ))}
          </Select>
        </div>

        {ticketsQuery.isLoading ? (
          <Skeleton className="h-40" />
        ) : tickets.length === 0 ? (
          <p className="text-sm text-ink-muted">No support tickets found.</p>
        ) : (
          <div className="max-h-[60vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Ref</th>
                  <th className="py-2 pr-3">Reporter</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Subject</th>
                  <th className="py-2 pr-3">Farmhouse</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Update</th>
                  <th className="py-2">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {tickets.map((t) => (
                  <Fragment key={t.id}>
                    <tr
                      className="cursor-pointer hover:bg-cream/50"
                      onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
                    >
                      <td className="py-2.5 pr-3 font-mono text-xs font-semibold text-primary">
                        {t.referenceCode}
                      </td>
                      <td className="py-2.5 pr-3">
                        <p className="font-medium text-ink">
                          {t.reporter?.fullName ?? t.reporterName ?? 'Anonymous'}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {t.reporter?.phone ?? t.reporterPhone ?? t.reporter?.email ?? t.reporterEmail ?? '—'}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 text-ink-muted">{t.category}</td>
                      <td className="max-w-[220px] truncate py-2.5 pr-3 text-ink">
                        {t.subject}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-muted">
                        {t.farmhouse?.name ?? '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLES[t.status] ?? 'bg-stone-100 text-stone-600'}`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3" onClick={(e) => e.stopPropagation()}>
                        <Select
                          aria-label={`Update status for ${t.referenceCode}`}
                          value={t.status}
                          disabled={updateMut.isPending}
                          onChange={(e) =>
                            updateMut.mutate({ id: t.id, status: e.target.value })
                          }
                          className="w-32 py-1 text-xs"
                        >
                          {STATUS_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s.replace('_', ' ')}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="py-2.5 text-xs text-ink-muted">
                        {formatDateInTimezone(t.createdAt)}
                      </td>
                    </tr>
                    {expandedId === t.id && (
                      <tr>
                        <td colSpan={8} className="bg-cream/60 px-4 py-3">
                          <p className="text-sm text-ink">{t.message}</p>
                          {t.resolutionNote && (
                            <p className="mt-2 text-xs text-ink-muted">
                              <span className="font-semibold">Resolution:</span>{' '}
                              {t.resolutionNote}
                            </p>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Application Error Logs</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Unhandled server errors captured automatically across the platform.
        </p>
        {errorsQuery.isLoading ? (
          <Skeleton className="mt-4 h-32" />
        ) : errors.length === 0 ? (
          <p className="mt-4 text-sm text-ink-muted">No errors logged. All good.</p>
        ) : (
          <div className="mt-4 max-h-[50vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Method</th>
                  <th className="py-2 pr-3">Path</th>
                  <th className="py-2 pr-3">Error</th>
                  <th className="py-2">Correlation ID</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {errors.map((e) => (
                  <tr key={e.id}>
                    <td className="py-2 pr-3 text-xs text-ink-muted">
                      {formatDateInTimezone(e.createdAt)}
                    </td>
                    <td className="py-2 pr-3 font-mono text-xs">{e.method ?? '—'}</td>
                    <td className="max-w-[240px] truncate py-2 pr-3 font-mono text-xs text-ink-muted">
                      {e.path ?? '—'}
                    </td>
                    <td className="max-w-[320px] truncate py-2 pr-3 text-xs text-rose-700">
                      {e.message}
                    </td>
                    <td className="py-2 font-mono text-[10px] text-ink-muted">
                      {e.correlationId ?? '—'}
                    </td>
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
