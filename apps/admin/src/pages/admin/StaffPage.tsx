import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PermissionKey } from '@romeo/shared';
import { useAuth } from '../../auth/AuthContext.js';
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  PasswordInput,
  Select,
  Skeleton,
} from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import {
  api,
  ApiClientError,
  type StaffMemberRecord,
  type StaffRoleRecord,
} from '../../lib/apiClient.js';

const PERMISSION_GROUPS: Array<{ title: string; items: Array<{ key: string; label: string }> }> = [
  {
    title: 'Farmhouse Profile',
    items: [
      { key: PermissionKey.FARMHOUSE_VIEW_OWN, label: 'View profile' },
      { key: PermissionKey.FARMHOUSE_UPDATE_OWN, label: 'Edit profile & settings' },
    ],
  },
  {
    title: 'Bookings',
    items: [
      { key: PermissionKey.BOOKING_VIEW_OWN_FARMHOUSE, label: 'View bookings, customers, payments & reports' },
      { key: PermissionKey.BOOKING_APPROVE_REJECT_OWN, label: 'Approve / reject requests' },
      { key: PermissionKey.BOOKING_CANCEL_OWN_FARMHOUSE, label: 'Cancel bookings' },
      { key: PermissionKey.BOOKING_CHECKIN_OUT_OWN, label: 'Check-in / check-out' },
      { key: PermissionKey.BOOKING_CREATE_MANUAL, label: 'Add manual / walk-in bookings' },
    ],
  },
  {
    title: 'Calendar',
    items: [{ key: PermissionKey.CALENDAR_MANAGE_OWN, label: 'Manage calendar & date blocks' }],
  },
  {
    title: 'Pricing & Slots',
    items: [
      { key: PermissionKey.PRICING_MANAGE_OWN, label: 'Manage pricing & day-use slots' },
      { key: PermissionKey.BOOKING_SETTINGS_MANAGE_OWN, label: 'Booking settings (nights, guests)' },
    ],
  },
  {
    title: 'Coupons',
    items: [{ key: PermissionKey.COUPON_MANAGE, label: 'Manage coupons' }],
  },
  {
    title: 'Payments & Refunds',
    items: [
      { key: PermissionKey.PAYMENT_OFFLINE_RECORD_OWN, label: 'Record offline payments' },
      { key: PermissionKey.REFUND_REQUEST_OWN, label: 'Request refunds' },
    ],
  },
  {
    title: 'Media',
    items: [{ key: PermissionKey.MEDIA_VIEW_PRIVATE_OWN_FARMHOUSE, label: 'View private media' }],
  },
];

const ALL_PERMISSION_KEYS = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

function permissionLabel(key: string): string {
  for (const g of PERMISSION_GROUPS) {
    const found = g.items.find((i) => i.key === key);
    if (found) return found.label;
  }
  return key;
}

