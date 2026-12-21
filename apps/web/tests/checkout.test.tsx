import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Providers } from '@/components/Providers';
import CheckoutPage from '@/app/checkout/page';
import { WebApiError, webApi } from '@/lib/apiClient';

const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () =>
    new URLSearchParams({
      farmhouseId: '11111111-1111-4111-8111-111111111111',
      slug: 'romeo-valley-retreat',
      name: 'Romeo Valley Retreat',
      mode: 'INSTANT',
      check_in: '2027-06-10',
      check_out: '2027-06-12',
      guests: '4',
    }),
}));

describe('CheckoutPage preservation & double-click safety', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
    vi.spyOn(webApi, 'postQuote').mockResolvedValue({
      data: {
        availability_status: 'AVAILABLE',
        unavailable_reason: null,
        quote: {
          farmhouseId: '11111111-1111-4111-8111-111111111111',
          checkIn: '2027-06-10',
          checkOut: '2027-06-12',
          nights: 2,
          guestCount: 4,
          extraGuests: 0,
          currency: 'INR',
          bookingKind: 'OVERNIGHT',
          nightlyRates: [],
          slotUsages: [],
          dayUsePaise: 0,
          accommodationPaise: 2400000,
          extraGuestPaise: 0,
          addOns: [],
          addOnsPaise: 0,
          subtotalPaise: 2400000,
          coupon: null,
          discountPaise: 0,
          taxPaise: 288000,
          serviceFeePaise: 0,
          totalPaise: 2688000,
          amountDueNow: 2688000,
          amountDueLater: 0,
        },
      },
    });
  });

  it('preserves name, email, and phone when OTP verification fails', async () => {
    vi.spyOn(webApi, 'requestOtp').mockResolvedValue({
      data: { expiresInSeconds: 300, resendCooldownSeconds: 30 },
    });
    vi.spyOn(webApi, 'verifyOtp').mockRejectedValue(new WebApiError(400, 'Invalid or expired OTP'));

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <Providers>
          <CheckoutPage />
        </Providers>
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/full name/i), 'Aarav Sharma');
    await user.type(screen.getByLabelText(/email/i), 'aarav@example.com');
    await user.type(screen.getByLabelText(/mobile number/i), '+919811111111');
    await user.click(screen.getByRole('button', { name: /send otp/i }));

    await waitFor(() => expect(screen.getByLabelText(/6-digit otp/i)).toBeInTheDocument());
    await user.type(screen.getByLabelText(/6-digit otp/i), '999999');
    await user.click(screen.getByRole('button', { name: /verify otp/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/invalid or expired otp/i);
    });

    // Form fields must remain intact
    expect(screen.getByLabelText(/full name/i)).toHaveValue('Aarav Sharma');
    expect(screen.getByLabelText(/email/i)).toHaveValue('aarav@example.com');
    expect(screen.getByLabelText(/mobile number/i)).toHaveValue('+919811111111');
  });

  it('disables Pay & Confirm button while checkout request is pending (double-click safe)', async () => {
    sessionStorage.setItem('romeo_web_customer_token', 'tok_verified');
    vi.spyOn(webApi, 'createHold').mockImplementation(
      () => new Promise(() => undefined) // stays pending
    );

    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <Providers>
          <CheckoutPage />
        </Providers>
      </QueryClientProvider>
    );

    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/full name/i), 'Aarav Sharma');
    const submitBtn = screen.getByRole('button', { name: /pay & confirm booking/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /processing/i })).toBeDisabled();
    });
  });
});
