import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { BookingState, offlinePaymentSchema, type OfflinePaymentInput } from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../auth/AuthContext.js';
import { ConfirmActionDialog } from '../../components/bookings/ConfirmActionDialog.js';
import { BookingStatusChip, PaymentStatusChip } from '../../components/bookings/StatusChip.js';
import { Button, Card, FormField, Input, Select, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';
import { formatDateInTimezone, formatDateRange, formatInrFromPaise } from '../../lib/format.js';
import { BOOKING_STATE_MAP } from '../../lib/statusMaps.js';

type DialogAction = 'approve' | 'reject' | 'cancel' | 'refund' | null;

export function BookingDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const [dialogAction, setDialogAction] = useState<DialogAction>(null);

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ['admin-booking-detail', id],
    queryFn: () => api.getAdminBooking(id).then((r) => r.data),
    enabled: Boolean(id),
  });

  const refreshBooking = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-booking-detail', id] }),
      queryClient.invalidateQueries({ queryKey: ['admin-bookings'] }),
    ]);
  };

  const approveMut = useMutation({
    mutationFn: (note: string) => api.approveBooking(id, { note }),
    onSuccess: async () => {
      showSuccess('Booking request approved and payment link generated.');
      setDialogAction(null);
      await refreshBooking();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Approve failed'),
  });

  const rejectMut = useMutation({
    mutationFn: (reason: string) => api.rejectBooking(id, { reason }),
    onSuccess: async () => {
      showSuccess('Booking request rejected.');
      setDialogAction(null);
      await refreshBooking();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Reject failed'),
  });

  const cancelMut = useMutation({
    mutationFn: (reason: string) => api.cancelBookingByAdmin(id, { reason }),
    onSuccess: async () => {
      showSuccess('Booking cancelled.');
      setDialogAction(null);
      await refreshBooking();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Cancel failed'),
  });

  const refundMut = useMutation({
    mutationFn: (reason: string) => api.requestRefundByAdmin(id, { reason }),
    onSuccess: async () => {
      showSuccess('Refund request submitted for Super Admin processing.');
      setDialogAction(null);
      await refreshBooking();
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Refund request failed'),
  });

  const checkInMut = useMutation({
    mutationFn: () => api.checkInBooking(id),
    onSuccess: async () => {
      showSuccess('Guest marked as checked in.');
      await refreshBooking();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Check-in failed'),
  });

  const checkOutMut = useMutation({
    mutationFn: () => api.checkOutBooking(id),
    onSuccess: async () => {
      showSuccess('Stay marked as completed.');
      await refreshBooking();
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Check-out failed'),
  });

  const offlineForm = useForm<OfflinePaymentInput>({
    resolver: zodResolver(offlinePaymentSchema),
    defaultValues: { mode: 'UPI', amountPaise: 0, reference: '' },
  });

  const offlineMut = useMutation({
    mutationFn: (input: OfflinePaymentInput) => api.recordOfflinePayment(id, input),
    onSuccess: async () => {
      showSuccess('Offline payment recorded.');
      offlineForm.reset({ mode: 'UPI', amountPaise: 0, reference: '' });
      await refreshBooking();
    },
    onError: (err) =>
      showError(err instanceof ApiClientError ? err.message : 'Could not record payment'),
  });

  if (isLoading) {
    return (
      <Card className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32" />
      </Card>
    );
  }

  if (isError || !data) {
    return (
      <Card>
        <p role="alert" className="text-sm text-rose-700">
          {error instanceof Error ? error.message : 'Booking not found.'}
        </p>
        <Link to="/admin/bookings" className="mt-4 inline-block text-sm text-primary underline">
          Back to bookings
        </Link>
      </Card>
    );
  }

  const timezone = activeFarmhouse?.timezone ?? 'Asia/Kolkata';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link to="/admin/bookings" className="text-xs font-medium text-primary hover:underline">
            &larr; Back to Bookings
          </Link>
          <h1 className="mt-1 font-serif text-2xl font-bold text-ink">
            Booking {data.referenceCode}
          </h1>
          <p className="text-sm text-ink-muted">
            {data.farmhouse.name} &bull; {formatDateRange(data.checkIn, data.checkOut, timezone)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BookingStatusChip state={data.bookingState} />
          <PaymentStatusChip state={data.paymentState} />
        </div>
      </div>

      {/* Action Bar */}
      <Card className="flex flex-wrap items-center gap-3">
        {data.bookingState === BookingState.REQUESTED && (
          <>
            <Button onClick={() => setDialogAction('approve')}>Approve Request</Button>
            <Button variant="danger" onClick={() => setDialogAction('reject')}>
              Reject Request
            </Button>
          </>
        )}
        {data.bookingState === BookingState.CONFIRMED && (
          <Button
            onClick={() => checkInMut.mutate()}
            disabled={checkInMut.isPending}
          >
            {checkInMut.isPending ? 'Updating...' : 'Mark Checked In'}
          </Button>
        )}
        {data.bookingState === BookingState.CHECKED_IN && (
          <Button
            onClick={() => checkOutMut.mutate()}
            disabled={checkOutMut.isPending}
          >
            {checkOutMut.isPending ? 'Updating...' : 'Mark Completed'}
          </Button>
        )}
        {(data.bookingState === BookingState.CONFIRMED ||
          data.bookingState === BookingState.REQUESTED ||
          data.bookingState === BookingState.APPROVED) && (
          <Button variant="danger" onClick={() => setDialogAction('cancel')}>
            Cancel Booking
          </Button>
        )}
        {data.paidPaise > 0 && (
          <Button variant="secondary" onClick={() => setDialogAction('refund')}>
            Request Refund
          </Button>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Guest & Financials */}
        <Card className="space-y-4 lg:col-span-2">
          <h2 className="font-serif text-lg font-semibold text-ink">Guest &amp; Payment Summary</h2>
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-xs text-ink-muted">Guest Name</dt>
              <dd className="font-medium text-ink">{data.customerName ?? data.customer.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Phone</dt>
              <dd className="font-medium text-ink">{data.customerPhone ?? data.customer.phone ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Guests</dt>
              <dd className="font-medium text-ink">{data.guestCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Total Amount</dt>
              <dd className="font-semibold text-ink">{formatInrFromPaise(data.totalPaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Paid So Far</dt>
              <dd className="font-semibold text-emerald-800">{formatInrFromPaise(data.paidPaise)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-muted">Due Later</dt>
              <dd className="font-medium text-ink">{formatInrFromPaise(data.amountDueLater)}</dd>
            </div>
          </dl>

          {/* Offline Payment Form */}
          <div className="border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-ink">Record Offline Payment</h3>
            <form
              onSubmit={(e) => void offlineForm.handleSubmit((v) => offlineMut.mutate(v))(e)}
              className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4"
            >
              <FormField
                label="Amount (₹)"
                htmlFor="offline-amount"
                error={offlineForm.formState.errors.amountPaise?.message}
              >
                <Input
                  id="offline-amount"
                  type="number"
                  step="0.01"
                  {...offlineForm.register('amountPaise', {
                    setValueAs: (v) =>
                      v === '' || v === null || v === undefined
                        ? undefined
                        : Math.round(Number(v) * 100),
                  })}
                />
              </FormField>
              <FormField label="Mode" htmlFor="offline-mode">
                <Select id="offline-mode" {...offlineForm.register('mode')}>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CARD_POS">Card POS</option>
                </Select>
              </FormField>
              <FormField
                label="Reference / UTR"
                htmlFor="offline-ref"
                error={offlineForm.formState.errors.reference?.message}
              >
                <Input id="offline-ref" {...offlineForm.register('reference')} />
              </FormField>
              <div className="flex items-end">
                <Button type="submit" variant="secondary" disabled={offlineMut.isPending} className="w-full">
                  {offlineMut.isPending ? 'Saving...' : 'Record'}
                </Button>
              </div>
            </form>
          </div>
        </Card>

        {/* Timeline */}
        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Status Timeline</h2>
          <ol className="mt-4 space-y-4 border-l-2 border-border pl-4">
            {data.statusHistory.map((item) => (
              <li key={item.id} className="text-sm">
                <p className="font-medium text-ink">{BOOKING_STATE_MAP[item.toState].label}</p>
                {item.reason && <p className="text-xs text-ink-muted">{item.reason}</p>}
                <p className="text-xs text-ink-muted">
                  {formatDateInTimezone(item.createdAt, timezone, true)}
                </p>
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <ConfirmActionDialog
        open={dialogAction === 'approve'}
        title="Approve Booking Request"
        summary={`Approve ${data.referenceCode} and send a time-limited payment link to the guest.`}
        confirmLabel="Approve Request"
        variant="primary"
        requireReason={false}
        isPending={approveMut.isPending}
        onConfirm={(note) => approveMut.mutate(note)}
        onCancel={() => setDialogAction(null)}
      />

      <ConfirmActionDialog
        open={dialogAction === 'reject'}
        title="Reject Booking Request"
        summary={`Reject ${data.referenceCode}. Inventory will be released immediately.`}
        confirmLabel="Reject Request"
        requireReason
        isPending={rejectMut.isPending}
        onConfirm={(reason) => rejectMut.mutate(reason)}
        onCancel={() => setDialogAction(null)}
      />

      <ConfirmActionDialog
        open={dialogAction === 'cancel'}
        title="Cancel Booking"
        summary={`Cancel ${data.referenceCode}. Any eligible refund will follow the saved cancellation policy.`}
        confirmLabel="Confirm Cancellation"
        requireReason
        isPending={cancelMut.isPending}
        onConfirm={(reason) => cancelMut.mutate(reason)}
        onCancel={() => setDialogAction(null)}
      />

      <ConfirmActionDialog
        open={dialogAction === 'refund'}
        title="Request Refund"
        summary={`Submit a refund request for ${data.referenceCode} (${formatInrFromPaise(data.paidPaise)} paid). Super Admin approval initiates gateway processing.`}
        confirmLabel="Submit Refund Request"
        requireReason
        isPending={refundMut.isPending}
        onConfirm={(reason) => refundMut.mutate(reason)}
        onCancel={() => setDialogAction(null)}
      />
    </div>
  );
}
