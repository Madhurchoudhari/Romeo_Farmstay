import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { BookingState, PaymentState, RoleName } from '@romeo/shared';
import * as AuthMod from '../src/auth/AuthContext';
import { ConfirmActionSheet } from '../src/components/ConfirmActionSheet';
import * as NetMod from '../src/hooks/useNetworkStatus';
import { mobileApi } from '../src/lib/apiClient';
import { BookingDetailScreen } from '../src/screens/BookingDetailScreen';

describe('Mobile Booking Actions, MOB-02 & Offline Behavior', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    jest.spyOn(AuthMod, 'useAuth').mockReturnValue({
      user: {
        id: 'u1',
        email: 'a@test.local',
        phone: null,
        fullName: 'Admin',
        roles: [RoleName.FARMHOUSE_ADMIN],
      },
      isAuthenticated: true,
      isInitializing: false,
      isLockedByBiometrics: false,
      biometricEnabled: false,
      farmhouses: [],
      activeFarmhouse: {
        id: 'fh-1',
        name: 'Romeo Valley Retreat',
        slug: 'romeo-valley-retreat',
        city: 'Lonavala',
        timezone: 'Asia/Kolkata',
      },
      setActiveFarmhouseId: jest.fn(),
      setBiometricEnabled: jest.fn(),
      unlockWithBiometrics: jest.fn(),
      login: jest.fn(),
      logout: jest.fn(),
    });
  });

  it('ConfirmActionSheet requires reason and disables confirm button while pending', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();

    const { rerender } = render(
      <ConfirmActionSheet
        visible
        title="Reject Booking"
        summary="Reject RF-1"
        confirmLabel="Reject Request"
        requireReason
        isPending={false}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );

    fireEvent.press(screen.getByRole('button', { name: 'Reject Request' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/please enter a reason/i);
    expect(onConfirm).not.toHaveBeenCalled();

    fireEvent.changeText(screen.getByLabelText('Reason'), 'Maintenance conflict');
    fireEvent.press(screen.getByRole('button', { name: 'Reject Request' }));
    expect(onConfirm).toHaveBeenCalledWith('Maintenance conflict');

    rerender(
      <ConfirmActionSheet
        visible
        title="Reject Booking"
        summary="Reject RF-1"
        confirmLabel="Reject Request"
        requireReason
        isPending
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    );
    expect(screen.getByRole('button', { name: 'Processing...' })).toHaveAccessibilityState({
      disabled: true,
    });
  });

  it('MOB-02: Tapping notification for cancelled booking shows CANCELLED state and no approve/reject actions', async () => {
    jest.spyOn(NetMod, 'useNetworkStatus').mockReturnValue({ isOffline: false });
    jest.spyOn(mobileApi, 'getBookingDetail').mockResolvedValue({
      data: {
        id: 'b-cancelled',
        referenceCode: 'RF-CANC-1',
        farmhouseId: 'fh-1',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        guestCount: 4,
        bookingState: BookingState.CANCELLED,
        paymentState: PaymentState.REFUNDED,
        totalPaise: 1200000,
        paidPaise: 0,
        amountDueNow: 0,
        amountDueLater: 0,
        customerName: 'Aarav',
        customerPhone: '+919811111111',
        customer: { id: 'c1', fullName: 'Aarav', phone: '+919811111111', email: null },
        farmhouse: { id: 'fh-1', name: 'Romeo Valley Retreat', slug: 'romeo-valley-retreat' },
        statusHistory: [],
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <BookingDetailScreen bookingId="b-cancelled" />
      </QueryClientProvider>
    );

    await waitFor(() => expect(screen.getByText('RF-CANC-1')).toBeTruthy());
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText('Approve Request')).toBeNull();
    expect(screen.queryByText('Reject Request')).toBeNull();
  });

  it('Shows offline banner and disables actions while offline', async () => {
    jest.spyOn(NetMod, 'useNetworkStatus').mockReturnValue({ isOffline: true });
    jest.spyOn(mobileApi, 'getBookingDetail').mockResolvedValue({
      data: {
        id: 'b-req',
        referenceCode: 'RF-REQ-1',
        farmhouseId: 'fh-1',
        checkIn: '2026-12-20',
        checkOut: '2026-12-22',
        guestCount: 4,
        bookingState: BookingState.REQUESTED,
        paymentState: PaymentState.NOT_STARTED,
        totalPaise: 1200000,
        paidPaise: 0,
        amountDueNow: 1200000,
        amountDueLater: 0,
        customerName: 'Aarav',
        customerPhone: '+919811111111',
        customer: { id: 'c1', fullName: 'Aarav', phone: '+919811111111', email: null },
        farmhouse: { id: 'fh-1', name: 'Romeo Valley Retreat', slug: 'romeo-valley-retreat' },
        statusHistory: [],
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <BookingDetailScreen bookingId="b-req" />
      </QueryClientProvider>
    );

    await waitFor(() =>
      expect(screen.getByText(/Offline — showing cached data/i)).toBeTruthy()
    );
    expect(screen.getByRole('button', { name: 'Approve Request' })).toHaveAccessibilityState({
      disabled: true,
    });
  });
});
