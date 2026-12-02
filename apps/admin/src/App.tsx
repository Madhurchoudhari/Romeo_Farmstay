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
import { BookingDetailPage } from './pages/admin/BookingDetailPage.js';
import { BookingsListPage } from './pages/admin/BookingsListPage.js';
import { CalendarPage } from './pages/admin/CalendarPage.js';
import { MyFarmhousePage } from './pages/admin/MyFarmhousePage.js';
import { PricingPage } from './pages/admin/PricingPage.js';
import { AdminsManagePage } from './pages/superadmin/AdminsManagePage.js';
import { FarmhousesPage } from './pages/superadmin/FarmhousesPage.js';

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
  if (hasRole(RoleName.SUPER_ADMIN)) return <Navigate to="/superadmin/farmhouses" replace />;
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
          <ProtectedRoute allowedRoles={[RoleName.FARMHOUSE_ADMIN, RoleName.SUPER_ADMIN]}>
            <AppShell>
              <Routes>
                <Route path="bookings" element={<BookingsListPage />} />
                <Route path="bookings/:id" element={<BookingDetailPage />} />
                <Route path="calendar" element={<CalendarPage />} />
                <Route path="pricing" element={<PricingPage />} />
                <Route path="farmhouse" element={<MyFarmhousePage />} />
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
                <Route path="farmhouses" element={<FarmhousesPage />} />
                <Route path="admins" element={<AdminsManagePage />} />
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
