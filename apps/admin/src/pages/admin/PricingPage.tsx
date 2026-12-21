import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPriceRuleSchema, PriceRuleType, type CreatePriceRuleInput } from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../auth/AuthContext.js';
import { Button, Card, EmptyState, FormField, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';
import { formatInrFromPaise } from '../../lib/format.js';

export function PricingPage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const farmhouseId = activeFarmhouse?.id ?? '';

  const [previewIn, setPreviewIn] = useState('2026-12-20');
  const [previewOut, setPreviewOut] = useState('2026-12-22');
  const [previewGuests, setPreviewGuests] = useState(4);

  const { data: rules, isLoading } = useQuery({
    queryKey: ['admin-price-rules', farmhouseId],
    queryFn: () => api.listPriceRules(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const quoteQuery = useQuery({
    queryKey: ['quote-preview', farmhouseId, previewIn, previewOut, previewGuests],
    queryFn: () =>
      api.getQuotePreview(farmhouseId, previewIn, previewOut, previewGuests).then((r) => r.data),
    enabled: Boolean(farmhouseId && previewIn && previewOut && previewOut > previewIn),
  });

  const form = useForm<CreatePriceRuleInput>({
    resolver: zodResolver(createPriceRuleSchema),
    defaultValues: {
      ruleType: PriceRuleType.BASE,
      amountPaise: 12000,
      daysOfWeek: [],
      priority: 10,
      isActive: true,
    },
  });

  const createMut = useMutation({
    mutationFn: (input: CreatePriceRuleInput) => api.createPriceRule(farmhouseId, input),
    onSuccess: async () => {
      showSuccess('Price rule created.');
      form.reset({
        name: '',
        ruleType: PriceRuleType.BASE,
        amountPaise: 12000,
        daysOfWeek: [],
        priority: 10,
        isActive: true,
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-price-rules', farmhouseId] }),
        queryClient.invalidateQueries({ queryKey: ['quote-preview', farmhouseId] }),
      ]);
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const deleteMut = useMutation({
    mutationFn: (ruleId: string) => api.deletePriceRule(farmhouseId, ruleId),
    onSuccess: async () => {
      showSuccess('Price rule deleted.');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-price-rules', farmhouseId] }),
        queryClient.invalidateQueries({ queryKey: ['quote-preview', farmhouseId] }),
      ]);
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
  });

  if (!activeFarmhouse) {
    return (
      <EmptyState
        title="No farmhouse selected"
        description="Assign a farmhouse to manage pricing rules."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Pricing &amp; Quote Preview</h1>
        <p className="text-sm text-ink-muted">
          Precedence order: <strong>Holiday &gt; Seasonal &gt; Weekend &gt; Base</strong>.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <h2 className="font-serif text-lg font-semibold text-ink">Active Price Rules</h2>
            {isLoading ? (
              <Skeleton className="mt-3 h-28" />
            ) : !rules || rules.length === 0 ? (
              <p className="mt-2 text-sm text-ink-muted">No price rules configured yet.</p>
            ) : (
              <div className="mt-3 max-h-[65vh] overflow-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                    <tr>
                      <th className="py-2">Name</th>
                      <th className="py-2">Type</th>
                      <th className="py-2">Nightly Rate</th>
                      <th className="py-2">Priority</th>
                      <th className="py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {rules.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2.5 font-medium text-ink">{r.name}</td>
                        <td className="py-2.5 text-ink-muted">{r.ruleType}</td>
                        <td className="py-2.5 font-semibold text-ink">
                          {formatInrFromPaise(r.amountPaise)}
                        </td>
                        <td className="py-2.5 text-ink-muted">{r.priority}</td>
                        <td className="py-2.5 text-right">
                          <Button
                            variant="danger"
                            size="sm"
                            disabled={deleteMut.isPending}
                            onClick={() => deleteMut.mutate(r.id)}
                          >
                            Delete
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card>
            <h2 className="font-serif text-lg font-semibold text-ink">Add Price Rule</h2>
            <form
              onSubmit={(e) => void form.handleSubmit((v) => createMut.mutate(v))(e)}
              className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
            >
              <FormField label="Rule Name" htmlFor="rule-name" error={form.formState.errors.name?.message}>
                <Input id="rule-name" placeholder="Diwali Holiday Rate" {...form.register('name')} />
              </FormField>
              <FormField label="Rule Type" htmlFor="rule-type">
                <Select id="rule-type" {...form.register('ruleType')}>
                  {Object.values(PriceRuleType).map((rt) => (
                    <option key={rt} value={rt}>
                      {rt}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField
                label="Amount per night (₹)"
                htmlFor="rule-amount"
                error={form.formState.errors.amountPaise?.message}
              >
                <Input
                  id="rule-amount"
                  type="number"
                  step="0.01"
                  {...form.register('amountPaise', {
                    setValueAs: (v) =>
                      v === '' || v === null || v === undefined
                        ? undefined
                        : Math.round(Number(v) * 100),
                  })}
                />
              </FormField>
              <FormField label="Priority" htmlFor="rule-priority">
                <Input
                  id="rule-priority"
                  type="number"
                  {...form.register('priority', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Start Date (optional)" htmlFor="rule-start">
                <Input id="rule-start" type="date" {...form.register('startDate')} />
              </FormField>
              <FormField label="End Date (optional)" htmlFor="rule-end">
                <Input id="rule-end" type="date" {...form.register('endDate')} />
              </FormField>
              <div className="sm:col-span-2">
                <Button type="submit" disabled={createMut.isPending}>
                  {createMut.isPending ? 'Saving...' : 'Create Price Rule'}
                </Button>
              </div>
            </form>
          </Card>
        </div>

        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Live Quote Preview</h2>
          <div className="mt-3 space-y-3">
            <FormField label="Check-in" htmlFor="qp-in">
              <Input
                id="qp-in"
                type="date"
                value={previewIn}
                onChange={(e) => setPreviewIn(e.target.value)}
              />
            </FormField>
            <FormField label="Check-out" htmlFor="qp-out">
              <Input
                id="qp-out"
                type="date"
                value={previewOut}
                onChange={(e) => setPreviewOut(e.target.value)}
              />
            </FormField>
            <FormField label="Guests" htmlFor="qp-guests">
              <Input
                id="qp-guests"
                type="number"
                min={1}
                value={previewGuests}
                onChange={(e) => setPreviewGuests(Number(e.target.value) || 1)}
              />
            </FormField>
          </div>

          {quoteQuery.data && (
            <div className="mt-4 space-y-2 border-t border-border pt-4 text-sm">
              <p className="text-xs font-semibold uppercase text-ink-muted">
                Status: {quoteQuery.data.availability_status}
              </p>
              <div className="flex justify-between">
                <span>Accommodation ({quoteQuery.data.quote.nights} nights)</span>
                <span>{formatInrFromPaise(quoteQuery.data.quote.accommodationPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span>Extra Guests</span>
                <span>{formatInrFromPaise(quoteQuery.data.quote.extraGuestPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span>Taxes &amp; Fees</span>
                <span>
                  {formatInrFromPaise(
                    quoteQuery.data.quote.taxPaise + quoteQuery.data.quote.serviceFeePaise
                  )}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold text-primary">
                <span>Total</span>
                <span>{formatInrFromPaise(quoteQuery.data.quote.totalPaise)}</span>
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
