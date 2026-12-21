import { useState } from 'react';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCouponSchema,
  DiscountType,
  type CreateCouponInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button, Card, FormField, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type CouponRecord } from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

const GLOBAL = '__global__';
const farmhouseIdSchema = z.string().min(1);

function describeDiscount(c: CouponRecord): string {
  if (c.discountType === 'PERCENTAGE') {
    const cap = c.maxDiscountPaise !== null ? ` (max ${formatInrFromPaise(c.maxDiscountPaise)})` : '';
    return `${c.discountValue}%${cap}`;
  }
  return formatInrFromPaise(c.discountValue);
}

export function SuperAdminCouponsPage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [scope, setScope] = useState(GLOBAL);
  const [farmhouseId, setFarmhouseId] = useState('');

  const { data: coupons, isLoading } = useQuery({
    queryKey: ['superadmin-coupons', scope, farmhouseId],
    queryFn: () =>
      api
        .listAllCoupons({
          limit: 100,
          ...(scope === 'farmhouse' && farmhouseId ? { farmhouseId } : {}),
        })
        .then((r) => r.data),
  });

  const { data: farmhouses } = useQuery({
    queryKey: ['superadmin-farmhouses-options'],
    queryFn: () => api.listAllFarmhouses({ limit: 100 }).then((r) => r.data),
  });

  const form = useForm<CreateCouponInput & { scopeFarmhouseId: string }>({
    resolver: zodResolver(
      createCouponSchema.extend({ scopeFarmhouseId: farmhouseIdSchema })
    ),
    defaultValues: {
      discountType: DiscountType.PERCENTAGE,
      discountValue: 10,
      isActive: true,
      scopeFarmhouseId: GLOBAL,
    },
  });
  const discountType = form.watch('discountType');

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ['superadmin-coupons'] });

  const createMut = useMutation({
    mutationFn: (input: CreateCouponInput & { scopeFarmhouseId: string }) => {
      const { scopeFarmhouseId, ...rest } = input;
      return api.createGlobalCoupon({
        ...rest,
        // Form works in rupees; API stores paise
        discountValue:
          rest.discountType === DiscountType.FIXED
            ? Math.round(rest.discountValue * 100)
            : rest.discountValue,
        maxDiscountPaise:
          rest.maxDiscountPaise != null
            ? Math.round(rest.maxDiscountPaise * 100)
            : rest.maxDiscountPaise,
        minBookingPaise:
          rest.minBookingPaise != null
            ? Math.round(rest.minBookingPaise * 100)
            : rest.minBookingPaise,
        farmhouseId: scopeFarmhouseId === GLOBAL ? null : scopeFarmhouseId,
      });
    },
    onSuccess: async () => {
      showSuccess('Coupon created.');
      form.reset({
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        isActive: true,
        scopeFarmhouseId: GLOBAL,
      });
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const toggleMut = useMutation({
    mutationFn: (c: CouponRecord) => api.updateGlobalCoupon(c.id, { isActive: !c.isActive }),
    onSuccess: async () => {
      showSuccess('Coupon updated.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => api.deleteGlobalCoupon(id),
    onSuccess: async () => {
      showSuccess('Coupon deleted.');
      await invalidate();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Coupons &amp; Offers</h1>
        <p className="text-sm text-ink-muted">
          Global coupons apply to every farmhouse; farmhouse coupons apply only to that property.
        </p>
      </div>

      <Card>
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="Filter by scope" htmlFor="cp-scope">
            <Select
              id="cp-scope"
              value={scope}
              onChange={(e) => {
                setScope(e.target.value);
                if (e.target.value === GLOBAL) setFarmhouseId('');
              }}
            >
              <option value={GLOBAL}>All coupons</option>
              <option value="global">Global only</option>
              <option value="farmhouse">Farmhouse only</option>
            </Select>
          </FormField>
          {scope === 'farmhouse' && (
            <FormField label="Farmhouse" htmlFor="cp-fh">
              <Select
                id="cp-fh"
                value={farmhouseId}
                onChange={(e) => setFarmhouseId(e.target.value)}
              >
                <option value="">Select farmhouse…</option>
                {farmhouses?.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
        </div>

        {isLoading ? (
          <Skeleton className="mt-4 h-28" />
        ) : !coupons || coupons.length === 0 ? (
          <p className="mt-4 text-sm text-ink-muted">No coupons found.</p>
        ) : (
          <div className="mt-4 max-h-[65vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="py-2">Code</th>
                  <th className="py-2">Scope</th>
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
                    <td className="py-2.5 text-ink-muted">
                      {c.farmhouseId ? (c.farmhouse?.name ?? 'Farmhouse') : 'Global'}
                    </td>
                    <td className="py-2.5 text-ink-muted">{describeDiscount(c)}</td>
                    <td className="py-2.5 text-xs text-ink-muted">
                      {c.validFrom ?? '—'} → {c.validUntil ?? '∞'}
                    </td>
                    <td className="py-2.5 text-ink-muted">
                      {c.usedCount}
                      {c.usageLimit !== null ? ` / ${c.usageLimit}` : ''}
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

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Create Coupon</h2>
        <form
          onSubmit={(e) => void form.handleSubmit((v) => createMut.mutate(v))(e)}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <FormField label="Code" htmlFor="gcp-code" error={form.formState.errors.code?.message}>
            <Input id="gcp-code" placeholder="WELCOME10" {...form.register('code')} />
          </FormField>
          <FormField label="Scope" htmlFor="gcp-scope-fh">
            <Select id="gcp-scope-fh" {...form.register('scopeFarmhouseId')}>
              <option value={GLOBAL}>Global (all farmhouses)</option>
              {farmhouses?.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Discount Type" htmlFor="gcp-type">
            <Select id="gcp-type" {...form.register('discountType')}>
              <option value={DiscountType.PERCENTAGE}>Percentage (%)</option>
              <option value={DiscountType.FIXED}>Fixed amount (₹)</option>
            </Select>
          </FormField>
          <FormField
            label={discountType === DiscountType.PERCENTAGE ? 'Percent (1-100)' : 'Amount (₹)'}
            htmlFor="gcp-value"
            error={form.formState.errors.discountValue?.message}
          >
            <Input
              id="gcp-value"
              type="number"
              min={1}
              {...form.register('discountValue', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Max discount (₹, optional)" htmlFor="gcp-max">
            <Input
              id="gcp-max"
              type="number"
              min={0}
              {...form.register('maxDiscountPaise', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Min booking (₹, optional)" htmlFor="gcp-min">
            <Input
              id="gcp-min"
              type="number"
              min={0}
              {...form.register('minBookingPaise', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Usage limit (optional)" htmlFor="gcp-limit">
            <Input
              id="gcp-limit"
              type="number"
              min={1}
              {...form.register('usageLimit', {
                setValueAs: (v) => (v === '' || v == null ? undefined : Number(v)),
              })}
            />
          </FormField>
          <FormField label="Valid from (optional)" htmlFor="gcp-from">
            <Input
              id="gcp-from"
              type="date"
              {...form.register('validFrom', {
                setValueAs: (v) => (v === '' ? undefined : v),
              })}
            />
          </FormField>
          <FormField label="Valid until (optional)" htmlFor="gcp-until">
            <Input
              id="gcp-until"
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

