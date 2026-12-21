import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CreateDayUseSlotInput, UpdateDayUseSlotInput } from '@romeo/shared';
import { useAuth } from '../../auth/AuthContext.js';
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Skeleton,
} from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type DayUseSlotRecord } from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

interface SlotFormState {
  id: string | null;
  name: string;
  startTime: string;
  endTime: string;
  priceRupees: string;
  sortOrder: string;
  isActive: boolean;
}

const EMPTY_FORM: SlotFormState = {
  id: null,
  name: '',
  startTime: '11:00',
  endTime: '17:00',
  priceRupees: '',
  sortOrder: '0',
  isActive: true,
};

export function DayUseSlotsPage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const farmhouseId = activeFarmhouse?.id ?? '';
  const [form, setForm] = useState<SlotFormState>(EMPTY_FORM);

  const { data: slots, isLoading } = useQuery({
    queryKey: ['admin-day-use-slots', farmhouseId],
    queryFn: () => api.listDayUseSlots(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-day-use-slots', farmhouseId] });

  const saveMut = useMutation({
    mutationFn: (f: SlotFormState) => {
      const pricePaise = Math.round(Number(f.priceRupees) * 100);
      if (!Number.isFinite(pricePaise) || pricePaise < 0) {
        throw new ApiClientError(400, 'Enter a valid price in rupees');
      }
      if (f.startTime === f.endTime) {
        throw new ApiClientError(400, 'Start and end time cannot be the same');
      }
      const payload: CreateDayUseSlotInput = {
        name: f.name.trim(),
        startTime: f.startTime,
        endTime: f.endTime,
        pricePaise,
        isActive: f.isActive,
        sortOrder: Number(f.sortOrder) || 0,
      };
      if (f.id) {
        const update: UpdateDayUseSlotInput = payload;
        return api.updateDayUseSlot(farmhouseId, f.id, update);
      }
      return api.createDayUseSlot(farmhouseId, payload);
    },
    onSuccess: async (_res, f) => {
      showSuccess(f.id ? 'Slot updated.' : 'Slot created.');
      setForm(EMPTY_FORM);
      await invalidate();
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Save failed'),
  });

  const toggleMut = useMutation({
    mutationFn: (s: DayUseSlotRecord) =>
      api.updateDayUseSlot(farmhouseId, s.id, { isActive: !s.isActive }),
    onSuccess: async () => {
      showSuccess('Slot updated.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.deleteDayUseSlot(farmhouseId, id),
    onSuccess: async () => {
      showSuccess('Slot deleted.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
  });

  const startEdit = (s: DayUseSlotRecord) => {
    setForm({
      id: s.id,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
      priceRupees: String(s.pricePaise / 100),
      sortOrder: String(s.sortOrder),
      isActive: s.isActive,
    });
  };

  if (!activeFarmhouse) {
    return (
      <EmptyState
        title="No farmhouse selected"
        description="Assign a farmhouse to manage day-use slots."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Day-Use Slots</h1>
        <p className="text-sm text-ink-muted">
          Half-day / full-day bookable slots for {activeFarmhouse.name}. Customers can book these
          without a night stay, or add them to a night booking.
        </p>
      </div>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Slots</h2>
        {isLoading ? (
          <Skeleton className="mt-3 h-28" />
        ) : !slots || slots.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">
            No day-use slots yet. Add one below — e.g. "Half Day" 11:00–17:00.
          </p>
        ) : (
          <div className="mt-3 max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Slot</th>
                  <th className="py-2">Time</th>
                  <th className="py-2">Price</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {slots.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 font-medium text-ink">{s.name}</td>
                    <td className="py-2.5 text-ink-muted">
                      {s.startTime} – {s.endTime}
                    </td>
                    <td className="py-2.5 text-ink-muted">{formatInrFromPaise(s.pricePaise)}</td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          s.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {s.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button variant="secondary" size="sm" onClick={() => startEdit(s)}>
                          Edit
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={toggleMut.isPending}
                          onClick={() => toggleMut.mutate(s)}
                        >
                          {s.isActive ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={deleteMut.isPending}
                          onClick={() => {
                            if (window.confirm(`Delete slot "${s.name}"?`)) {
                              deleteMut.mutate(s.id);
                            }
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">
          {form.id ? 'Edit Slot' : 'Add Slot'}
        </h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (form.name.trim().length < 2) {
              showError('Slot name is required.');
              return;
            }
            saveMut.mutate(form);
          }}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <FormField label="Slot name" htmlFor="slot-name">
            <Input
              id="slot-name"
              placeholder="e.g. Half Day, Full Day, Evening Slot"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            />
          </FormField>
          <FormField label="Start time" htmlFor="slot-start">
            <Input
              id="slot-start"
              type="time"
              value={form.startTime}
              onChange={(e) => setForm((f) => ({ ...f, startTime: e.target.value }))}
            />
          </FormField>
          <FormField label="End time" htmlFor="slot-end">
            <Input
              id="slot-end"
              type="time"
              value={form.endTime}
              onChange={(e) => setForm((f) => ({ ...f, endTime: e.target.value }))}
            />
          </FormField>
          <FormField label="Price (₹)" htmlFor="slot-price">
            <Input
              id="slot-price"
              type="number"
              min={0}
              placeholder="e.g. 3500"
              value={form.priceRupees}
              onChange={(e) => setForm((f) => ({ ...f, priceRupees: e.target.value }))}
            />
          </FormField>
          <FormField label="Sort order" htmlFor="slot-sort">
            <Input
              id="slot-sort"
              type="number"
              min={0}
              value={form.sortOrder}
              onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
            />
          </FormField>
          <div className="flex items-end gap-3">
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                className="h-4 w-4"
              />
              Active
            </label>
          </div>
          <div className="flex items-end gap-2 sm:col-span-3">
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? 'Saving...' : form.id ? 'Update Slot' : 'Add Slot'}
            </Button>
            {form.id && (
              <Button variant="secondary" type="button" onClick={() => setForm(EMPTY_FORM)}>
                Cancel
              </Button>
            )}
          </div>
        </form>
        <p className="mt-3 text-xs text-ink-muted">
          Overnight slots are supported — e.g. start 19:00, end 09:00 means the slot runs into the
          next morning and blocks that morning automatically.
        </p>
      </Card>
    </div>
  );
}
