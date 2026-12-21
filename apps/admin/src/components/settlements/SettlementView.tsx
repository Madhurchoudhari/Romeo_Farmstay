import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Input, Select, Skeleton } from '../ui/Primitives.js';
import { useToast } from '../ui/Toast.js';
import {
  api,
  ApiClientError,
  type FarmhouseRecord,
  type PendingSettlementItem,
  type SettledItem,
} from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

function fmtDate(d: string): string {
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function StatCard({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: 'green' | 'amber' | 'neutral' }) {
  const tones = {
    green: 'text-forest',
    amber: 'text-amber-700',
    neutral: 'text-ink',
  } as const;
  return (
    <Card className="p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted">{label}</p>
      <p className={`mt-1 font-serif text-xl font-bold ${tones[tone ?? 'neutral']}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-ink-muted">{hint}</p>}
    </Card>
  );
}

export function SettlementView({
  mode,
  farmhouses,
}: {
  mode: 'admin' | 'superadmin';
  farmhouses: FarmhouseRecord[];
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const isSuperAdmin = mode === 'superadmin';

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [farmhouseId, setFarmhouseId] = useState('');
  const [status, setStatus] = useState<'ALL' | 'PENDING' | 'SETTLED'>('ALL');
  const [settleTarget, setSettleTarget] = useState<PendingSettlementItem | null>(null);

  const params = {
    from: from || undefined,
    to: to || undefined,
    farmhouseId: farmhouseId || undefined,
    status,
  };

  const queryKey = [isSuperAdmin ? 'superadmin-settlements' : 'admin-settlements', params];
  const { data, isLoading, isError } = useQuery({
    queryKey,
    queryFn: () =>
      (isSuperAdmin ? api.listSuperadminSettlements(params) : api.listAdminSettlements(params)).then(
        (r) => r.data
      ),
  });

  const unsettleMutation = useMutation({
    mutationFn: (bookingId: string) => api.unsettleBooking(bookingId),
    onSuccess: async () => {
      showSuccess('Settlement removed — booking is pending again.');
      await queryClient.invalidateQueries({ queryKey });
    },
    onError: (e) => showError(e instanceof ApiClientError ? e.message : 'Failed to remove settlement'),
  });

  const summary = data?.summary;

  return (
    <div className="space-y-5">
      {/* Filters */}
      <Card className="flex flex-wrap items-end gap-3 p-4">
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">From</label>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="!w-40" />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">To</label>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="!w-40" />
        </div>
        {farmhouses.length > 0 && (
          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Farmhouse</label>
            <Select value={farmhouseId} onChange={(e) => setFarmhouseId(e.target.value)} className="!w-52">
              <option value="">All farmhouses</option>
              {farmhouses.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </Select>
          </div>
        )}
        <div>
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-ink-muted">Status</label>
          <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="!w-36">
            <option value="ALL">All</option>
            <option value="PENDING">Pending</option>
            <option value="SETTLED">Settled</option>
          </Select>
        </div>
        {(from || to || farmhouseId || status !== 'ALL') && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setFrom(''); setTo(''); setFarmhouseId(''); setStatus('ALL');
            }}
          >
            Reset
          </Button>
        )}
        {data && (
          <p className="ml-auto text-xs text-ink-muted">
            Default commission: <span className="font-semibold text-ink">{data.commissionPercent}%</span>
            <span className="ml-1 text-ink-muted/70">(farmhouse overrides apply per booking)</span>
          </p>
        )}
      </Card>

      {/* Summary */}
      {isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
        </div>
      ) : summary ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Pending Payout" value={formatInrFromPaise(summary.pendingNetPaise)} hint={`${summary.pendingCount} bookings · incl. ${formatInrFromPaise(summary.pendingCommissionPaise)} commission`} tone="amber" />
          <StatCard label="Settled Paid Out" value={formatInrFromPaise(summary.settledNetPaise)} hint={`${summary.settledCount} bookings`} tone="green" />
          <StatCard label="Total Collected" value={formatInrFromPaise(summary.totalGrossPaise)} />
          <StatCard label="Commission Earned" value={formatInrFromPaise(summary.totalCommissionPaise)} />
          <StatCard label="Net Payable (all)" value={formatInrFromPaise(summary.totalNetPaise)} />
        </div>
      ) : null}

      {isError && <Card className="p-4 text-sm text-rose-700">Unable to load settlements.</Card>}

      {/* Pending */}
      {(status === 'ALL' || status === 'PENDING') && (
        <Card className="overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-serif text-lg font-bold text-ink">Pending Settlement</h2>
            <p className="text-xs text-ink-muted">
              Money collected from guests — commission deducted, net payable to farmhouse.
            </p>
          </div>
          {isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          ) : !data || data.pending.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-muted">No pending settlements.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-cream/60 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="px-4 py-2">Booking</th>
                    <th className="px-4 py-2">Guest</th>
                    {isSuperAdmin && <th className="px-4 py-2">Farmhouse</th>}
                    <th className="px-4 py-2">Dates</th>
                    <th className="px-4 py-2 text-right">Collected</th>
                    <th className="px-4 py-2 text-right">Commission</th>
                    <th className="px-4 py-2 text-right">Net Payable</th>
                    {isSuperAdmin && <th className="px-4 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.pending.map((p) => (
                    <tr key={p.bookingId} className="hover:bg-cream/40">
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-xs font-semibold text-ink">{p.referenceCode}</p>
                        <p className="text-[11px] text-ink-muted">{p.guestCount} guest{p.guestCount === 1 ? '' : 's'} · {p.bookingState}</p>
                      </td>
                      <td className="px-4 py-2.5 text-ink">{p.customerName ?? '—'}</td>
                      {isSuperAdmin && <td className="px-4 py-2.5 text-ink-muted">{p.farmhouseName}</td>}
                      <td className="px-4 py-2.5 text-ink-muted">{fmtDate(p.checkIn)} → {fmtDate(p.checkOut)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-ink">{formatInrFromPaise(p.grossPaise)}</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">
                        −{formatInrFromPaise(p.commissionPaise)}
                        <span className="ml-1 text-[10px] text-ink-muted/70">({p.commissionPercent}%)</span>
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-forest">{formatInrFromPaise(p.netPaise)}</td>
                      {isSuperAdmin && (
                        <td className="px-4 py-2.5 text-right">
                          <Button size="sm" onClick={() => setSettleTarget(p)}>Settle</Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* Settled */}
      {(status === 'ALL' || status === 'SETTLED') && (
        <Card className="overflow-hidden">
          <div className="border-b border-border px-4 py-3">
            <h2 className="font-serif text-lg font-bold text-ink">Settlement History</h2>
            <p className="text-xs text-ink-muted">Payments already sent to farmhouse admins.</p>
          </div>
          {isLoading ? (
            <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
          ) : !data || data.settled.length === 0 ? (
            <p className="p-6 text-center text-sm text-ink-muted">No settlements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-sm">
                <thead>
                  <tr className="border-b border-border bg-cream/60 text-left text-[11px] font-semibold uppercase tracking-wide text-ink-muted">
                    <th className="px-4 py-2">Booking</th>
                    <th className="px-4 py-2">Guest</th>
                    {isSuperAdmin && <th className="px-4 py-2">Farmhouse</th>}
                    <th className="px-4 py-2">Stay Dates</th>
                    <th className="px-4 py-2 text-right">Collected</th>
                    <th className="px-4 py-2 text-right">Commission</th>
                    <th className="px-4 py-2 text-right">Paid Out</th>
                    <th className="px-4 py-2">Settled On</th>
                    <th className="px-4 py-2">Mode / Ref</th>
                    {isSuperAdmin && <th className="px-4 py-2" />}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.settled.map((s: SettledItem) => (
                    <tr key={s.settlementId} className="hover:bg-cream/40">
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-xs font-semibold text-ink">{s.referenceCode}</p>
                      </td>
                      <td className="px-4 py-2.5 text-ink">{s.customerName ?? '—'}</td>
                      {isSuperAdmin && <td className="px-4 py-2.5 text-ink-muted">{s.farmhouseName}</td>}
                      <td className="px-4 py-2.5 text-ink-muted">{fmtDate(s.checkIn)} → {fmtDate(s.checkOut)}</td>
                      <td className="px-4 py-2.5 text-right font-medium text-ink">{formatInrFromPaise(s.grossPaise)}</td>
                      <td className="px-4 py-2.5 text-right text-ink-muted">
                        −{formatInrFromPaise(s.commissionPaise)}
                        {s.commissionPercent !== null && (
                          <span className="ml-1 text-[10px] text-ink-muted/70">({s.commissionPercent}%)</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-bold text-forest">{formatInrFromPaise(s.netPaise)}</td>
                      <td className="px-4 py-2.5 text-ink-muted">{fmtDate(s.settledAt)}</td>
                      <td className="px-4 py-2.5 text-ink-muted">
                        {[s.method, s.reference].filter(Boolean).join(' · ') || '—'}
                      </td>
                      {isSuperAdmin && (
                        <td className="px-4 py-2.5 text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-rose-700"
                            disabled={unsettleMutation.isPending}
                            onClick={() => {
                              if (window.confirm(`Remove settlement for ${s.referenceCode}? It will move back to pending.`)) {
                                unsettleMutation.mutate(s.bookingId);
                              }
                            }}
                          >
                            Undo
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {settleTarget && (
        <SettleModal
          item={settleTarget}
          defaultPercent={settleTarget.commissionPercent ?? data?.commissionPercent ?? 10}
          onClose={() => setSettleTarget(null)}
          onDone={async () => {
            setSettleTarget(null);
            await queryClient.invalidateQueries({ queryKey });
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Settle modal (superadmin only)
// ---------------------------------------------------------------------------

function SettleModal({
  item,
  defaultPercent,
  onClose,
  onDone,
}: {
  item: PendingSettlementItem;
  defaultPercent: number;
  onClose: () => void;
  onDone: () => Promise<void>;
}) {
  const { showSuccess, showError } = useToast();
  const [percent, setPercent] = useState(String(defaultPercent));
  const [method, setMethod] = useState('UPI');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');

  const pct = Math.min(100, Math.max(0, Number(percent) || 0));
  const commission = Math.round((item.grossPaise * pct) / 100);
  const net = item.grossPaise - commission;

  const mutation = useMutation({
    mutationFn: () =>
      api.settleBooking(item.bookingId, {
        method: method as 'UPI' | 'BANK_TRANSFER' | 'CASH' | 'OTHER',
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
        commissionPercent: pct,
      }),
    onSuccess: async () => {
      showSuccess(`Settlement recorded — ${formatInrFromPaise(net)} paid out.`);
      await onDone();
    },
    onError: (e) => showError(e instanceof ApiClientError ? e.message : 'Settlement failed'),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-serif text-lg font-bold text-ink">Settle Payment</h3>
        <p className="mt-1 text-xs text-ink-muted">
          {item.referenceCode} · {item.customerName ?? 'Guest'} · {item.farmhouseName}
        </p>

        <div className="mt-4 space-y-2 rounded-lg bg-cream/60 p-3 text-sm">
          <div className="flex justify-between"><span className="text-ink-muted">Collected from guest</span><span className="font-semibold">{formatInrFromPaise(item.grossPaise)}</span></div>
          <div className="flex justify-between"><span className="text-ink-muted">Commission ({pct}%)</span><span>−{formatInrFromPaise(commission)}</span></div>
          <div className="flex justify-between border-t border-border pt-2"><span className="font-semibold text-ink">Pay to farmhouse</span><span className="font-bold text-forest">{formatInrFromPaise(net)}</span></div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Commission %</label>
            <Input type="number" min={0} max={100} step={0.5} value={percent} onChange={(e) => setPercent(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Mode</label>
            <Select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="UPI">UPI</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="CASH">Cash</option>
              <option value="OTHER">Other</option>
            </Select>
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-ink-muted">Reference / UTR (optional)</label>
          <Input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. UTR123456" />
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-xs font-medium text-ink-muted">Notes (optional)</label>
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Any note for records" />
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            {mutation.isPending ? 'Settling…' : `Confirm ${formatInrFromPaise(net)}`}
          </Button>
        </div>
      </div>
    </div>
  );
}
