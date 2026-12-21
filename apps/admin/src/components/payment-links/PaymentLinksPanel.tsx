import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Input, Select, Skeleton } from '../ui/Primitives.js';
import { api, type PaymentLinkRecord } from '../../lib/apiClient.js';
import { formatDateInTimezone, formatInrFromPaise } from '../../lib/format.js';

const WEB_BASE =
  (import.meta.env.VITE_WEB_URL as string | undefined) ||
  `${window.location.protocol}//${window.location.hostname}:3000`;

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: 'bg-emerald-100 text-emerald-800',
  PAID: 'bg-blue-100 text-blue-800',
  CANCELLED: 'bg-rose-100 text-rose-800',
  EXPIRED: 'bg-amber-100 text-amber-800',
};

interface PaymentLinksPanelProps {
  scope: 'admin' | 'superadmin';
  /** Farmhouses the actor can create links for (selector shown when > 1) */
  farmhouses: { id: string; name: string }[];
  defaultFarmhouseId?: string;
  canManage: boolean;
}

export function PaymentLinksPanel({
  scope,
  farmhouses,
  defaultFarmhouseId,
  canManage,
}: PaymentLinksPanelProps) {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [farmhouseFilter, setFarmhouseFilter] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['payment-links', scope, statusFilter, farmhouseFilter],
    queryFn: () =>
      api.listPaymentLinks(scope, {
        status: (statusFilter || 'ALL') as 'ACTIVE' | 'PAID' | 'CANCELLED' | 'ALL',
        farmhouseId: farmhouseFilter || undefined,
        limit: 50,
      }),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => api.cancelPaymentLink(scope, id),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['payment-links', scope] }),
  });

  const linkUrl = (token: string) => `${WEB_BASE}/pay/${token}`;

  const copyLink = async (link: PaymentLinkRecord) => {
    try {
      await navigator.clipboard.writeText(linkUrl(link.token));
      setCopiedId(link.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      window.prompt('Copy payment link', linkUrl(link.token));
    }
  };

  return (
    <Card className="p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div>
          <h2 className="font-serif text-lg font-semibold text-ink">Payment Links</h2>
          <p className="text-xs text-ink-muted">
            Share a secure payment link — customer pays online via Razorpay.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {farmhouses.length > 1 && (
            <Select
              value={farmhouseFilter}
              onChange={(e) => setFarmhouseFilter(e.target.value)}
              aria-label="Filter by farmhouse"
              className="w-auto"
            >
              <option value="">All farmhouses</option>
              {farmhouses.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          )}
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="w-auto"
          >
            <option value="">All statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PAID">Paid</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="EXPIRED">Expired</option>
          </Select>
          {canManage && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              + New Link
            </Button>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-2 p-4">
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : !data || data.data.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-ink-muted">
          No payment links yet.{canManage ? ' Create one to share with a customer.' : ''}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border text-xs uppercase text-ink-muted">
              <tr>
                <th className="px-4 py-2">Amount</th>
                <th className="px-4 py-2">For</th>
                <th className="px-4 py-2">Farmhouse</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2">Expires</th>
                <th className="px-4 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {data.data.map((l) => (
                <tr key={l.id} className="hover:bg-cream/40">
                  <td className="px-4 py-2 font-medium text-ink">
                    {formatInrFromPaise(l.amountPaise)}
                    {l.booking && (
                      <div className="text-[10px] font-normal text-ink-muted">
                        {l.booking.referenceCode}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-2">
                    <div className="text-ink">{l.guestName ?? '—'}</div>
                    {l.note && <div className="text-xs text-ink-muted">{l.note}</div>}
                  </td>
                  <td className="px-4 py-2 text-ink">{l.farmhouse.name}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLES[l.status] ?? 'bg-gray-100 text-gray-700'}`}
                    >
                      {l.status}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-xs text-ink-muted">
                    {formatDateInTimezone(l.expiresAt, 'Asia/Kolkata', true)}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="secondary" size="sm" onClick={() => void copyLink(l)}>
                        {copiedId === l.id ? 'Copied!' : 'Copy Link'}
                      </Button>
                      {canManage && l.status === 'ACTIVE' && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={cancelMutation.isPending}
                          onClick={() => cancelMutation.mutate(l.id)}
                        >
                          Cancel
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {createOpen && (
        <CreateLinkModal
          scope={scope}
          farmhouses={farmhouses}
          defaultFarmhouseId={defaultFarmhouseId}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            void queryClient.invalidateQueries({ queryKey: ['payment-links', scope] });
          }}
        />
      )}
    </Card>
  );
}

function CreateLinkModal({
  scope,
  farmhouses,
  defaultFarmhouseId,
  onClose,
  onCreated,
}: {
  scope: 'admin' | 'superadmin';
  farmhouses: { id: string; name: string }[];
  defaultFarmhouseId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [farmhouseId, setFarmhouseId] = useState(defaultFarmhouseId ?? farmhouses[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [expiryHours, setExpiryHours] = useState('72');
  const [error, setError] = useState('');

  const mutation = useMutation({
    mutationFn: (vars: { scope: 'admin' | 'superadmin'; input: Parameters<typeof api.createPaymentLink>[1] }) =>
      api.createPaymentLink(vars.scope, vars.input),
    onSuccess: onCreated,
  });

  const submit = (e: React.SyntheticEvent) => {
    e.preventDefault();
    const amountRupees = Number(amount);
    if (!farmhouseId) return setError('Select a farmhouse.');
    if (!Number.isFinite(amountRupees) || amountRupees <= 0) {
      return setError('Enter a valid amount.');
    }
    setError('');
    mutation.mutate(
      {
        scope,
        input: {
          farmhouseId,
          amountRupees,
          note: note.trim() || undefined,
          guestName: guestName.trim() || undefined,
          guestPhone: guestPhone.trim() || undefined,
          expiresInHours: expiryHours ? Number(expiryHours) : undefined,
        },
      },
      { onError: (err) => setError(err instanceof Error ? err.message : 'Failed') }
    );
  };

  // Wrap mutationFn signature: api.createPaymentLink(scope, input)
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 shadow-xl">
        <h3 className="font-serif text-lg font-semibold text-ink">New Payment Link</h3>
        <p className="mt-1 text-sm text-ink-muted">
          Customer will see the farmhouse name and amount, then pay securely online.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          {farmhouses.length > 1 && (
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Farmhouse</label>
              <Select value={farmhouseId} onChange={(e) => setFarmhouseId(e.target.value)}>
                {farmhouses.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Amount (₹) <span className="text-rose-700">*</span>
            </label>
            <Input
              type="number"
              min={1}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="e.g. 5000"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">Note (optional)</label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Advance for Dec 20 booking"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Guest name</label>
              <Input value={guestName} onChange={(e) => setGuestName(e.target.value)} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-muted">Guest phone</label>
              <Input value={guestPhone} onChange={(e) => setGuestPhone(e.target.value)} />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-ink-muted">
              Link expires in (hours)
            </label>
            <Input
              type="number"
              min={1}
              max={720}
              value={expiryHours}
              onChange={(e) => setExpiryHours(e.target.value)}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-rose-700">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating...' : 'Create Link'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
