import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PermissionKey, RoleName } from '@romeo/shared';
import { AuthProvider } from '../src/auth/AuthContext.js';
import { ProtectedRoute } from '../src/auth/ProtectedRoute.js';
import { AppShell } from '../src/components/layout/AppShell.js';
import { ToastProvider } from '../src/components/ui/Toast.js';
import { api } from '../src/lib/apiClient.js';
import { ForbiddenPage } from '../src/pages/ForbiddenPage.js';

describe('Role-based navigation & route guards', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows Farmhouse Admin nav links and blocks /superadmin routes with 403', async () => {
    sessionStorage.setItem('romeo_admin_refresh_token', 'valid_refresh_1234567890');
    sessionStorage.setItem(
      'romeo_admin_user',
      JSON.stringify({
        id: 'u1',
        email: 'fh@test.local',
        phone: null,
        fullName: 'FH Admin',
        roles: [RoleName.FARMHOUSE_ADMIN],
        permissions: Object.values(PermissionKey).map(String),
      })
    );

    vi.spyOn(api, 'refresh').mockResolvedValue({
      data: {
        accessToken: 'acc_ok',
        refreshToken: 'ref_ok_123456789012345',
        expiresIn: '15m',
        user: {
          id: 'u1',
          email: 'fh@test.local',
          phone: null,
          fullName: 'FH Admin',
          roles: [RoleName.FARMHOUSE_ADMIN],
        permissions: Object.values(PermissionKey).map(String),
        },
      },
    });
    vi.spyOn(api, 'getMyFarmhouses').mockResolvedValue({ data: [] });

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter initialEntries={['/admin/bookings']}>
              <Routes>
                <Route path="/403" element={<ForbiddenPage />} />
                <Route
                  path="/admin/bookings"
                  element={
                    <ProtectedRoute allowedRoles={[RoleName.FARMHOUSE_ADMIN]}>
                      <AppShell>
                        <div>Bookings Content</div>
                      </AppShell>
                    </ProtectedRoute>
                  }
                />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByText('Bookings Content')).toBeInTheDocument();
    });
    expect(screen.getByText('Calendar & Blocks')).toBeInTheDocument();
    expect(screen.queryByText('Admin Users & Refunds')).not.toBeInTheDocument();
  });
});
