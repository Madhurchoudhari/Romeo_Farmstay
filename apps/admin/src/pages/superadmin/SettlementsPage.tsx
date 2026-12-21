import { useQuery } from '@tanstack/react-query';
import { SettlementView } from '../../components/settlements/SettlementView.js';
import { api } from '../../lib/apiClient.js';

export function SuperAdminSettlementsPage() {
  const { data: farmhouses } = useQuery({
    queryKey: ['all-farmhouses-settlements'],
    queryFn: () => api.listAllFarmhouses({ limit: 100 }).then((r) => r.data),
  });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Settlements</h1>
        <p className="text-sm text-ink-muted">
          Guest payments collected via Roamio — platform commission deducted, net settled to farmhouse admins.
        </p>
      </div>
      <SettlementView mode="superadmin" farmhouses={farmhouses ?? []} />
    </div>
  );
}
