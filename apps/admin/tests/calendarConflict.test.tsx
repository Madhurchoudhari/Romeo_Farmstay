import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingMode, PermissionKey, RoleName } from '@romeo/shared';
import * as AuthMod from '../src/auth/AuthContext.js';
import { ToastProvider } from '../src/components/ui/Toast.js';
import { api, ApiClientError } from '../src/lib/apiClient.js';
import { CalendarPage } from '../src/pages/admin/CalendarPage.js';

describe('CalendarPage conflict handling', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(AuthMod, 'useAuth').mockReturnValue({
      user: {
        id: 'u1',
        email: 'a@test.local',
        phone: null,
        fullName: 'Admin',
        roles: [RoleName.FARMHOUSE_ADMIN],
        permissions: Object.values(PermissionKey).map(String),
      },
      isAuthenticated: true,
      isInitializing: false,
      assignedFarmhouses: [],
      activeFarmhouse: {
        id: '11111111-1111-4111-8111-111111111111',
        name: 'Romeo Valley Retreat',
        slug: 'romeo-valley-retreat',
        description: null,
        addressLine1: null,
        city: 'Lonavala',
        state: 'Maharashtra',
        pincode: null,
        latitude: null,
        longitude: null,
        contactPhone: null,
        contactEmail: null,
        timezone: 'Asia/Kolkata',
        bookingMode: BookingMode.INSTANT,
        maxGuests: 12,
        baseGuests: 6,
        bedrooms: 4,
        bathrooms: 4,
        beds: 0,
        propertyType: null,
        highlights: null,
        foodInfo: null,
        hostInfo: null,
        locationInfo: null,
        bestFor: null,
        seasonalTag: null,
        faqs: null,
        checkInTime: '14:00',
        checkOutTime: '11:00',
        minNights: 1,
        maxNights: 30,
        bookingHorizonDays: 365,
        allowExtraGuests: false,
        extraGuestLimit: 0,
        extraGuestChargePaise: 0,
        isActive: true,
        isPublished: true,
      },
      setActiveFarmhouseId: vi.fn(),
      hasRole: () => true,
      hasPermission: () => true,
      login: vi.fn(),
      logout: vi.fn(),
    });
  });

  it('displays clear conflict message when API rejects overlapping date block', async () => {
    vi.spyOn(api, 'getCalendar').mockResolvedValue({
      data: { bookings: [], holds: [], blocks: [] },
    });
    vi.spyOn(api, 'createDateBlock').mockRejectedValue(
      new ApiClientError(409, 'Date block overlaps an active booking')
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <CalendarPage />
        </ToastProvider>
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/check-in/i), '2026-12-20');
    await user.type(screen.getByLabelText(/check-out/i), '2026-12-22');
    await user.click(screen.getByRole('button', { name: /create date block/i }));

    await waitFor(() => {
      const alerts = screen.getAllByRole('alert');
      expect(alerts.some((a) => a.textContent.includes('overlaps an active booking'))).toBe(true);
    });
  });
});