export function StaffPage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const farmhouseId = activeFarmhouse?.id ?? '';

  const [showMemberForm, setShowMemberForm] = useState(false);
  const [editingRole, setEditingRole] = useState<StaffRoleRecord | null>(null);
  const [showRoleForm, setShowRoleForm] = useState(false);

  const rolesQuery = useQuery({
    queryKey: ['staff-roles', farmhouseId],
    queryFn: () => api.listStaffRoles(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const staffQuery = useQuery({
    queryKey: ['staff-members', farmhouseId],
    queryFn: () => api.listStaff(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['staff-roles', farmhouseId] });
    void queryClient.invalidateQueries({ queryKey: ['staff-members', farmhouseId] });
  };

  if (!activeFarmhouse) {
    return (
      <div className="p-6">
        <Card>
          <EmptyState title="No farmhouse selected" description="Select a farmhouse to manage its staff." />
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">Staff & Roles</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Create custom roles with specific permissions and add team members for{' '}
          <span className="font-semibold text-ink">{activeFarmhouse.name}</span>. Staff log in with their
          email and password from the admin panel.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <TeamMembersSection
          farmhouseId={farmhouseId}
          roles={rolesQuery.data ?? []}
          members={staffQuery.data ?? []}
          isLoading={staffQuery.isLoading}
          showForm={showMemberForm}
          onToggleForm={() => setShowMemberForm((v) => !v)}
          onError={showError}
          onSuccess={(m) => {
            showSuccess(m);
            invalidate();
            setShowMemberForm(false);
          }}
          onChanged={invalidate}
        />

        <RolesSection
          farmhouseId={farmhouseId}
          roles={rolesQuery.data ?? []}
          isLoading={rolesQuery.isLoading}
          editingRole={editingRole}
          showForm={showRoleForm}
          onToggleForm={() => {
            setShowRoleForm((v) => !v);
            if (showRoleForm) setEditingRole(null);
          }}
          onEdit={(role) => {
            setEditingRole(role);
            setShowRoleForm(true);
          }}
          onCancelEdit={() => {
            setEditingRole(null);
            setShowRoleForm(false);
          }}
          onError={showError}
          onChanged={invalidate}
        />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Team members
// ---------------------------------------------------------------------------

function TeamMembersSection({
  farmhouseId,
  roles,
  members,
  isLoading,
  showForm,
  onToggleForm,
  onError,
  onSuccess,
  onChanged,
}: {
  farmhouseId: string;
  roles: StaffRoleRecord[];
  members: StaffMemberRecord[];
  isLoading: boolean;
  showForm: boolean;
  onToggleForm: () => void;
  onError: (m: string) => void;
  onSuccess: (m: string) => void;
  onChanged: () => void;
}) {
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '', roleId: '' });
  const [resetFor, setResetFor] = useState<string | null>(null);
  const [resetPw, setResetPw] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      api.createStaffMember(farmhouseId, {
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim() || undefined,
        roleId: form.roleId,
      }),
    onSuccess: () => {
      onSuccess('Team member added. They can now log in with their email & password.');
      setForm({ fullName: '', email: '', phone: '', password: '', roleId: '' });
    },
    onError: (e) => onError(e instanceof ApiClientError ? e.message : 'Failed to add member'),
  });

  const updateMutation = useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: Record<string, unknown> }) =>
      api.updateStaffMember(farmhouseId, userId, input as never),
    onSuccess: () => {
      onSuccess('Member updated');
      setResetFor(null);
      setResetPw('');
      onChanged();
    },
    onError: (e) => onError(e instanceof ApiClientError ? e.message : 'Update failed'),
  });

  const removeMutation = useMutation({
    mutationFn: (userId: string) => api.removeStaffMember(farmhouseId, userId),
    onSuccess: () => {
      onSuccess('Member removed from this farmhouse');
      onChanged();
    },
    onError: (e) => onError(e instanceof ApiClientError ? e.message : 'Remove failed'),
  });

  const customRoles = roles;

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-ink">Team Members</h2>
          <p className="text-xs text-ink-muted">People who can log in to this farmhouse's admin panel</p>
        </div>
        <Button variant="secondary" onClick={onToggleForm}>
          {showForm ? 'Cancel' : '+ Add Member'}
        </Button>
      </div>

      {showForm && (
        <form
          className="mb-5 space-y-3 rounded-lg border border-border bg-cream/60 p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (form.fullName.trim().length < 2 || !form.email.includes('@') || form.password.length < 8 || !form.roleId) {
              onError('Fill all fields — password min 8 characters');
              return;
            }
            createMutation.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField label="Full name" htmlFor="m-name">
              <Input id="m-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} required />
            </FormField>
            <FormField label="Email (login)" htmlFor="m-email">
              <Input id="m-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            </FormField>
            <FormField label="Phone (optional)" htmlFor="m-phone">
              <Input id="m-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </FormField>
            <FormField label="Password" htmlFor="m-pass">
              <PasswordInput id="m-pass" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required minLength={8} />
            </FormField>
          </div>
          <FormField label="Role" htmlFor="m-role">
            <Select id="m-role" value={form.roleId} onChange={(e) => setForm({ ...form, roleId: e.target.value })} required>
              <option value="">Select a role…</option>
              {customRoles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.permissions.length} permissions)
                </option>
              ))}
            </Select>
          </FormField>
          {customRoles.length === 0 && (
            <p className="text-xs text-amber-700">Create a role first in the "Roles & Permissions" section.</p>
          )}
          <Button type="submit" disabled={createMutation.isPending || customRoles.length === 0}>
            {createMutation.isPending ? 'Adding…' : 'Add Team Member'}
          </Button>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : members.length === 0 ? (
        <EmptyState title="No team members yet" description="Add staff members and assign them a role." />
      ) : (
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.id} className="py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-forest text-sm font-bold text-white">
                  {m.fullName.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">
                    {m.fullName}
                    {!m.isActive && <span className="ml-2 text-xs font-normal text-red-600">(inactive)</span>}
                  </p>
                  <p className="truncate text-xs text-ink-muted">
                    {[m.email, m.phone].filter(Boolean).join(' · ') || 'No contact'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-1">
                  {m.roles.map((r) => (
                    <span
                      key={r.id}
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        r.isCustom ? 'bg-leaf/20 text-forest' : 'bg-ink/10 text-ink-muted'
                      }`}
                    >
                      {r.name}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-2 pl-12">
                <Select
                  className="!w-auto text-xs"
                  value={m.roles.find((r) => r.isCustom)?.id ?? ''}
                  onChange={(e) => {
                    if (e.target.value) {
                      updateMutation.mutate({ userId: m.id, input: { roleId: e.target.value } });
                    }
                  }}
                >
                  <option value="">No custom role</option>
                  {customRoles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </Select>

                {resetFor === m.id ? (
                  <span className="flex items-center gap-1">
                    <Input
                      className="!w-36 text-xs"
                      type="password"
                      placeholder="New password"
                      value={resetPw}
                      onChange={(e) => setResetPw(e.target.value)}
                    />
                    <Button
                      variant="secondary"
                      className="!px-2 !py-1 text-xs"
                      disabled={resetPw.length < 8 || updateMutation.isPending}
                      onClick={() =>
                        updateMutation.mutate({ userId: m.id, input: { password: resetPw } })
                      }
                    >
                      Save
                    </Button>
                    <Button variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => setResetFor(null)}>
                      ✕
                    </Button>
                  </span>
                ) : (
                  <Button variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => setResetFor(m.id)}>
                    Reset password
                  </Button>
                )}

                <Button
                  variant="ghost"
                  className="!px-2 !py-1 text-xs text-red-600"
                  disabled={removeMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Remove ${m.fullName} from this farmhouse?`)) {
                      removeMutation.mutate(m.id);
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Roles & permissions
// ---------------------------------------------------------------------------

function RolesSection({
  farmhouseId,
  roles,
  isLoading,
  editingRole,
  showForm,
  onToggleForm,
  onEdit,
  onCancelEdit,
  onError,
  onChanged,
}: {
  farmhouseId: string;
  roles: StaffRoleRecord[];
  isLoading: boolean;
  editingRole: StaffRoleRecord | null;
  showForm: boolean;
  onToggleForm: () => void;
  onEdit: (role: StaffRoleRecord) => void;
  onCancelEdit: () => void;
  onError: (m: string) => void;
  onChanged: () => void;
}) {
  const { showSuccess, showError } = useToast();

  const deleteMutation = useMutation({
    mutationFn: (roleId: string) => api.deleteStaffRole(farmhouseId, roleId),
    onSuccess: () => {
      showSuccess('Role deleted');
      onChanged();
    },
    onError: (e) => showError(e instanceof ApiClientError ? e.message : 'Delete failed'),
  });

  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h2 className="font-serif text-lg font-bold text-ink">Roles & Permissions</h2>
          <p className="text-xs text-ink-muted">Define what each role can see and do</p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            if (editingRole) onCancelEdit();
            onToggleForm();
          }}
        >
          {showForm && !editingRole ? 'Cancel' : '+ New Role'}
        </Button>
      </div>

      {showForm && (
        <RoleForm
          key={editingRole?.id ?? 'new'}
          farmhouseId={farmhouseId}
          role={editingRole}
          onDone={(msg) => {
            showSuccess(msg);
            onChanged();
            onCancelEdit();
          }}
          onError={onError}
        />
      )}

      {isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : roles.length === 0 ? (
        <EmptyState
          title="No custom roles yet"
          description='Create a role like "Manager" or "Receptionist" and pick exactly what they can access.'
        />
      ) : (
        <ul className="space-y-3">
          {roles.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-bold text-ink">{r.name}</p>
                  {r.description && <p className="text-xs text-ink-muted">{r.description}</p>}
                  <p className="mt-1 text-[11px] text-ink-muted">
                    {r.memberCount} member{r.memberCount === 1 ? '' : 's'} · {r.permissions.length} permission
                    {r.permissions.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex gap-1">
                  <Button variant="ghost" className="!px-2 !py-1 text-xs" onClick={() => onEdit(r)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="!px-2 !py-1 text-xs text-red-600"
                    disabled={deleteMutation.isPending || r.memberCount > 0}
                    title={r.memberCount > 0 ? 'Reassign members before deleting' : 'Delete role'}
                    onClick={() => {
                      if (window.confirm(`Delete role "${r.name}"?`)) {
                        deleteMutation.mutate(r.id);
                      }
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </div>
              {r.permissions.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {r.permissions.slice(0, 6).map((p) => (
                    <span key={p} className="rounded bg-leaf/15 px-1.5 py-0.5 text-[10px] font-medium text-forest">
                      {permissionLabel(p)}
                    </span>
                  ))}
                  {r.permissions.length > 6 && (
                    <span className="rounded bg-ink/5 px-1.5 py-0.5 text-[10px] text-ink-muted">
                      +{r.permissions.length - 6} more
                    </span>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RoleForm({
  farmhouseId,
  role,
  onDone,
  onError,
}: {
  farmhouseId: string;
  role: StaffRoleRecord | null;
  onDone: (msg: string) => void;
  onError: (m: string) => void;
}) {
  const [name, setName] = useState(role?.name ?? '');
  const [description, setDescription] = useState(role?.description ?? '');
  const [selected, setSelected] = useState<Set<string>>(new Set(role?.permissions ?? []));

  const mutation = useMutation({
    mutationFn: () => {
      const permissions = ALL_PERMISSION_KEYS.filter((k) => selected.has(k));
      if (role) {
        return api.updateStaffRole(farmhouseId, role.id, {
          name: name.trim().toUpperCase(),
          description: description.trim() || null,
          permissions: permissions as PermissionKey[],
        });
      }
      return api.createStaffRole(farmhouseId, {
        name: name.trim().toUpperCase(),
        description: description.trim() || undefined,
        permissions: permissions as PermissionKey[],
      });
    },
    onSuccess: () => onDone(role ? 'Role updated' : 'Role created'),
    onError: (e) => onError(e instanceof ApiClientError ? e.message : 'Save failed'),
  });

  const toggle = (key: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <form
      className="mb-5 space-y-4 rounded-lg border border-border bg-cream/60 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!/^[A-Z][A-Z0-9_]{1,30}$/.test(name.trim().toUpperCase())) {
          onError('Role name: uppercase letters, numbers, underscores (e.g. MANAGER)');
          return;
        }
        mutation.mutate();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <FormField label="Role name" htmlFor="r-name">
          <Input
            id="r-name"
            placeholder="e.g. MANAGER"
            value={name}
            onChange={(e) => setName(e.target.value.toUpperCase())}
            required
          />
        </FormField>
        <FormField label="Description (optional)" htmlFor="r-desc">
          <Input
            id="r-desc"
            placeholder="e.g. Handles day-to-day bookings"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </FormField>
      </div>

      <div>
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
          Permissions ({selected.size} selected)
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {PERMISSION_GROUPS.map((g) => (
            <div key={g.title} className="rounded-md border border-border/60 p-2.5">
              <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-forest">{g.title}</p>
              <div className="space-y-1">
                {g.items.map((item) => (
                  <label key={item.key} className="flex cursor-pointer items-start gap-2 text-xs text-ink">
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[#1B3829]"
                      checked={selected.has(item.key)}
                      onChange={() => toggle(item.key)}
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : role ? 'Update Role' : 'Create Role'}
        </Button>
        {role && (
          <Button type="button" variant="ghost" onClick={() => { setName(role.name); setDescription(role.description ?? ''); setSelected(new Set(role.permissions)); }}>
            Reset
          </Button>
        )}
      </div>
      <p className="text-[11px] text-ink-muted">
        Note: role names like MANAGER, RECEPTIONIST work best. Platform-level powers (super admin,
        other farmhouses, staff management) can't be granted here.
      </p>
    </form>
  );
}
