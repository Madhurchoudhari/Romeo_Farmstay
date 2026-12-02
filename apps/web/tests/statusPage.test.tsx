import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BookingState, PaymentState } from '@romeo/shared';
import BookingStatusPage from '@/app/bookings/[ref]/status/page';
import { webApi } from '@/lib/apiClient';

vi.mock('next/navigation', () => ({
  useParams: () => ({ ref: 'RF-TEST-999' }),
}));

describe('BookingStatusPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    sessionStorage.setItem('romeo_web_customer_token', 'tok_cust');
    vi.restoreAllMocks();
  });

  it('shows Checking payment while server state is PENDING_PAYMENT / INITIATED (never shows paid from client)', async () => {
    vi.spyOn(webApi, 'getBookingStatus').mockResolvedValue({
      data: {
        bookingId: 'b1',
        referenceCode: 'RF-TEST-999',
        booking_state: BookingState.PENDING_PAYMENT,
        payment_state: PaymentState.INITIATED,
        amount_due_now: 2400000,
        amount_due_later: 0,
        expires_at: null,
      },
    });

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <BookingStatusPage />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /checking payment/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/booking confirmed/i)).not.toBeInTheDocument();
  });
});
