import { useAuth } from '../../auth/AuthContext.js';
import { SettlementView } from '../../components/settlements/SettlementView.js';

export function AdminSettlementsPage() {
  const { assignedFarmhouses } = useAuth();

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Settlements</h1>
        <p className="text-sm text-ink-muted">
          Guest payments collected by Roamio — platform commission deducted, your net payout.
        </p>
      </div>
      <SettlementView mode="admin" farmhouses={assignedFarmhouses} />
    </div>
  );
}
