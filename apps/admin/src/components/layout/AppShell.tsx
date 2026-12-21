import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  Clock,
  CreditCard,
  Globe,
  HandCoins,
  Home,
  IndianRupee,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings2,
  ShieldCheck,
  Ticket,
  Users,
  X,
} from 'lucide-react';
import { RoleName } from '@romeo/shared';
import { useAuth } from '../../auth/AuthContext.js';
import { Button } from '../ui/Primitives.js';

interface NavItem {
  to: string;
  label: string;
  icon: ReactNode;
}

export function AppShell({ children }: { children: ReactNode }) {
  const {
    user,
    hasRole,
    hasPermission,
    assignedFarmhouses,
    activeFarmhouse,
    setActiveFarmhouseId,
    logout,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoutConfirm, setLogoutConfirm] = useState(false);
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && localStorage.getItem('admin_sidebar_collapsed') === '1'
  );
  const navigate = useNavigate();

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('admin_sidebar_collapsed', c ? '0' : '1');
      return !c;
    });
  };

  const isSuperAdmin = hasRole(RoleName.SUPER_ADMIN);
  const isFarmhouseStaff = user?.roles.some(
    (r) => r !== RoleName.SUPER_ADMIN && r !== RoleName.CUSTOMER
  );

  const navItems: NavItem[] = [];
  if (isFarmhouseStaff) {
    const staffNav: Array<[string, string, ReactNode, string?]> = [
      ['/admin/bookings', 'Bookings', <ClipboardList className="h-4 w-4" />, 'booking:view_own_farmhouse'],
      ['/admin/calendar', 'Calendar & Blocks', <CalendarDays className="h-4 w-4" />, 'calendar:manage_own'],
      ['/admin/pricing', 'Pricing & Quote', <IndianRupee className="h-4 w-4" />, 'pricing:manage_own'],
      ['/admin/day-use-slots', 'Day-Use Slots', <Clock className="h-4 w-4" />, 'pricing:manage_own'],
      ['/admin/coupons', 'Coupons', <Ticket className="h-4 w-4" />, 'coupon:manage'],
      ['/admin/customers', 'Customers', <Users className="h-4 w-4" />, 'booking:view_own_farmhouse'],
      ['/admin/payments', 'Payments', <CreditCard className="h-4 w-4" />, 'booking:view_own_farmhouse'],
      ['/admin/settlements', 'Settlements', <HandCoins className="h-4 w-4" />, 'booking:view_own_farmhouse'],
      ['/admin/reports', 'Reports', <BarChart3 className="h-4 w-4" />, 'booking:view_own_farmhouse'],
      ['/admin/farmhouse', 'My Farmhouse', <Home className="h-4 w-4" />, 'farmhouse:view_own'],
      ['/admin/staff', 'Staff & Roles', <ShieldCheck className="h-4 w-4" />, 'staff:manage'],
      ['/admin/messages', 'Messages', <MessageCircle className="h-4 w-4" />, 'chat:use'],
    ];
    for (const [to, label, icon, perm] of staffNav) {
      if (!perm || hasPermission(perm) || isSuperAdmin) {
        navItems.push({ to, label, icon });
      }
    }
  }
  if (isSuperAdmin) {
    navItems.push(
      { to: '/superadmin/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
      { to: '/superadmin/farmhouses', label: 'Farmhouses', icon: <Building2 className="h-4 w-4" /> },
      { to: '/superadmin/admins', label: 'Admins & Access', icon: <Users className="h-4 w-4" /> },
      { to: '/superadmin/customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
      { to: '/superadmin/bookings', label: 'Bookings', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/superadmin/transactions', label: 'Transactions', icon: <CreditCard className="h-4 w-4" /> },
      { to: '/superadmin/settlements', label: 'Settlements', icon: <HandCoins className="h-4 w-4" /> },
      { to: '/superadmin/payment-links', label: 'Payment Links', icon: <CreditCard className="h-4 w-4" /> },
      { to: '/superadmin/support', label: 'Support', icon: <LifeBuoy className="h-4 w-4" /> },
      { to: '/superadmin/messages', label: 'Messages', icon: <MessageCircle className="h-4 w-4" /> },
      { to: '/superadmin/coupons', label: 'Coupons', icon: <Ticket className="h-4 w-4" /> },
      { to: '/superadmin/audit-logs', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
      { to: '/superadmin/website', label: 'Website', icon: <Globe className="h-4 w-4" /> },
      { to: '/superadmin/settings', label: 'Settings', icon: <Settings2 className="h-4 w-4" /> }
    );
  }

  const handleLogout = async () => {
    await logout();
    void navigate('/login');
  };

  const confirmLogout = async () => {
    setLogoutConfirm(false);
    await handleLogout();
  };

  const renderFarmhouseSwitcher = (onSelect?: () => void, compact = false) =>
    isFarmhouseStaff && assignedFarmhouses.length > 0 ? (
      <div className={`px-3 pb-3 ${compact ? '' : 'border-b border-border'}`}>
        {!compact && (
          <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Switch Farmhouse
          </p>
        )}
        <div className="flex flex-col gap-1">
          {assignedFarmhouses.map((fh) => {
            const active = activeFarmhouse?.id === fh.id;
            return (
              <button
                key={fh.id}
                type="button"
                onClick={() => {
                  setActiveFarmhouseId(fh.id);
                  onSelect?.();
                }}
                title={fh.name}
                className={`flex items-center gap-2 rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground'
                    : 'text-ink hover:bg-cream'
                }`}
              >
                <Building2 className="h-4 w-4 shrink-0" />
                {!compact && <span className="truncate">{fh.name}</span>}
              </button>
            );
          })}
        </div>
      </div>
    ) : null;

  const renderNavLinks = (onSelect?: () => void, compact = false) => (
    <nav
      aria-label="Primary navigation"
      className={`flex flex-col gap-1 py-4 ${compact ? 'px-3' : collapsed ? 'px-2' : 'px-3'}`}
    >
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onSelect}
          title={item.label}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-md py-2.5 text-sm font-medium transition-colors ${
              collapsed && !compact ? 'justify-center px-0' : 'px-3'
            } ${isActive ? 'bg-primary text-primary-foreground' : 'text-ink hover:bg-cream'}`
          }
        >
          {item.icon}
          {(!collapsed || compact) && <span>{item.label}</span>}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-cream">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-border bg-surface transition-all duration-300 lg:flex lg:flex-col ${
          collapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div
          className={`flex h-16 items-center border-b border-border ${
            collapsed ? 'justify-center px-2' : 'gap-2 px-5'
          }`}
        >
          <ShieldCheck className="h-6 w-6 shrink-0 text-primary" />
          {!collapsed && (
            <span className="truncate font-serif text-lg font-bold text-primary">
              Roamio Farmstay
            </span>
          )}
        </div>
        {!collapsed && renderFarmhouseSwitcher()}
        <div className="flex-1 overflow-y-auto">
          {renderNavLinks(undefined, false)}
        </div>
        <div className="border-t border-border p-3">
          {!collapsed && (
            <>
              <p className="truncate px-1 text-sm font-medium text-ink">{user?.fullName}</p>
              <p className="truncate px-1 text-xs text-ink-muted">{user?.email}</p>
            </>
          )}
          <div className={`flex gap-1 ${collapsed ? 'flex-col' : 'mt-3'}`}>
            <Button
              variant="secondary"
              size="sm"
              className={collapsed ? 'w-full px-0' : 'flex-1'}
              onClick={toggleCollapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              className={collapsed ? 'w-full px-0' : 'flex-1'}
              onClick={() => setLogoutConfirm(true)}
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
              {!collapsed && <span className="ml-1">Sign out</span>}
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 flex w-72 flex-col bg-surface shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-border px-4">
              <span className="font-serif text-lg font-bold text-primary">Roamio Farmstay</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded p-1.5 text-ink hover:bg-cream"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-border">{renderFarmhouseSwitcher(() => setMobileOpen(false))}</div>
            <div className="flex-1 overflow-y-auto">{renderNavLinks(() => setMobileOpen(false), true)}</div>
            <div className="border-t border-border p-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => setLogoutConfirm(true)}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex h-full min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between border-b border-border bg-surface px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-ink hover:bg-cream lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              {isSuperAdmin ? 'Super Admin Console' : 'Farmhouse Admin Portal'}
            </span>
          </div>

          {isFarmhouseStaff && assignedFarmhouses.length > 0 && (
            <div className="flex items-center gap-2">
              <label htmlFor="farmhouse-switcher" className="hidden text-xs text-ink-muted sm:inline">
                Farmhouse:
              </label>
              {assignedFarmhouses.length > 1 ? (
                <select
                  id="farmhouse-switcher"
                  value={activeFarmhouse?.id ?? ''}
                  onChange={(e) => setActiveFarmhouseId(e.target.value)}
                  className="rounded-md border border-border bg-cream px-3 py-1.5 text-sm font-medium text-ink"
                >
                  {assignedFarmhouses.map((fh) => (
                    <option key={fh.id} value={fh.id}>
                      {fh.name}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="rounded-md border border-border bg-cream px-3 py-1 text-sm font-medium text-ink">
                  {activeFarmhouse?.name}
                </span>
              )}
            </div>
          )}
        </header>

        <main className="flex-1 overflow-y-auto p-4 lg:p-8">{children}</main>
      </div>

      {/* Logout Confirmation Dialog */}
      {logoutConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          onClick={() => setLogoutConfirm(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="logout-dialog-title"
            className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="logout-dialog-title" className="font-serif text-lg font-semibold text-ink">
              Sign out?
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">
              Are you sure you want to sign out of your admin account?
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setLogoutConfirm(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={() => void confirmLogout()}>
                Sign out
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
