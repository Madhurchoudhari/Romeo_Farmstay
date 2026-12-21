import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionKey, RoleName } from '@romeo/shared';
import { AuthProvider } from '../src/auth/AuthContext.js';
import { ProtectedRoute } from '../src/auth/ProtectedRoute.js';
import { ToastProvider } from '../src/components/ui/Toast.js';
import { api } from '../src/lib/apiClient.js';
import { LoginPage } from '../src/pages/LoginPage.js';

function renderWithProviders(initialPath = '/login') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[initialPath]}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route
                path="/admin/bookings"
                element={
                  <ProtectedRoute allowedRoles={[RoleName.FARMHOUSE_ADMIN]}>
                    <div>Bookings Dashboard</div>
                  </ProtectedRoute>
                }
              />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

describe('Auth flow and session expiry', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('logs in Farmhouse Admin and navigates to bookings', async () => {
    vi.spyOn(api, 'loginAdmin').mockResolvedValue({
      data: {
        accessToken: 'acc_1',
        refreshToken: 'ref_1',
        expiresIn: '15m',
        user: {
          id: 'u1',
          email: 'admin@test.local',
          phone: null,
          fullName: 'Valley Admin',
          roles: [RoleName.FARMHOUSE_ADMIN],
        permissions: Object.values(PermissionKey).map(String),
        },
      },
    });
    vi.spyOn(api, 'getMyFarmhouses').mockResolvedValue({ data: [] });

    renderWithProviders('/login');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/email address/i), 'admin@test.local');
    await user.type(screen.getByLabelText(/^password$/i), 'Password@123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Bookings Dashboard')).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('romeo_admin_refresh_token')).toBe('ref_1');
  });

  it('redirects to /login when refresh token fails (session revoked)', async () => {
    sessionStorage.setItem('romeo_admin_refresh_token', 'revoked_token_1234567890');
    sessionStorage.setItem(
      'romeo_admin_user',
      JSON.stringify({
        id: 'u1',
        email: 'admin@test.local',
        phone: null,
        fullName: 'Valley Admin',
        roles: [RoleName.FARMHOUSE_ADMIN],
        permissions: Object.values(PermissionKey).map(String),
      })
    );
    vi.spyOn(api, 'refresh').mockRejectedValue(new Error('Session revoked'));

    renderWithProviders('/admin/bookings');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument();
    });
    expect(sessionStorage.getItem('romeo_admin_refresh_token')).toBeNull();
  });
});
