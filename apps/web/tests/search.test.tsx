import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AvailabilityStatus, BookingMode, UnavailableReason } from '@romeo/shared';
import { FarmhouseResultCard } from '@/components/search/FarmhouseResultCard';
import { SearchBar } from '@/components/search/SearchBar';

const pushMock = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock }),
}));

describe('SearchBar & FarmhouseResultCard', () => {
  it('validates check_out > check_in and prevents invalid search submission', async () => {
    render(<SearchBar initialCheckIn="2027-05-10" initialCheckOut="2027-05-12" initialGuests={2} />);
    const user = userEvent.setup();

    const checkOutInput = screen.getByLabelText(/check-out/i);
    fireEvent.change(checkOutInput, { target: { value: '2027-05-09' } });
    await user.click(screen.getByRole('button', { name: /search/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(/must be after check-in/i);
  });

  it('renders suggestion chip on UNAVAILABLE card and calls onSwitchDates when clicked', async () => {
    const onSwitch = vi.fn();
    const user = userEvent.setup();

    render(
      <FarmhouseResultCard
        item={{
          id: 'fh-1',
          name: 'Romeo Valley Retreat',
          slug: 'romeo-valley-retreat',
          city: 'Lonavala',
          state: 'Maharashtra',
          maxGuests: 12,
          allowExtraGuests: false,
          extraGuestLimit: 0,
          minNights: 1,
          maxNights: 30,
          bookingMode: BookingMode.INSTANT,
          availability_status: AvailabilityStatus.UNAVAILABLE,
          unavailable_reason: UnavailableReason.BOOKED,
          starting_price_paise: 1200000,
          total_quote_paise: 2400000,
          currency: 'INR',
          suggestion: {
            check_in: '2027-05-11',
            check_out: '2027-05-13',
            nights: 2,
            shift_days: 1,
          },
        }}
        checkIn="2027-05-10"
        checkOut="2027-05-12"
        guests={4}
        onSwitchDates={onSwitch}
      />
    );

    expect(screen.getByText('Booked')).toBeInTheDocument();
    expect(screen.getByText(/Free if you arrive 1 day later/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /switch to these dates/i }));
    expect(onSwitch).toHaveBeenCalledTimes(1);
  });
});
