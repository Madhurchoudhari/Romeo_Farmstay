import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCouponSchema,
  DiscountType,
  type CreateCouponInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../auth/AuthContext.js';
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Select,
  Skeleton,
} from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type CouponRecord } from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

function describeDiscount(c: CouponRecord): string {
  if (c.discountType === 'PERCENTAGE') {
    const cap = c.maxDiscountPaise !== null ? ` (max ${formatInrFromPaise(c.maxDiscountPaise)})` : '';
    return `${c.discountValue}%${cap}`;
  }
  return formatInrFromPaise(c.discountValue);
}

export function AdminCouponsPage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const farmhouseId = activeFarmhouse?.id ?? '';
  const [usageFor, setUsageFor] = useState<CouponRecord | null>(null);

  const { data: coupons, isLoading } = useQuery({
    queryKey: ['admin-coupons', farmhouseId],
    queryFn: () => api.listCoupons(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const usageQuery = useQuery({
    queryKey: ['coupon-usage', usageFor?.id],
    queryFn: () => api.getCouponUsage(usageFor?.id ?? '').then((r) => r.data),
    enabled: Boolean(usageFor?.id),
  });

  const form = useForm<CreateCouponInput>({
    resolver: zodResolver(createCouponSchema),
    defaultValues: {
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      isActive: true,
    },
  });
  const discountType = form.watch('discountType');

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['admin-coupons', farmhouseId] });

  const createMut = useMutation({
    mutationFn: (input: CreateCouponInput) => {
      // Form works in rupees; API stores paise
      const payload: CreateCouponInput = {
        ...input,
        discountValue:
          input.discountType === DiscountType.FIXED
            ? Math.round(input.discountValue * 100)
            : input.discountValue,
        maxDiscountPaise:
          input.maxDiscountPaise != null
            ? Math.round(input.maxDiscountPaise * 100)
            : input.maxDiscountPaise,
        minBookingPaise:
          input.minBookingPaise != null
            ? Math.round(input.minBookingPaise * 100)
            : input.minBookingPaise,
      };
      return api.createCoupon(farmhouseId, payload);
    },
    onSuccess: async () => {
      showSuccess('Coupon created.');
      form.reset({ discountType: DiscountType.PERCENTAGE, discountValue: 10, isActive: true });
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const toggleMut = useMutation({
    mutationFn: (c: CouponRecord) =>
      api.updateCoupon(farmhouseId, c.id, { isActive: !c.isActive }),
    onSuccess: async () => {
      showSuccess('Coupon updated.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.deleteCoupon(farmhouseId, id),
    onSuccess: async () => {
      showSuccess('Coupon deleted.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
  });

  if (!activeFarmhouse) {
    return (
      <EmptyState
        title="No farmhouse selected"
        description="Assign a farmhouse to manage coupons."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Offers &amp; Coupons</h1>
        <p className="text-sm text-ink-muted">
          Coupons apply at checkout for {activeFarmhouse.name}. Codes are case-insensitive.
        </p>
      </div>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Coupons</h2>
        {isLoading ? (
          <Skeleton className="mt-3 h-28" />
        ) : !coupons || coupons.length === 0 ? (
          <p className="mt-2 text-sm text-ink-muted">No coupons yet.</p>
        ) : (
          <div className="mt-3 max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Code</th>
                  <th className="py-2">Discount</th>
                  <th className="py-2">Validity</th>
                  <th className="py-2">Usage</th>
                  <th className="py-2">Status</th>
                  <th className="py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 font-mono font-semibold text-ink">{c.code}</td>
                    <td className="py-2.5 text-ink-muted">{describeDiscount(c)}</td>
                    <td className="py-2.5 text-xs text-ink-muted">
                      {c.validFrom ?? '—'} → {c.validUntil ?? '∞'}
                    </td>
                    <td className="py-2.5 text-ink-muted">
                      {c.usedCount}
                      {c.usageLimit !== null ? ` / ${c.usageLimit}` : ''}
                      <button
                        type="button"
                        className="ml-2 text-xs font-semibold text-primary underline"
                        onClick={() => setUsageFor(c)}
                      >
                        stats
                      </button>
                    </td>
                    <td className="py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                          c.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                        }`}
                      >
                        {c.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={toggleMut.isPending}
                          onClick={() => toggleMut.mutate(c)}
                        >
                          {c.isActive ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={deleteMut.isPending}
                          onClick={() => deleteMut.mutate(c.id)}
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

      {usageFor && (
        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">
            Usage — {usageFor.code}
          </h2>
          {usageQuery.isLoading ? (
            <Skeleton className="mt-3 h-16" />
          ) : usageQuery.data ? (
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-ink-muted">Redeemed</p>
                <p className="font-bold">{usageQuery.data.usedCount}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Limit</p>
                <p className="font-bold">{usageQuery.data.usageLimit ?? '∞'}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Bookings</p>
                <p className="font-bold">{usageQuery.data.bookingsWithCoupon}</p>
              </div>
              <div>
                <p className="text-xs text-ink-muted">Booking value</p>
                <p className="font-bold">
                  {formatInrFromPaise(usageQuery.data.bookingValuePaise)}
                </p>
              </div>
            </div>
          ) : null}
          <Button variant="secondary" size="sm" className="mt-3" onClick={() => setUsageFor(null)}>
            Close
          </Button>
        </Card>
      )}

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Create Coupon</h2>
        <form
          onSubmit={(e) => void form.handleSubmit((v) => createMut.mutate(v))(e)}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <FormField label="Code" htmlFor="cp-code" error={form.formState.errors.code?.message}>
            <Input id="cp-code" placeholder="DIWALI20" {...form.register('code')} />
          </FormField>
          <FormField label="Discount Type" htmlFor="cp-type">
            <Select id="cp-type" {...form.register('discountType')}>
              <option value={DiscountType.PERCENTAGE}>Percentage (%)</option>
              <option value={DiscountType.FIXED}>Fixed amount (₹)</option>
            </Select>
          </FormField>
          <FormField
            label={discountType === DiscountType.PERCENTAGE ? 'Percent (1-100)' : 'Amount (₹)'}
            htmlFor="cp-value"
            error={form.formState.errors.discountValue?.message}
          >
            <Input
              id="cp-value"
              type="number"
              min={1}
              {...form.register('discountValue', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Max discount (₹, optional)" htmlFor="cp-max">
            <Input
              id="cp-max"
              type="number"
              min={0}
              {...form.register('maxDiscountPaise', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Min booking (₹, optional)" htmlFor="cp-min">
            <Input
              id="cp-min"
              type="number"
              min={0}
              {...form.register('minBookingPaise', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Usage limit (optional)" htmlFor="cp-limit">
            <Input
              id="cp-limit"
              type="number"
              min={1}
              {...form.register('usageLimit', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Valid from (optional)" htmlFor="cp-from">
            <Input
              id="cp-from"
              type="date"
              {...form.register('validFrom', {
                setValueAs: (v) => (v === '' ? undefined : v),
              })}
            />
          </FormField>
          <FormField label="Valid until (optional)" htmlFor="cp-until">
            <Input
              id="cp-until"
              type="date"
              {...form.register('validUntil', {
                setValueAs: (v) => (v === '' ? undefined : v),
              })}
            />
          </FormField>
          <div className="flex items-end">
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? 'Creating...' : 'Create Coupon'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
