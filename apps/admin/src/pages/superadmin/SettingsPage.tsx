import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SETTING_KEYS } from '@romeo/shared';
import { Button, Card, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type GlobalSetting } from '../../lib/apiClient.js';
import { Input } from '../../components/ui/Primitives.js';

function SettingRow({ setting }: { setting: GlobalSetting }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(JSON.stringify(setting.value, null, 2));

  const saveMut = useMutation({
    mutationFn: () => {
      let value: unknown;
      try {
        value = JSON.parse(draft);
      } catch {
        throw new ApiClientError(400, 'Value must be valid JSON');
      }
      return api.updateGlobalSetting(setting.key, value);
    },
    onSuccess: async () => {
      showSuccess('Setting updated.');
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-settings'] });
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <div className="border-b border-border py-3 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-ink">{setting.key}</p>
          {setting.description && (
            <p className="mt-0.5 text-xs text-ink-muted">{setting.description}</p>
          )}
        </div>
        {!editing && (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setDraft(JSON.stringify(setting.value, null, 2));
              setEditing(true);
            }}
          >
            Edit
          </Button>
        )}
      </div>

      {editing ? (
        <div className="mt-2 space-y-2">
          <textarea
            aria-label={`Value for ${setting.key}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={Math.min(8, Math.max(3, draft.split('\n').length))}
            className="w-full rounded-md border border-border bg-white px-3 py-2 font-mono text-xs"
          />
          <div className="flex gap-2">
            <Button size="sm" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
              {saveMut.isPending ? 'Saving…' : 'Save'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <pre className="mt-1 overflow-x-auto rounded bg-stone-50 p-2 text-xs text-ink-muted">
          {JSON.stringify(setting.value)}
        </pre>
      )}
    </div>
  );
}

const COMMISSION_KEY = SETTING_KEYS.SETTLEMENT_COMMISSION_PERCENT;

function CommissionCard({ settings }: { settings: GlobalSetting[] }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const existing = settings.find((s) => s.key === COMMISSION_KEY);
  const [percent, setPercent] = useState('10');

  useEffect(() => {
    const v = existing?.value;
    setPercent(typeof v === 'number' ? String(v) : '10');
  }, [existing?.value]);

  const saveMut = useMutation({
    mutationFn: () => {
      const n = Number(percent);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        throw new ApiClientError(400, 'Enter a percentage between 0 and 100');
      }
      return api.updateGlobalSetting(COMMISSION_KEY, n);
    },
    onSuccess: async () => {
      showSuccess('Commission rate updated.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-settings'] });
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <Card className="mb-4">
      <h2 className="font-serif text-lg font-semibold text-ink">Settlement Commission</h2>
      <p className="mt-1 text-xs text-ink-muted">
        Platform commission deducted from guest payments before settling the net amount to farmhouse
        admins. Can be overridden per settlement.
      </p>
      <div className="mt-3 flex items-end gap-3">
        <div className="w-40">
          <label htmlFor="commission-percent" className="mb-1 block text-xs font-medium text-ink-muted">
            Commission %
          </label>
          <Input
            id="commission-percent"
            type="number"
            min={0}
            max={100}
            step={0.5}
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
          />
        </div>
        <Button size="sm" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
          {saveMut.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Card>
  );
}

const SUPPORT_PHONE_KEY = 'support.phone';

function SupportContactCard({ settings }: { settings: GlobalSetting[] }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const existing = settings.find((s) => s.key === SUPPORT_PHONE_KEY);
  const [phone, setPhone] = useState('');

  useEffect(() => {
    const v = existing?.value;
    setPhone(typeof v === 'string' ? v : '');
  }, [existing?.value]);

  const saveMut = useMutation({
    mutationFn: () => api.updateGlobalSetting(SUPPORT_PHONE_KEY, phone.trim()),
    onSuccess: async () => {
      showSuccess('Support phone updated.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-settings'] });
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <Card className="mb-4">
      <h2 className="font-serif text-lg font-semibold text-ink">Support Contact</h2>
      <p className="mt-1 text-xs text-ink-muted">
        Shown on the website as a &quot;Call Support Team&quot; button when a stay is unavailable.
        Leave empty to hide the button.
      </p>
      <div className="mt-3 flex items-end gap-3">
        <div className="flex-1">
          <label htmlFor="support-phone" className="mb-1 block text-xs font-medium text-ink-muted">
            Support phone (with country code, e.g. +919876543210)
          </label>
          <Input
            id="support-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+919876543210"
          />
        </div>
        <Button size="sm" disabled={saveMut.isPending} onClick={() => saveMut.mutate()}>
          {saveMut.isPending ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </Card>
  );
}

export function SuperAdminSettingsPage() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['superadmin-settings'],
    queryFn: () => api.listGlobalSettings().then((r) => r.data),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Platform Settings</h1>
        <p className="text-sm text-ink-muted">
          Global configuration. Changes are audit-logged and take effect immediately.
        </p>
      </div>

      {data && !isLoading && (
        <>
          <SupportContactCard settings={data} />
          <CommissionCard settings={data} />
        </>
      )}

      <Card>
        {isLoading ? (
          <Skeleton className="h-40" />
        ) : isError || !data ? (
          <p className="text-sm text-rose-700">Unable to load settings.</p>
        ) : data.length === 0 ? (
          <p className="text-sm text-ink-muted">No settings configured.</p>
        ) : (
          data.map((s) => <SettingRow key={s.id} setting={s} />)
        )}
      </Card>
    </div>
  );
}
