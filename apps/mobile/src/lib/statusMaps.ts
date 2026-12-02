import { BookingState, PaymentState } from '@romeo/shared';

export interface StatusDisplay {
  label: string;
  bg: string;
  text: string;
}

export const BOOKING_STATE_MAP: Record<BookingState, StatusDisplay> = {
  [BookingState.DRAFT]: { label: 'Draft', bg: '#F5F5F4', text: '#44403C' },
  [BookingState.CHECKOUT]: { label: 'In Checkout', bg: '#F5F5F4', text: '#44403C' },
  [BookingState.HOLD]: { label: 'On Hold', bg: '#FFFBEB', text: '#92400E' },
  [BookingState.PENDING_PAYMENT]: { label: 'Awaiting Payment', bg: '#FFFBEB', text: '#92400E' },
  [BookingState.REQUESTED]: { label: 'Request Pending', bg: '#FFF7ED', text: '#9A3412' },
  [BookingState.APPROVED]: { label: 'Approved', bg: '#F0F9FF', text: '#075985' },
  [BookingState.REJECTED]: { label: 'Rejected', bg: '#FFF1F2', text: '#9F1239' },
  [BookingState.CONFIRMED]: { label: 'Confirmed', bg: '#ECFDF5', text: '#065F46' },
  [BookingState.CHECKED_IN]: { label: 'Checked In', bg: '#F0FDFA', text: '#115E59' },
  [BookingState.COMPLETED]: { label: 'Completed', bg: '#D1FAE5', text: '#064E3B' },
  [BookingState.REVIEW_ELIGIBLE]: { label: 'Review Eligible', bg: '#D1FAE5', text: '#064E3B' },
  [BookingState.CANCELLED]: { label: 'Cancelled', bg: '#FFF1F2', text: '#9F1239' },
  [BookingState.EXPIRED]: { label: 'Expired', bg: '#F5F5F4', text: '#57534E' },
  [BookingState.FAILED]: { label: 'Failed', bg: '#FFF1F2', text: '#9F1239' },
  [BookingState.ABANDONED]: { label: 'Abandoned', bg: '#F5F5F4', text: '#57534E' },
  [BookingState.DISPUTED]: { label: 'Disputed', bg: '#FEE2E2', text: '#7F1D1D' },
  [BookingState.REFUND_PENDING]: { label: 'Refund Pending', bg: '#FFFBEB', text: '#78350F' },
  [BookingState.REFUNDED]: { label: 'Refunded', bg: '#EEF2FF', text: '#3730A3' },
  [BookingState.REFUND_REVIEW]: { label: 'Refund Review', bg: '#FEE2E2', text: '#7F1D1D' },
  [BookingState.PAYMENT_FAILED]: { label: 'Payment Failed', bg: '#FFF1F2', text: '#9F1239' },
  [BookingState.CLOSED]: { label: 'Closed', bg: '#F5F5F4', text: '#44403C' },
};

export const PAYMENT_STATE_MAP: Record<PaymentState, StatusDisplay> = {
  [PaymentState.NOT_STARTED]: { label: 'Not Paid', bg: '#F5F5F4', text: '#44403C' },
  [PaymentState.INITIATED]: { label: 'Initiated', bg: '#FFFBEB', text: '#92400E' },
  [PaymentState.AUTHORIZED]: { label: 'Authorized', bg: '#F0F9FF', text: '#075985' },
  [PaymentState.CAPTURED]: { label: 'Paid (Captured)', bg: '#ECFDF5', text: '#065F46' },
  [PaymentState.PAID]: { label: 'Paid', bg: '#ECFDF5', text: '#065F46' },
  [PaymentState.FAILED]: { label: 'Payment Failed', bg: '#FFF1F2', text: '#9F1239' },
  [PaymentState.PARTIALLY_PAID]: { label: 'Partially Paid', bg: '#FFFBEB', text: '#92400E' },
  [PaymentState.REFUND_PENDING]: { label: 'Refund Pending', bg: '#FFFBEB', text: '#78350F' },
  [PaymentState.PARTIALLY_REFUNDED]: { label: 'Partially Refunded', bg: '#EEF2FF', text: '#3730A3' },
  [PaymentState.REFUNDED]: { label: 'Refunded', bg: '#EEF2FF', text: '#3730A3' },
  [PaymentState.UNKNOWN]: { label: 'Status Unknown', bg: '#FEF2F2', text: '#991B1B' },
  [PaymentState.RECONCILIATION_REQUIRED]: { label: 'Needs Reconciliation', bg: '#FEE2E2', text: '#7F1D1D' },
};
