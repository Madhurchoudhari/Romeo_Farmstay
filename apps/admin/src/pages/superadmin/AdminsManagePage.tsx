import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createAdminUserSchema,
  initiateRefundSchema,
  updateAdminUserSchema,
  type CreateAdminUserInput,
  type InitiateRefundInput,
  type UpdateAdminUserInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Pencil, Plus, Trash2, UserCheck, UserX } from 'lucide-react';
import { ConfirmActionDialog } from '../../components/bookings/ConfirmActionDialog.js';
import { Button, Card, FormField, Input, PasswordInput, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError, type AdminUserRecord } from '../../lib/apiClient.js';
import { formatDateInTimezone } from '../../lib/format.js';

function CreateAdminModal({ onClose }: { onClose: () => void }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [generated, setGenerated] = useState<{ email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const form = useForm<CreateAdminUserInput>({
    resolver: zodResolver(createAdminUserSchema),
  });

  const mut = useMutation({
    mutationFn: (input: CreateAdminUserInput) => api.createAdminUser(input),
    onSuccess: async (res) => {
      showSuccess('Admin created.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
      if (res.data.temporaryPassword) {
        setGenerated({ email: res.data.email, password: res.data.temporaryPassword });
      } else {
        onClose();
      }
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Create failed'),
  });

  const copyCredentials = async () => {
    if (!generated) return;
    await navigator.clipboard.writeText(
      `Email: ${generated.email}\nPassword: ${generated.password}`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (generated) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          role="dialog"
          aria-modal="true"
          className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <h2 className="font-serif text-xl font-semibold text-ink">Admin Created</h2>
          <p className="mt-2 text-sm text-ink-muted">
            Share these login credentials with the admin. The password is shown only once.
          </p>
          <div className="mt-4 space-y-2 rounded-xl border border-border bg-cream/60 p-4 font-mono text-sm">
            <p><span className="text-ink-muted">Email:</span> {generated.email}</p>
            <p><span className="text-ink-muted">Password:</span> {generated.password}</p>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={copyCredentials}>
              {copied ? 'Copied!' : 'Copy Credentials'}
            </Button>
            <Button type="button" onClick={onClose}>Done</Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-ink">Create Farmhouse Admin</h2>
          <button type="button" onClick={onClose} className="rounded-full px-2 py-1 text-sm text-ink-muted hover:bg-cream">✕</button>
        </div>
        <form onSubmit={(e) => void form.handleSubmit((v) => mut.mutate(v))(e)} className="mt-4 space-y-3">
          <FormField label="Full Name" htmlFor="adm-name" error={form.formState.errors.fullName?.message}>
            <Input id="adm-name" {...form.register('fullName')} />
          </FormField>
          <FormField label="Email" htmlFor="adm-email" error={form.formState.errors.email?.message}>
            <Input id="adm-email" type="email" {...form.register('email')} />
          </FormField>
          <FormField label="Phone (optional)" htmlFor="adm-phone">
            <Input id="adm-phone" {...form.register('phone')} />
          </FormField>
          <FormField
            label="Password (optional — auto-generated if blank)"
            htmlFor="adm-pw"
            error={form.formState.errors.password?.message}
          >
            <PasswordInput id="adm-pw" {...form.register('password')} placeholder="Leave blank to auto-generate" />
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending ? 'Creating...' : 'Create Admin'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

function EditAdminModal({ admin, onClose }: { admin: AdminUserRecord; onClose: () => void }) {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const form = useForm<UpdateAdminUserInput>({
    resolver: zodResolver(updateAdminUserSchema),
    defaultValues: {
      fullName: admin.fullName,
      email: admin.email ?? '',
      phone: admin.phone ?? '',
    },
  });

  const mut = useMutation({
    mutationFn: (input: UpdateAdminUserInput) => api.updateAdminUser(admin.id, input),
    onSuccess: async () => {
      showSuccess('Admin updated.');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
      onClose();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-xl font-semibold text-ink">Edit Admin</h2>
          <button type="button" onClick={onClose} className="rounded-full px-2 py-1 text-sm text-ink-muted hover:bg-cream">✕</button>
        </div>
        <form onSubmit={(e) => void form.handleSubmit((v) => mut.mutate(v))(e)} className="mt-4 space-y-3">
          <FormField label="Full Name" htmlFor="edit-adm-name" error={form.formState.errors.fullName?.message}>
            <Input id="edit-adm-name" {...form.register('fullName')} />
          </FormField>
          <FormField label="Email" htmlFor="edit-adm-email" error={form.formState.errors.email?.message}>
            <Input id="edit-adm-email" type="email" {...form.register('email')} />
          </FormField>
          <FormField label="Phone" htmlFor="edit-adm-phone">
            <Input id="edit-adm-phone" {...form.register('phone')} />
          </FormField>
          <FormField
            label="New Password (leave blank to keep)"
            htmlFor="edit-adm-pw"
            error={form.formState.errors.password?.message}
          >
            <PasswordInput id="edit-adm-pw" {...form.register('password')} placeholder="••••••••" />
          </FormField>
          <p className="text-xs text-ink-muted">
            Changing the password signs the admin out of all devices.
          </p>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending ? 'Saving...' : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AdminsManagePage() {
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [assignAdminId, setAssignAdminId] = useState('');
  const [assignFhId, setAssignFhId] = useState('');
  const [statusAdmin, setStatusAdmin] = useState<AdminUserRecord | null>(null);
  const [editAdmin, setEditAdmin] = useState<AdminUserRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminUserRecord | null>(null);
  const [unassignTarget, setUnassignTarget] = useState<{
    admin: AdminUserRecord;
    adminName: string;
    farmhouseId: string;
    farmhouseName: string;
  } | null>(null);
  const [refundBookingId, setRefundBookingId] = useState('');

  const farmhousesQuery = useQuery({
    queryKey: ['superadmin-farmhouses-select'],
    queryFn: () => api.listAllFarmhouses({ page: 1, limit: 100 }),
  });

  const adminsQuery = useQuery({
    queryKey: ['superadmin-admins-list'],
    queryFn: () => api.listSuperAdminAdmins({ page: 1, limit: 100 }).then((r) => r.data),
  });

  const admins = adminsQuery.data ?? [];

  const assignmentRows = admins.flatMap((admin) =>
    (admin.assignments ?? [])
      .filter((a) => a.isActive)
      .map((a) => ({
        key: a.id,
        adminId: admin.id,
        adminName: admin.fullName,
        adminEmail: admin.email,
        farmhouseId: a.farmhouseId,
        farmhouseName: a.farmhouse.name,
        assignedAt: a.createdAt,
        admin,
      }))
  );

  const assignMut = useMutation({
    mutationFn: () =>
      api.assignAdminFarmhouses(assignAdminId, {
        farmhouseIds: [assignFhId],
        replaceExisting: false,
      }),
    onSuccess: async () => {
      showSuccess('Farmhouse assigned to admin.');
      setAssignAdminId('');
      setAssignFhId('');
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Assign failed'),
  });

  const unassignMut = useMutation({
    mutationFn: () => {
      if (!unassignTarget) throw new Error('no target');
      const remaining = (unassignTarget.admin.assignments ?? [])
        .filter((a) => a.isActive && a.farmhouseId !== unassignTarget.farmhouseId)
        .map((a) => a.farmhouseId);
      return api.assignAdminFarmhouses(unassignTarget.admin.id, {
        farmhouseIds: remaining,
        replaceExisting: true,
      });
    },
    onSuccess: async () => {
      showSuccess('Assignment removed.');
      setUnassignTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Remove failed'),
  });

  const statusMut = useMutation({
    mutationFn: ({ adminId, isActive, reason }: { adminId: string; isActive: boolean; reason: string }) =>
      api.updateAdminStatus(adminId, { isActive, reason }),
    onSuccess: async (_r, vars) => {
      showSuccess(`Admin ${vars.isActive ? 'activated' : 'disabled'}.`);
      setStatusAdmin(null);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const deleteMut = useMutation({
    mutationFn: (adminId: string) => api.deleteAdminUser(adminId),
    onSuccess: async () => {
      showSuccess('Admin account deleted.');
      setDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['superadmin-admins-list'] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Delete failed'),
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-ink">Admins &amp; Access</h1>
          <p className="text-sm text-ink-muted">
            Farmhouse admin accounts and their property assignments.
          </p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Create Admin
        </Button>
      </div>

      {/* Admin Accounts */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border px-5 py-3">
          <h2 className="font-serif text-base font-semibold text-ink">Admin Accounts</h2>
        </div>
        {adminsQuery.isLoading ? (
          <div className="space-y-2 p-4"><Skeleton className="h-10" /><Skeleton className="h-10" /></div>
        ) : admins.length === 0 ? (
          <p className="p-5 text-sm text-ink-muted">No farmhouse admins yet.</p>
        ) : (
          <div className="max-h-[45vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Farmhouses</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {admins.map((a) => (
                  <tr key={a.id} className="hover:bg-cream/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{a.fullName}</p>
                      <p className="text-xs text-ink-muted">{a.email ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3 text-ink-muted">{a.phone ?? '—'}</td>
                    <td className="px-4 py-3 text-ink-muted">
                      {a.farmhouses.length > 0 ? a.farmhouses.map((f) => f.name).join(', ') : 'None'}
                    </td>
                    <td className="px-4 py-3 text-ink-muted">
                      {a.lastLoginAt ? formatDateInTimezone(a.lastLoginAt) : 'Never'}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${a.isActive ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800'}`}>
                        {a.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button variant="secondary" size="sm" onClick={() => setEditAdmin(a)}>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant={a.isActive ? 'danger' : 'secondary'}
                          size="sm"
                          onClick={() => setStatusAdmin(a)}
                        >
                          {a.isActive ? <UserX className="h-3.5 w-3.5" /> : <UserCheck className="h-3.5 w-3.5" />}
                          {a.isActive ? 'Disable' : 'Activate'}
                        </Button>
                        <Button variant="danger" size="sm" onClick={() => setDeleteTarget(a)}>
                          <Trash2 className="h-3.5 w-3.5" />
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

      {/* Assignments */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-3">
          <div>
            <h2 className="font-serif text-base font-semibold text-ink">Farmhouse Assignments</h2>
            <p className="text-xs text-ink-muted">Each row is one admin → farmhouse mapping.</p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              aria-label="Admin to assign"
              value={assignAdminId}
              onChange={(e) => setAssignAdminId(e.target.value)}
              className="w-44"
            >
              <option value="">Select admin…</option>
              {admins.filter((a) => a.isActive).map((a) => (
                <option key={a.id} value={a.id}>{a.fullName}</option>
              ))}
            </Select>
            <Select
              aria-label="Farmhouse to assign"
              value={assignFhId}
              onChange={(e) => setAssignFhId(e.target.value)}
              className="w-44"
            >
              <option value="">Select farmhouse…</option>
              {farmhousesQuery.data?.data.map((fh) => (
                <option key={fh.id} value={fh.id}>{fh.name}</option>
              ))}
            </Select>
            <Button
              size="sm"
              disabled={!assignAdminId || !assignFhId || assignMut.isPending}
              onClick={() => assignMut.mutate()}
            >
              Assign
            </Button>
          </div>
        </div>
        {assignmentRows.length === 0 ? (
          <p className="p-5 text-sm text-ink-muted">No assignments yet.</p>
        ) : (
          <div className="max-h-[45vh] overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-surface text-xs uppercase text-ink-muted">
                <tr>
                  <th className="px-4 py-3">Admin</th>
                  <th className="px-4 py-3">Farmhouse</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {assignmentRows.map((row) => (
                  <tr key={row.key} className="hover:bg-cream/40">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{row.adminName}</p>
                      <p className="text-xs text-ink-muted">{row.adminEmail ?? '—'}</p>
                    </td>
                    <td className="px-4 py-3 font-medium text-ink">{row.farmhouseName}</td>
                    <td className="px-4 py-3 text-ink-muted">{formatDateInTimezone(row.assignedAt)}</td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() =>
                          setUnassignTarget({
                            admin: row.admin,
                            adminName: row.adminName,
                            farmhouseId: row.farmhouseId,
                            farmhouseName: row.farmhouseName,
                          })
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Remove
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Refunds */}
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

      {createOpen && <CreateAdminModal onClose={() => setCreateOpen(false)} />}
      {editAdmin && <EditAdminModal admin={editAdmin} onClose={() => setEditAdmin(null)} />}

      <ConfirmActionDialog
        open={Boolean(deleteTarget)}
        title="Delete Admin Account"
        summary={`Permanently delete ${deleteTarget?.fullName ?? ''} (${deleteTarget?.email ?? ''})? All farmhouse assignments and sessions will be removed. This cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        requireReason={false}
        isPending={deleteMut.isPending}
        onConfirm={() => {
          if (deleteTarget) deleteMut.mutate(deleteTarget.id);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmActionDialog
        open={Boolean(statusAdmin)}
        title={statusAdmin?.isActive ? 'Disable Admin Account' : 'Activate Admin Account'}
        summary={
          statusAdmin?.isActive
            ? `Disabling ${statusAdmin?.fullName} immediately revokes all active sessions.`
            : `Re-enable ${statusAdmin?.fullName}?`
        }
        confirmLabel={statusAdmin?.isActive ? 'Disable' : 'Activate'}
        variant={statusAdmin?.isActive ? 'danger' : 'primary'}
        requireReason
        isPending={statusMut.isPending}
        onConfirm={(reason) => {
          if (statusAdmin) {
            statusMut.mutate({
              adminId: statusAdmin.id,
              isActive: !statusAdmin.isActive,
              reason,
            });
          }
        }}
        onCancel={() => setStatusAdmin(null)}
      />

      <ConfirmActionDialog
        open={Boolean(unassignTarget)}
        title="Remove Farmhouse Assignment"
        summary={`Remove ${unassignTarget?.adminName ?? ''} from ${unassignTarget?.farmhouseName ?? ''}? They will lose access to this farmhouse.`}
        confirmLabel="Remove"
        variant="danger"
        requireReason={false}
        isPending={unassignMut.isPending}
        onConfirm={() => unassignMut.mutate()}
        onCancel={() => setUnassignTarget(null)}
      />
    </div>
  );
}
