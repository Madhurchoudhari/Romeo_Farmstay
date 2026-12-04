import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAdminUserSchema,
  initiateRefundSchema,
  type CreateAdminUserInput,
  type InitiateRefundInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ConfirmActionDialog } from '../../components/bookings/ConfirmActionDialog.js';
import { Button, Card, FormField, Input, Select } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';

export function AdminsManagePage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [createdAdminId, setCreatedAdminId] = useState('');
  const [assignAdminId, setAssignAdminId] = useState('');
  const [assignFhId, setAssignFhId] = useState('');
  const [statusAdminId, setStatusAdminId] = useState('');
  const [statusTarget, setStatusTarget] = useState<boolean>(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);

  const [refundBookingId, setRefundBookingId] = useState('');

  const farmhousesQuery = useQuery({
    queryKey: ['superadmin-farmhouses-select'],
    queryFn: () => api.listAllFarmhouses({ page: 1, limit: 100 }),
  });

  const adminsQuery = useQuery({
    queryKey: ['superadmin-admins-list'],
    queryFn: () => api.listSuperAdminAdmins({ page: 1, limit: 100 }).then((r) => r.data),
  });

  const createForm = useForm<CreateAdminUserInput>({
    resolver: zodResolver(createAdminUserSchema),
  });

  const createAdminMut = useMutation({
    mutationFn: (input: CreateAdminUserInput) => api.createAdminUser(input),
    onSuccess: (res) => {
      showSuccess(`Admin ${res.data.email} created.`);
      setCreatedAdminId(res.data.id);
      setAssignAdminId(res.data.id);
      createForm.reset();
      void queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      api.assignAdminFarmhouses(assignAdminId, {
        farmhouseIds: [assignFhId],
        replaceExisting: false,
      }),
    onSuccess: () => showSuccess('Farmhouse assigned to admin.'),
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Assign failed'),
  });

  const statusMut = useMutation({
    mutationFn: (reason: string) =>
      api.updateAdminStatus(statusAdminId, { isActive: statusTarget, reason }),
    onSuccess: () => {
      showSuccess(`Admin status updated to ${statusTarget ? 'Active' : 'Disabled'}.`);
      setStatusDialogOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const refundForm = useForm<InitiateRefundInput>({
    resolver: zodResolver(initiateRefundSchema),
  });

  const refundMut = useMutation({
    mutationFn: (input: InitiateRefundInput) =>
      api.initiateSuperAdminRefund(refundBookingId, input),
    onSuccess: () => {
      showSuccess('Gateway refund initiated and logged.');
      refundForm.reset();
      setRefundBookingId('');
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Refund failed'),
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Admin Users &amp; Refunds</h1>
        <p className="text-sm text-ink-muted">
          Create farmhouse admins, assign properties, control access, and initiate audited refunds.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Create Farmhouse Admin</h2>
          <form
            onSubmit={(e) => void createForm.handleSubmit((v) => createAdminMut.mutate(v))(e)}
            className="mt-4 space-y-3"
          >
            <FormField
              label="Full Name"
              htmlFor="adm-name"
              error={createForm.formState.errors.fullName?.message}
            >
              <Input id="adm-name" {...createForm.register('fullName')} />
            </FormField>
            <FormField
              label="Email"
              htmlFor="adm-email"
              error={createForm.formState.errors.email?.message}
            >
              <Input id="adm-email" type="email" {...createForm.register('email')} />
            </FormField>
            <FormField
              label="Temporary Password"
              htmlFor="adm-pw"
              error={createForm.formState.errors.password?.message}
            >
              <Input id="adm-pw" type="password" {...createForm.register('password')} />
            </FormField>
            <Button type="submit" disabled={createAdminMut.isPending}>
              {createAdminMut.isPending ? 'Creating...' : 'Create Admin'}
            </Button>
            {createdAdminId && (
              <p className="text-xs text-emerald-800">Created Admin ID: {createdAdminId}</p>
            )}
          </form>
        </Card>

        <Card className="space-y-5">
          <div>
            <h2 className="font-serif text-lg font-semibold text-ink">Assign Admin to Farmhouse</h2>
            <div className="mt-3 space-y-3">
              <FormField label="Admin" htmlFor="assign-adm-id">
                <Select
                  id="assign-adm-id"
                  value={assignAdminId}
                  onChange={(e) => setAssignAdminId(e.target.value)}
                >
                  <option value="">Select an admin...</option>
                  {adminsQuery.data?.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.fullName} ({a.email ?? a.phone ?? 'no contact'})
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Farmhouse" htmlFor="assign-fh-id">
                <Select
                  id="assign-fh-id"
                  value={assignFhId}
                  onChange={(e) => setAssignFhId(e.target.value)}
                >
                  <option value="">Select a farmhouse...</option>
                  {farmhousesQuery.data?.data.map((fh) => (
                    <option key={fh.id} value={fh.id}>
                      {fh.name}
                    </option>
                  ))}
                </Select>
              </FormField>
              <Button
                disabled={!assignAdminId || !assignFhId || assignMut.isPending}
                onClick={() => assignMut.mutate()}
              >
                Assign Farmhouse
              </Button>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="font-serif text-lg font-semibold text-ink">Enable / Disable Admin</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <Select
                aria-label="Admin to update"
                value={statusAdminId}
                onChange={(e) => setStatusAdminId(e.target.value)}
                className="flex-1"
              >
                <option value="">Select an admin...</option>
                {adminsQuery.data?.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.fullName} ({a.email ?? 'no email'})
                  </option>
                ))}
              </Select>
              <Button
                variant="danger"
                disabled={!statusAdminId}
                onClick={() => {
                  setStatusTarget(false);
                  setStatusDialogOpen(true);
                }}
              >
                Disable
              </Button>
              <Button
                variant="secondary"
                disabled={!statusAdminId}
                onClick={() => {
                  setStatusTarget(true);
                  setStatusDialogOpen(true);
                }}
              >
                Activate
              </Button>
            </div>
          </div>
        </Card>
      </div>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">
          Initiate Gateway Refund (Super Admin)
        </h2>
        <form
          onSubmit={(e) => void refundForm.handleSubmit((v) => refundMut.mutate(v))(e)}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          <FormField label="Booking ID (UUID)" htmlFor="ref-bid">
            <Input
              id="ref-bid"
              value={refundBookingId}
              onChange={(e) => setRefundBookingId(e.target.value)}
              placeholder="Booking UUID"
            />
          </FormField>
          <FormField
            label="Reason"
            htmlFor="ref-reason"
            error={refundForm.formState.errors.reason?.message}
          >
            <Input id="ref-reason" {...refundForm.register('reason')} />
          </FormField>
          <div className="flex items-end">
            <Button
              type="submit"
              variant="danger"
              disabled={!refundBookingId || refundMut.isPending}
              className="w-full"
            >
              {refundMut.isPending ? 'Initiating...' : 'Initiate Refund'}
            </Button>
          </div>
        </form>
      </Card>

      <ConfirmActionDialog
        open={statusDialogOpen}
        title={statusTarget ? 'Activate Admin Account' : 'Disable Admin Account'}
        summary={
          statusTarget
            ? 'Re-enable this admin account?'
            : 'Disabling immediately revokes all active sessions for this admin.'
        }
        confirmLabel={statusTarget ? 'Activate' : 'Disable'}
        variant={statusTarget ? 'primary' : 'danger'}
        requireReason
        isPending={statusMut.isPending}
        onConfirm={(reason) => statusMut.mutate(reason)}
        onCancel={() => setStatusDialogOpen(false)}
      />
    </div>
  );
}
