import { BookingState, PaymentState } from '@romeo/shared';

export interface StatusDisplay {
  label: string;
  className: string;
}

export const BOOKING_STATE_MAP: Record<BookingState, StatusDisplay> = {
  [BookingState.DRAFT]: { label: 'Draft', className: 'bg-stone-100 text-stone-700 border-stone-300' },
  [BookingState.CHECKOUT]: { label: 'In Checkout', className: 'bg-stone-100 text-stone-700 border-stone-300' },
  [BookingState.HOLD]: { label: 'On Hold', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  [BookingState.PENDING_PAYMENT]: { label: 'Awaiting Payment', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  [BookingState.REQUESTED]: { label: 'Request Pending', className: 'bg-orange-50 text-orange-800 border-orange-300' },
  [BookingState.APPROVED]: { label: 'Approved (Pay Link Sent)', className: 'bg-sky-50 text-sky-800 border-sky-300' },
  [BookingState.REJECTED]: { label: 'Rejected', className: 'bg-rose-50 text-rose-800 border-rose-300' },
  [BookingState.CONFIRMED]: { label: 'Confirmed', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  [BookingState.CHECKED_IN]: { label: 'Checked In', className: 'bg-teal-50 text-teal-800 border-teal-300' },
  [BookingState.COMPLETED]: { label: 'Completed', className: 'bg-emerald-100 text-emerald-900 border-emerald-400' },
  [BookingState.REVIEW_ELIGIBLE]: { label: 'Review Eligible', className: 'bg-emerald-100 text-emerald-900 border-emerald-400' },
  [BookingState.CANCELLED]: { label: 'Cancelled', className: 'bg-rose-50 text-rose-800 border-rose-300' },
  [BookingState.EXPIRED]: { label: 'Expired', className: 'bg-stone-100 text-stone-600 border-stone-300' },
  [BookingState.FAILED]: { label: 'Failed', className: 'bg-rose-50 text-rose-800 border-rose-300' },
  [BookingState.ABANDONED]: { label: 'Abandoned', className: 'bg-stone-100 text-stone-600 border-stone-300' },
  [BookingState.DISPUTED]: { label: 'Disputed', className: 'bg-red-100 text-red-900 border-red-400' },
  [BookingState.REFUND_PENDING]: { label: 'Refund Pending', className: 'bg-amber-50 text-amber-900 border-amber-300' },
  [BookingState.REFUNDED]: { label: 'Refunded', className: 'bg-indigo-50 text-indigo-800 border-indigo-300' },
  [BookingState.REFUND_REVIEW]: { label: 'Refund Review Required', className: 'bg-red-100 text-red-900 border-red-400' },
  [BookingState.PAYMENT_FAILED]: { label: 'Payment Failed', className: 'bg-rose-50 text-rose-800 border-rose-300' },
  [BookingState.CLOSED]: { label: 'Closed', className: 'bg-stone-100 text-stone-700 border-stone-300' },
};

export const PAYMENT_STATE_MAP: Record<PaymentState, StatusDisplay> = {
  [PaymentState.NOT_STARTED]: { label: 'Not Paid', className: 'bg-stone-100 text-stone-700 border-stone-300' },
  [PaymentState.INITIATED]: { label: 'Payment Initiated', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  [PaymentState.AUTHORIZED]: { label: 'Authorized', className: 'bg-sky-50 text-sky-800 border-sky-300' },
  [PaymentState.CAPTURED]: { label: 'Paid (Captured)', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  [PaymentState.PAID]: { label: 'Paid', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
  [PaymentState.FAILED]: { label: 'Payment Failed', className: 'bg-rose-50 text-rose-800 border-rose-300' },
  [PaymentState.PARTIALLY_PAID]: { label: 'Partially Paid', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  [PaymentState.REFUND_PENDING]: { label: 'Refund Pending', className: 'bg-amber-50 text-amber-900 border-amber-300' },
  [PaymentState.PARTIALLY_REFUNDED]: { label: 'Partially Refunded', className: 'bg-indigo-50 text-indigo-800 border-indigo-300' },
  [PaymentState.REFUNDED]: { label: 'Refunded', className: 'bg-indigo-50 text-indigo-800 border-indigo-300' },
  [PaymentState.UNKNOWN]: { label: 'Status Unknown', className: 'bg-red-50 text-red-800 border-red-300' },
  [PaymentState.RECONCILIATION_REQUIRED]: { label: 'Needs Reconciliation', className: 'bg-red-100 text-red-900 border-red-400' },
};
