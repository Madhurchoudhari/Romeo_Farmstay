import { useQuery } from '@tanstack/react-query';
import { PermissionKey } from '@romeo/shared';
import { PaymentLinksPanel } from '../../components/payment-links/PaymentLinksPanel.js';
import { useAuth } from '../../auth/AuthContext.js';
import { api } from '../../lib/apiClient.js';

export function SuperAdminPaymentLinksPage() {
  const { hasPermission } = useAuth();

  const { data: farmhousesData } = useQuery({
    queryKey: ['superadmin-farmhouses-all'],
    queryFn: () => api.listAllFarmhouses({ limit: 100 }),
  });

  const farmhouses = (farmhousesData?.data ?? []).map((f) => ({ id: f.id, name: f.name }));

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Payment Links</h1>
        <p className="text-sm text-ink-muted">
          Create and manage shareable payment links for any farmhouse.
        </p>
      </div>
      <PaymentLinksPanel
        scope="superadmin"
        farmhouses={farmhouses}
        canManage={hasPermission(PermissionKey.PAYMENT_LINK_MANAGE)}
      />
    </div>
  );
}
