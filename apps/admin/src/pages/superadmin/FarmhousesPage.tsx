import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { BookingMode, createFarmhouseSchema, type CreateFarmhouseInput } from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ConfirmActionDialog } from '../../components/bookings/ConfirmActionDialog.js';
import { Button, Card, EmptyState, FormField, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';

export function FarmhousesPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [deactivateTarget, setDeactivateTarget] = useState<{ id: string; name: string } | null>(
    null
  );

  const page = Number(searchParams.get('page') ?? '1');
  const search = searchParams.get('search') ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ['superadmin-farmhouses', page, search],
    queryFn: () => api.listAllFarmhouses({ page, limit: 15, search: search || undefined }),
  });

  const form = useForm<CreateFarmhouseInput>({
    resolver: zodResolver(createFarmhouseSchema),
    defaultValues: {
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

  const createMut = useMutation({
    mutationFn: (input: CreateFarmhouseInput) => api.createFarmhouse(input),
    onSuccess: async () => {
      showSuccess('Farmhouse created.');
      form.reset();
      await queryClient.invalidateQueries({ queryKey: ['superadmin-farmhouses'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const deactivateMut = useMutation({
    mutationFn: (id: string) => api.deactivateFarmhouse(id),
    onSuccess: async () => {
      showSuccess('Farmhouse deactivated.');
      setDeactivateTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-farmhouses'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Deactivate failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Platform Farmhouses</h1>
        <p className="text-sm text-ink-muted">Onboard, publish, and manage tenant farmhouses.</p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-full max-w-xs">
            <label htmlFor="sa-fh-search" className="mb-1 block text-xs font-medium text-ink-muted">
              Search by name or city
            </label>
            <Input
              id="sa-fh-search"
              value={search}
              placeholder="Lonavala..."
              onChange={(e) => {
                const next = new URLSearchParams(searchParams);
                if (e.target.value) next.set('search', e.target.value);
                else next.delete('search');
                next.set('page', '1');
                setSearchParams(next);
              }}
            />
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="overflow-hidden p-0 lg:col-span-2">
          {isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : !data || data.data.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No farmhouses found" description="Create a farmhouse using the form." />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-cream/60 text-xs uppercase text-ink-muted">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">City</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {data.data.map((fh) => (
                      <tr key={fh.id}>
                        <td className="px-4 py-3 font-medium text-ink">
                          {fh.name}
                          <div className="text-xs text-ink-muted">{fh.slug}</div>
                        </td>
                        <td className="px-4 py-3 text-ink-muted">{fh.city ?? '—'}</td>
                        <td className="px-4 py-3 text-ink-muted">{fh.bookingMode}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              fh.isActive
                                ? 'bg-emerald-50 text-emerald-800'
                                : 'bg-stone-100 text-stone-600'
                            }`}
                          >
                            {fh.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {fh.isActive && (
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => setDeactivateTarget({ id: fh.id, name: fh.name })}
                            >
                              Deactivate
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between border-t border-border px-4 py-3 text-xs text-ink-muted">
                <span>
                  Page {data.meta.page} of {data.meta.totalPages}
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

        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Onboard Farmhouse</h2>
          <form
            onSubmit={(e) => void form.handleSubmit((v) => createMut.mutate(v))(e)}
            className="mt-4 space-y-3"
          >
            <FormField label="Name" htmlFor="sa-fh-name" error={form.formState.errors.name?.message}>
              <Input id="sa-fh-name" {...form.register('name')} />
            </FormField>
            <FormField label="Slug" htmlFor="sa-fh-slug" error={form.formState.errors.slug?.message}>
              <Input id="sa-fh-slug" placeholder="romeo-oak-villa" {...form.register('slug')} />
            </FormField>
            <FormField label="City" htmlFor="sa-fh-city">
              <Input id="sa-fh-city" {...form.register('city')} />
            </FormField>
            <FormField label="Booking Mode" htmlFor="sa-fh-mode">
              <Select id="sa-fh-mode" {...form.register('bookingMode')}>
                <option value={BookingMode.INSTANT}>Instant Booking</option>
                <option value={BookingMode.REQUEST_TO_BOOK}>Request to Book</option>
              </Select>
            </FormField>
            <FormField
              label="Max Guests"
              htmlFor="sa-fh-guests"
              error={form.formState.errors.maxGuests?.message}
            >
              <Input
                id="sa-fh-guests"
                type="number"
                {...form.register('maxGuests', { valueAsNumber: true })}
              />
            </FormField>
            <Button type="submit" disabled={createMut.isPending} className="w-full">
              {createMut.isPending ? 'Creating...' : 'Create Farmhouse'}
            </Button>
          </form>
        </Card>
      </div>

      <ConfirmActionDialog
        open={Boolean(deactivateTarget)}
        title="Deactivate Farmhouse"
        summary={`Deactivate ${deactivateTarget?.name ?? ''}? It will be hidden from public search.`}
        confirmLabel="Deactivate"
        requireReason={false}
        isPending={deactivateMut.isPending}
        onConfirm={() => {
          if (deactivateTarget) deactivateMut.mutate(deactivateTarget.id);
        }}
        onCancel={() => setDeactivateTarget(null)}
      />
    </div>
  );
}
