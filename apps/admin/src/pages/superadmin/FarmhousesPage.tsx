import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import {
  BookingMode,
  createFarmhouseSchema,
  type CreateFarmhouseInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Plus, Power } from 'lucide-react';
import { ConfirmActionDialog } from '../../components/bookings/ConfirmActionDialog.js';
import { Button, Card, EmptyState, FormField, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type FarmhouseRecord } from '../../lib/apiClient.js';

function FarmhouseFormModal({
  farmhouse,
  onClose,
}: {
  farmhouse: FarmhouseRecord | null;
  onClose: () => void;
}) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const isEdit = Boolean(farmhouse);
  const [commission, setCommission] = useState(
    farmhouse?.commissionPercentOverride != null ? String(farmhouse.commissionPercentOverride) : ''
  );

  const form = useForm<CreateFarmhouseInput>({
    resolver: zodResolver(createFarmhouseSchema),
    defaultValues: farmhouse
      ? {
          name: farmhouse.name,
          slug: farmhouse.slug,
          description: farmhouse.description ?? undefined,
          city: farmhouse.city ?? undefined,
          state: farmhouse.state ?? undefined,
          pincode: farmhouse.pincode ?? undefined,
          contactPhone: farmhouse.contactPhone ?? undefined,
          timezone: farmhouse.timezone,
          bookingMode: farmhouse.bookingMode,
          maxGuests: farmhouse.maxGuests,
          bedrooms: farmhouse.bedrooms,
          bathrooms: farmhouse.bathrooms,
          checkInTime: farmhouse.checkInTime,
          checkOutTime: farmhouse.checkOutTime,
          minNights: farmhouse.minNights,
          isActive: farmhouse.isActive,
          isPublished: farmhouse.isPublished,
        }
      : {
          timezone: 'Asia/Kolkata',
          bookingMode: BookingMode.INSTANT,
          maxGuests: 8,
          bedrooms: 2,
          bathrooms: 2,
          checkInTime: '14:00',
          checkOutTime: '11:00',
          minNights: 1,
          isActive: true,
          isPublished: true,
        },
  });

  const mut = useMutation({
    mutationFn: async (values: CreateFarmhouseInput) => {
      if (!isEdit) return api.createFarmhouse(values);
      await api.updateFarmhouse(farmhouse!.id, values);
      const pct = commission.trim() === '' ? null : Number(commission);
      await api.setFarmhouseCommission(farmhouse!.id, pct !== null && Number.isFinite(pct) ? pct : null);
      return null;
    },
    onSuccess: async () => {
      showSuccess(isEdit ? 'Farmhouse updated.' : 'Farmhouse created.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-farmhouses'] });
      onClose();
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Save failed'),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-ink">
            {isEdit ? `Edit ${farmhouse!.name}` : 'Add Farmhouse'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-2 py-1 text-sm text-ink-muted hover:bg-cream"
          >
            ✕
          </button>
        </div>
        <form
          onSubmit={(e) => void form.handleSubmit((v) => mut.mutate(v))(e)}
          className="mt-4 space-y-3"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="Name" htmlFor="fh-name" error={form.formState.errors.name?.message}>
              <Input id="fh-name" {...form.register('name')} />
            </FormField>
            <FormField label="Slug" htmlFor="fh-slug" error={form.formState.errors.slug?.message}>
              <Input id="fh-slug" placeholder="my-farmhouse" {...form.register('slug')} />
            </FormField>
          </div>
          <FormField label="Description" htmlFor="fh-desc">
            <textarea
              id="fh-desc"
              rows={2}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
              {...form.register('description')}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="City" htmlFor="fh-city">
              <Input id="fh-city" {...form.register('city')} />
            </FormField>
            <FormField label="State" htmlFor="fh-state">
              <Input id="fh-state" {...form.register('state')} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Pincode" htmlFor="fh-pin">
              <Input id="fh-pin" {...form.register('pincode')} />
            </FormField>
            <FormField label="Contact Phone" htmlFor="fh-phone">
              <Input id="fh-phone" {...form.register('contactPhone')} />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Booking Mode" htmlFor="fh-mode">
              <Select id="fh-mode" {...form.register('bookingMode')}>
                <option value={BookingMode.INSTANT}>Instant Booking</option>
                <option value={BookingMode.REQUEST_TO_BOOK}>Request to Book</option>
              </Select>
            </FormField>
            <FormField label="Max Guests" htmlFor="fh-guests" error={form.formState.errors.maxGuests?.message}>
              <Input id="fh-guests" type="number" {...form.register('maxGuests', { valueAsNumber: true })} />
            </FormField>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <FormField label="Bedrooms" htmlFor="fh-bed">
              <Input id="fh-bed" type="number" {...form.register('bedrooms', { valueAsNumber: true })} />
            </FormField>
            <FormField label="Bathrooms" htmlFor="fh-bath">
              <Input id="fh-bath" type="number" {...form.register('bathrooms', { valueAsNumber: true })} />
            </FormField>
            <FormField label="Min Nights" htmlFor="fh-min">
              <Input id="fh-min" type="number" {...form.register('minNights', { valueAsNumber: true })} />
            </FormField>
          </div>
          {isEdit && (
            <FormField label="Settlement Commission %" htmlFor="fh-commission">
              <Input
                id="fh-commission"
                type="number"
                min={0}
                max={100}
                step={0.5}
                placeholder={`Effective: ${farmhouse?.commissionPercent ?? '—'}% · empty = global default`}
                value={commission}
                onChange={(e) => setCommission(e.target.value)}
              />
            </FormField>
          )}
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('isActive')} className="h-4 w-4" />
              Active
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" {...form.register('isPublished')} className="h-4 w-4" />
              Published
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Farmhouse'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function FarmhousesPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [modalState, setModalState] = useState<'closed' | 'create' | FarmhouseRecord>('closed');
  const [statusTarget, setStatusTarget] = useState<{ id: string; name: string; activate: boolean } | null>(null);

  const page = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search') ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin-farmhouses', page, search],
    queryFn: () => api.listAllFarmhouses({ page, limit: 15, search: search || undefined }),
  });

  const statusMut = useMutation({
    mutationFn: ({ id, activate }: { id: string; activate: boolean }) =>
      activate ? api.updateFarmhouse(id, { isActive: true }) : api.deactivateFarmhouse(id),
    onSuccess: async (_r, vars) => {
      showSuccess(vars.activate ? 'Farmhouse activated.' : 'Farmhouse deactivated.');
      setStatusTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-farmhouses'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Farmhouses</h1>
          <p className="text-sm text-ink-muted">
            All platform farmhouses — create, edit, publish and manage.
          </p>
        </div>
        <Button onClick={() => setModalState('create')}>
          <Plus className="h-4 w-4" />
          Add Farmhouse
        </Button>
      </div>

      <Card>
        <Input
          aria-label="Search farmhouses"
          placeholder="Search by name or city…"
          value={search}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value) next.set('search', e.target.value);
            else next.delete('search');
            next.set('page', '1');
            setSearchParams(next);
          }}
        />
      </Card>

      <Card className="overflow-hidden p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
          </div>
        ) : !data || data.data.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No farmhouses found" description="Click “Add Farmhouse” to create one." />
          </div>
        ) : (
          <>
            <div className="max-h-[65vh] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">Farmhouse</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">Mode</th>
                    <th className="px-4 py-3">Guests</th>
                    <th className="px-4 py-3">Comm.</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.data.map((fh) => (
                    <tr key={fh.id} className="hover:bg-cream/40">
                      <td className="px-4 py-3">
                        <p className="font-medium text-ink">{fh.name}</p>
                        <p className="text-xs text-ink-muted">{fh.slug}</p>
                      </td>
                      <td className="px-4 py-3 text-ink-muted">
                        {[fh.city, fh.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-ink-muted">
                        {fh.bookingMode === 'INSTANT' ? 'Instant' : 'Request to Book'}
                      </td>
                      <td className="px-4 py-3 text-ink-muted">{fh.maxGuests}</td>
                      <td className="px-4 py-3 text-ink-muted">
                        {fh.commissionPercent != null ? `${fh.commissionPercent}%` : '—'}
                        {fh.commissionPercentOverride != null && (
                          <span className="ml-1 text-[10px] text-sage">custom</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              fh.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {fh.isActive ? 'Active' : 'Inactive'}
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              fh.isPublished ? 'bg-blue-50 text-blue-800' : 'bg-stone-100 text-stone-500'
                            }`}
                          >
                            {fh.isPublished ? 'Published' : 'Draft'}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-2">
                          <Button variant="secondary" size="sm" onClick={() => setModalState(fh)}>
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </Button>
                          <Button
                            variant={fh.isActive ? 'danger' : 'secondary'}
                            size="sm"
                            onClick={() =>
                              setStatusTarget({ id: fh.id, name: fh.name, activate: !fh.isActive })
                            }
                          >
                            <Power className="h-3.5 w-3.5" />
                            {fh.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-ink-muted">
              <span>
                Page {data.meta.page} of {data.meta.totalPages} · {data.meta.total} farmhouses
              </span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.meta.page <= 1}
                  onClick={() => setSearchParams({ page: String(data.meta.page - 1), search })}
                >
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={data.meta.page >= data.meta.totalPages}
                  onClick={() => setSearchParams({ page: String(data.meta.page + 1), search })}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {modalState !== 'closed' && (
        <FarmhouseFormModal
          farmhouse={modalState === 'create' ? null : modalState}
          onClose={() => setModalState('closed')}
        />
      )}

      <ConfirmActionDialog
        open={Boolean(statusTarget)}
        title={statusTarget?.activate ? 'Activate Farmhouse' : 'Deactivate Farmhouse'}
        summary={
          statusTarget?.activate
            ? `Reactivate ${statusTarget?.name ?? ''}? It will become manageable again.`
            : `Deactivate ${statusTarget?.name ?? ''}? It will be hidden from public search.`
        }
        confirmLabel={statusTarget?.activate ? 'Activate' : 'Deactivate'}
        variant={statusTarget?.activate ? 'primary' : 'danger'}
        requireReason={false}
        isPending={statusMut.isPending}
        onConfirm={() => {
          if (statusTarget) statusMut.mutate({ id: statusTarget.id, activate: statusTarget.activate });
        }}
        onCancel={() => setStatusTarget(null)}
      />
    </div>
  );
}
