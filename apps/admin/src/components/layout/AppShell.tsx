import { useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Building2,
  CalendarDays,
  ClipboardList,
  CreditCard,
  Home,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Menu,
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
    assignedFarmhouses,
    activeFarmhouse,
    setActiveFarmhouseId,
    logout,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  const isSuperAdmin = hasRole(RoleName.SUPER_ADMIN);
  const isFarmhouseAdmin = hasRole(RoleName.FARMHOUSE_ADMIN);

  const navItems: NavItem[] = [];
  if (isFarmhouseAdmin) {
    navItems.push(
      { to: '/admin/bookings', label: 'Bookings', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/admin/calendar', label: 'Calendar & Blocks', icon: <CalendarDays className="h-4 w-4" /> },
      { to: '/admin/pricing', label: 'Pricing & Quote', icon: <IndianRupee className="h-4 w-4" /> },
      { to: '/admin/coupons', label: 'Coupons', icon: <Ticket className="h-4 w-4" /> },
      { to: '/admin/customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
      { to: '/admin/payments', label: 'Payments', icon: <CreditCard className="h-4 w-4" /> },
      { to: '/admin/reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" /> },
      { to: '/admin/farmhouse', label: 'My Farmhouse', icon: <Home className="h-4 w-4" /> }
    );
  }
  if (isSuperAdmin) {
    navItems.push(
      { to: '/superadmin/dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
      { to: '/superadmin/bookings', label: 'Bookings', icon: <ClipboardList className="h-4 w-4" /> },
      { to: '/superadmin/farmhouses', label: 'Farmhouses', icon: <Building2 className="h-4 w-4" /> },
      { to: '/superadmin/admins', label: 'Admin Users & Refunds', icon: <Users className="h-4 w-4" /> },
      { to: '/superadmin/coupons', label: 'Coupons', icon: <Ticket className="h-4 w-4" /> },
      { to: '/superadmin/customers', label: 'Customers', icon: <Users className="h-4 w-4" /> },
      { to: '/superadmin/transactions', label: 'Transactions', icon: <CreditCard className="h-4 w-4" /> },
      { to: '/superadmin/audit-logs', label: 'Audit Logs', icon: <ScrollText className="h-4 w-4" /> },
      { to: '/superadmin/settings', label: 'Settings', icon: <Settings2 className="h-4 w-4" /> }
    );
  }

  const handleLogout = async () => {
    await logout();
    void navigate('/login');
  };

  const renderNavLinks = (onSelect?: () => void) => (
    <nav aria-label="Primary navigation" className="flex flex-col gap-1 px-3 py-4">
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          onClick={onSelect}
          className={({ isActive }) =>
            `flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
              isActive
                ? 'bg-primary text-primary-foreground'
                : 'text-ink hover:bg-cream'
            }`
          }
        >
          {item.icon}
          <span>{item.label}</span>
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-cream">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-border bg-surface lg:flex lg:flex-col">
        <div className="flex h-16 items-center gap-2 border-b border-border px-5">
          <ShieldCheck className="h-6 w-6 text-primary" />
          <span className="font-serif text-lg font-bold text-primary">Romeo Farmstay</span>
        </div>
        <div className="flex-1 overflow-y-auto">{renderNavLinks()}</div>
        <div className="border-t border-border p-4">
          <p className="truncate text-sm font-medium text-ink">{user?.fullName}</p>
          <p className="truncate text-xs text-ink-muted">{user?.email}</p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-3 w-full"
            onClick={() => void handleLogout()}
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </Button>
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
              <span className="font-serif text-lg font-bold text-primary">Romeo Farmstay</span>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="rounded p-1.5 text-ink hover:bg-cream"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">{renderNavLinks(() => setMobileOpen(false))}</div>
            <div className="border-t border-border p-4">
              <Button
                variant="secondary"
                size="sm"
                className="w-full"
                onClick={() => void handleLogout()}
              >
                <LogOut className="h-4 w-4" />
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-border bg-surface px-4 lg:px-8">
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

          {isFarmhouseAdmin && assignedFarmhouses.length > 0 && (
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

        <main className="flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
