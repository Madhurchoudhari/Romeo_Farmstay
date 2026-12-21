import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RoleName } from '@romeo/shared';
import { AuthProvider, useAuth } from './auth/AuthContext.js';
import { ProtectedRoute } from './auth/ProtectedRoute.js';
import { AppShell } from './components/layout/AppShell.js';
import { ToastProvider } from './components/ui/Toast.js';
import { ForbiddenPage } from './pages/ForbiddenPage.js';
import { LoginPage } from './pages/LoginPage.js';
import { NotFoundPage } from './pages/NotFoundPage.js';
import { AdminCouponsPage } from './pages/admin/CouponsPage.js';
import { BookingDetailPage } from './pages/admin/BookingDetailPage.js';
import { BookingsListPage } from './pages/admin/BookingsListPage.js';
import { CalendarPage } from './pages/admin/CalendarPage.js';
import { DayUseSlotsPage } from './pages/admin/DayUseSlotsPage.js';
import { AdminCustomersPage } from './pages/admin/CustomersPage.js';
import { MyFarmhousePage } from './pages/admin/MyFarmhousePage.js';
import { AdminPaymentsPage } from './pages/admin/PaymentsPage.js';
import { PricingPage } from './pages/admin/PricingPage.js';
import { AdminReportsPage } from './pages/admin/ReportsPage.js';
import { AdminSettlementsPage } from './pages/admin/SettlementsPage.js';
import { StaffPage } from './pages/admin/StaffPage.js';
import { AdminsManagePage } from './pages/superadmin/AdminsManagePage.js';
import { SuperAdminPaymentLinksPage } from './pages/superadmin/PaymentLinksPage.js';
import { SuperAdminSettlementsPage } from './pages/superadmin/SettlementsPage.js';
import { SuperAdminAuditLogsPage } from './pages/superadmin/AuditLogsPage.js';
import { SuperAdminBookingsPage } from './pages/superadmin/BookingsPage.js';
import { SuperAdminCouponsPage } from './pages/superadmin/CouponsPage.js';
import { SuperAdminCustomersPage } from './pages/superadmin/CustomersPage.js';
import { SuperAdminDashboardPage } from './pages/superadmin/DashboardPage.js';
import { FarmhousesPage } from './pages/superadmin/FarmhousesPage.js';
import { SuperAdminSettingsPage } from './pages/superadmin/SettingsPage.js';
import { SupportPage } from './pages/superadmin/SupportPage.js';
import { SuperAdminTransactionsPage } from './pages/superadmin/TransactionsPage.js';
import { WebsiteContentPage } from './pages/superadmin/WebsiteContentPage.js';
import { MessagesPage } from './pages/shared/MessagesPage.js';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

function HomeRedirect() {
  const { isAuthenticated, isInitializing, hasRole } = useAuth();
  if (isInitializing) return null;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (hasRole(RoleName.SUPER_ADMIN)) return <Navigate to="/superadmin/dashboard" replace />;
  return <Navigate to="/admin/bookings" replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/403" element={<ForbiddenPage />} />

      <Route
        path="/admin/*"
        element={
          <ProtectedRoute allowedRoles={[RoleName.SUPER_ADMIN]} allowFarmhouseStaff>
            <AppShell>
              <Routes>
                <Route path="bookings" element={<BookingsListPage />} />
                <Route path="bookings/:id" element={<BookingDetailPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="pricing" element={<PricingPage />} />
                <Route path="day-use-slots" element={<DayUseSlotsPage />} />
                <Route path="coupons" element={<AdminCouponsPage />} />
                <Route path="customers" element={<AdminCustomersPage />} />
                <Route path="payments" element={<AdminPaymentsPage />} />
                <Route path="settlements" element={<AdminSettlementsPage />} />
                <Route path="reports" element={<AdminReportsPage />} />
                <Route path="farmhouse" element={<MyFarmhousePage />} />
                <Route path="staff" element={<StaffPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route
        path="/superadmin/*"
        element={
          <ProtectedRoute allowedRoles={[RoleName.SUPER_ADMIN]}>
            <AppShell>
              <Routes>
                <Route path="dashboard" element={<SuperAdminDashboardPage />} />
                <Route path="bookings" element={<SuperAdminBookingsPage />} />
                <Route path="farmhouses" element={<FarmhousesPage />} />
                <Route path="admins" element={<AdminsManagePage />} />
                <Route path="coupons" element={<SuperAdminCouponsPage />} />
                <Route path="customers" element={<SuperAdminCustomersPage />} />
                <Route path="transactions" element={<SuperAdminTransactionsPage />} />
                <Route path="settlements" element={<SuperAdminSettlementsPage />} />
                <Route path="payment-links" element={<SuperAdminPaymentLinksPage />} />
                <Route path="support" element={<SupportPage />} />
                <Route path="messages" element={<MessagesPage />} />
                <Route path="audit-logs" element={<SuperAdminAuditLogsPage />} />
                <Route path="website" element={<WebsiteContentPage />} />
                <Route path="settings" element={<SuperAdminSettingsPage />} />
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </AppShell>
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
