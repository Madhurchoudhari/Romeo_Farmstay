import type { BookingState, PaymentState } from '@romeo/shared';
import { BOOKING_STATE_MAP, PAYMENT_STATE_MAP } from '../../lib/statusMaps.js';

export function BookingStatusChip({ state }: { state: BookingState }) {
  const info = BOOKING_STATE_MAP[state];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${info.className}`}
    >
      {info.label}
    </span>
  );
}

export function PaymentStatusChip({ state }: { state: PaymentState }) {
  const info = PAYMENT_STATE_MAP[state];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${info.className}`}
    >
      {info.label}
    </span>
  );
}
