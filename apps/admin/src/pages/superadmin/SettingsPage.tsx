import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type GlobalSetting } from '../../lib/apiClient.js';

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
