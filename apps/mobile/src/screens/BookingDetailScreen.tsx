import { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import { useAuth } from '../auth/AuthContext';
import { ConfirmActionSheet } from '../components/ConfirmActionSheet';
import { OfflineBanner } from '../components/OfflineBanner';
import { BookingStatusChip, PaymentStatusChip } from '../components/StatusChip';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise, formatIsoDateLocal } from '../lib/format';
import { BOOKING_STATE_MAP } from '../lib/statusMaps';
import { VILLA_HERO_IMAGE } from '../theme/assets';
import { theme } from '../theme/tokens';

type ActionKind = 'approve' | 'reject' | 'cancel' | 'refund' | null;
const VILLA_BANNER = VILLA_HERO_IMAGE;

export function BookingDetailScreen({ bookingId }: { bookingId: string }) {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const queryClient = useQueryClient();
  const [sheet, setSheet] = useState<ActionKind>(null);
  const [feedback, setFeedback] = useState('');
  const [offAmount, setOffAmount] = useState('');
  const [offRef, setOffRef] = useState('');

  // MOB-02: Always fetch fresh authoritative server state when opening booking detail
  const query = useQuery({
    queryKey: ['mobile-booking-detail', bookingId],
    queryFn: () => mobileApi.getBookingDetail(bookingId).then((r) => r.data),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['mobile-booking-detail', bookingId] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-bookings'] }),
      queryClient.invalidateQueries({ queryKey: ['mobile-dashboard'] }),
    ]);
  };

  const makeKey = (op: string) => `mob_${op}_${bookingId}_${Date.now().toString(36)}`;

  const approveMut = useMutation({
    mutationFn: (note: string) => mobileApi.approveBooking(bookingId, { note }, makeKey('approve')),
    onSuccess: async () => {
      setSheet(null);
      setFeedback('Booking approved.');
      await refreshAll();
    },
    onError: (err) => setFeedback(err instanceof MobileApiError ? err.message : 'Approve failed'),
  });

  const rejectMut = useMutation({
    mutationFn: (reason: string) =>
      mobileApi.rejectBooking(bookingId, { reason }, makeKey('reject')),
    onSuccess: async () => {
      setSheet(null);
      setFeedback('Booking rejected.');
      await refreshAll();
    },
    onError: (err) => setFeedback(err instanceof MobileApiError ? err.message : 'Reject failed'),
  });

  const cancelMut = useMutation({
    mutationFn: (reason: string) =>
      mobileApi.cancelBooking(bookingId, { reason }, makeKey('cancel')),
    onSuccess: async () => {
      setSheet(null);
      setFeedback('Booking cancelled.');
      await refreshAll();
    },
    onError: (err) => setFeedback(err instanceof MobileApiError ? err.message : 'Cancel failed'),
  });

  const refundMut = useMutation({
    mutationFn: (reason: string) =>
      mobileApi.requestRefund(bookingId, { reason }, makeKey('refund')),
    onSuccess: async () => {
      setSheet(null);
      setFeedback('Refund request submitted.');
      await refreshAll();
    },
    onError: (err) =>
      setFeedback(err instanceof MobileApiError ? err.message : 'Refund request failed'),
  });

  const checkInMut = useMutation({
    mutationFn: () => mobileApi.checkInBooking(bookingId, makeKey('checkin')),
    onSuccess: async () => {
      setFeedback('Guest checked in.');
      await refreshAll();
    },
    onError: (err) => setFeedback(err instanceof MobileApiError ? err.message : 'Check-in failed'),
  });

  const checkOutMut = useMutation({
    mutationFn: () => mobileApi.checkOutBooking(bookingId, makeKey('checkout')),
    onSuccess: async () => {
      setFeedback('Stay marked completed.');
      await refreshAll();
    },
    onError: (err) => setFeedback(err instanceof MobileApiError ? err.message : 'Check-out failed'),
  });

  const offlinePayMut = useMutation({
    mutationFn: () =>
      mobileApi.recordOfflinePayment(
        bookingId,
        {
          amountPaise: Math.round(Number(offAmount) * 100),
          mode: 'UPI',
          reference: offRef.trim(),
        },
        makeKey('offpay')
      ),
    onSuccess: async () => {
      setOffAmount('');
      setOffRef('');
      setFeedback('Offline payment recorded.');
      await refreshAll();
    },
    onError: (err) =>
      setFeedback(err instanceof MobileApiError ? err.message : 'Could not record payment'),
  });

  const b = query.data;
  const timezone = activeFarmhouse?.timezone ?? 'Asia/Kolkata';

  if (query.isLoading || !b) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>
          {query.isError ? 'Unable to load booking.' : 'Loading booking details...'}
        </Text>
      </View>
    );
  }

  const phone = b.customerPhone ?? b.customer.phone ?? '';
  const digits = phone.replace(/[^\d]/g, '');

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <OfflineBanner isOffline={isOffline} />

      <View style={styles.bannerWrap}>
        <Image source={VILLA_BANNER} style={styles.bannerImg} resizeMode="cover" />
        <View style={styles.bannerOverlay} />
        <View style={styles.bannerBadges}>
          <BookingStatusChip state={b.bookingState} />
          <PaymentStatusChip state={b.paymentState} />
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.ref}>{b.referenceCode}</Text>
        <Text style={styles.sub}>
          {b.farmhouse.name} · {formatDateRange(b.checkIn, b.checkOut, timezone)}
        </Text>
        {Boolean(feedback) && <Text style={styles.feedback}>{feedback}</Text>}
      </View>

      {/* Guest & Contact Actions */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Guest &amp; Contact</Text>
        <Text style={styles.text}>
          {b.customerName ?? b.customer.fullName} ({b.guestCount} guests)
        </Text>
        {Boolean(phone) && (
          <View style={styles.contactRow}>
            <Pressable
              style={styles.contactBtn}
              onPress={() => void Linking.openURL(`tel:${phone}`)}
            >
              <Ionicons name="call-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.contactText}>Call</Text>
            </Pressable>
            <Pressable
              style={styles.contactBtn}
              onPress={() => void Linking.openURL(`https://wa.me/${digits}`)}
            >
              <Ionicons name="logo-whatsapp" size={16} color={theme.colors.primary} />
              <Text style={styles.contactText}>WhatsApp</Text>
            </Pressable>
            <Pressable
              style={styles.contactBtn}
              onPress={() => void Linking.openURL(`sms:${phone}`)}
            >
              <Ionicons name="chatbubble-outline" size={16} color={theme.colors.primary} />
              <Text style={styles.contactText}>SMS</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Financials */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Payment Summary</Text>
        <Text style={styles.text}>Total: {formatInrFromPaise(b.totalPaise)}</Text>
        <Text style={styles.text}>Paid: {formatInrFromPaise(b.paidPaise)}</Text>
        <Text style={styles.text}>Due Later: {formatInrFromPaise(b.amountDueLater)}</Text>
      </View>

      {/* Lifecycle Actions (disabled while offline) */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Actions</Text>
        {b.bookingState === BookingState.REQUESTED && (
          <View style={styles.actionStack}>
            <Pressable
              accessibilityRole="button"
              disabled={isOffline}
              accessibilityState={{ disabled: isOffline }}
              onPress={() => setSheet('approve')}
              style={[styles.primaryBtn, isOffline && styles.disabled]}
            >
              <Text style={styles.btnText}>Approve Request</Text>
            </Pressable>
            <Pressable
              disabled={isOffline}
              accessibilityState={{ disabled: isOffline }}
              onPress={() => setSheet('reject')}
              style={[styles.dangerBtn, isOffline && styles.disabled]}
            >
              <Text style={styles.btnText}>Reject Request</Text>
            </Pressable>
          </View>
        )}

        {b.bookingState === BookingState.CONFIRMED && (
          <Pressable
            disabled={isOffline || checkInMut.isPending}
            accessibilityState={{ disabled: isOffline || checkInMut.isPending }}
            onPress={() => checkInMut.mutate()}
            style={[styles.primaryBtn, (isOffline || checkInMut.isPending) && styles.disabled]}
          >
            <Text style={styles.btnText}>Mark Checked In</Text>
          </Pressable>
        )}

        {b.bookingState === BookingState.CHECKED_IN && (
          <Pressable
            disabled={isOffline || checkOutMut.isPending}
            accessibilityState={{ disabled: isOffline || checkOutMut.isPending }}
            onPress={() => checkOutMut.mutate()}
            style={[styles.primaryBtn, (isOffline || checkOutMut.isPending) && styles.disabled]}
          >
            <Text style={styles.btnText}>Mark Completed</Text>
          </Pressable>
        )}

        {(b.bookingState === BookingState.CONFIRMED ||
          b.bookingState === BookingState.REQUESTED ||
          b.bookingState === BookingState.APPROVED) && (
          <Pressable
            disabled={isOffline}
            accessibilityState={{ disabled: isOffline }}
            onPress={() => setSheet('cancel')}
            style={[styles.dangerBtn, isOffline && styles.disabled]}
          >
            <Text style={styles.btnText}>Cancel Booking</Text>
          </Pressable>
        )}

        {b.paidPaise > 0 && (
          <Pressable
            disabled={isOffline}
            accessibilityState={{ disabled: isOffline }}
            onPress={() => setSheet('refund')}
            style={[styles.secondaryBtn, isOffline && styles.disabled]}
          >
            <Text style={styles.secondaryText}>Request Refund</Text>
          </Pressable>
        )}
      </View>

      {/* Offline Payment */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Record Offline Payment (UPI)</Text>
        <TextInput
          placeholder="Amount in INR (e.g. 5000)"
          keyboardType="numeric"
          value={offAmount}
          onChangeText={setOffAmount}
          style={styles.input}
        />
        <TextInput
          placeholder="UPI Reference / UTR"
          value={offRef}
          onChangeText={setOffRef}
          style={styles.input}
        />
        <Pressable
          disabled={isOffline || offlinePayMut.isPending || !offAmount || !offRef}
          onPress={() => offlinePayMut.mutate()}
          style={[
            styles.secondaryBtn,
            (isOffline || offlinePayMut.isPending || !offAmount || !offRef) && styles.disabled,
          ]}
        >
          <Text style={styles.secondaryText}>Save Offline Payment</Text>
        </Pressable>
      </View>

      {/* Timeline */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Timeline</Text>
        {b.statusHistory.map((h) => (
          <View key={h.id} style={styles.timelineRow}>
            <Text style={styles.timelineState}>{BOOKING_STATE_MAP[h.toState].label}</Text>
            {Boolean(h.reason) && <Text style={styles.muted}>{h.reason}</Text>}
            <Text style={styles.muted}>{formatIsoDateLocal(h.createdAt, timezone)}</Text>
          </View>
        ))}
      </View>

      <ConfirmActionSheet
        visible={sheet === 'approve'}
        title="Approve Booking Request"
        summary={`Approve ${b.referenceCode} and send payment link to guest.`}
        confirmLabel="Approve Request"
        destructive={false}
        requireReason={false}
        isPending={approveMut.isPending}
        onConfirm={(note) => approveMut.mutate(note)}
        onCancel={() => setSheet(null)}
      />
      <ConfirmActionSheet
        visible={sheet === 'reject'}
        title="Reject Booking Request"
        summary={`Reject ${b.referenceCode} and release inventory.`}
        confirmLabel="Reject Request"
        requireReason
        isPending={rejectMut.isPending}
        onConfirm={(reason) => rejectMut.mutate(reason)}
        onCancel={() => setSheet(null)}
      />
      <ConfirmActionSheet
        visible={sheet === 'cancel'}
        title="Cancel Booking"
        summary={`Cancel ${b.referenceCode}. Eligible refund follows saved policy.`}
        confirmLabel="Confirm Cancellation"
        requireReason
        isPending={cancelMut.isPending}
        onConfirm={(reason) => cancelMut.mutate(reason)}
        onCancel={() => setSheet(null)}
      />
      <ConfirmActionSheet
        visible={sheet === 'refund'}
        title="Request Refund"
        summary={`Request refund for ${b.referenceCode} (${formatInrFromPaise(b.paidPaise)} paid).`}
        confirmLabel="Submit Refund Request"
        requireReason
        isPending={refundMut.isPending}
        onConfirm={(reason) => refundMut.mutate(reason)}
        onCancel={() => setSheet(null)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16, gap: 12 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.cream },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    gap: 8,
  },
  bannerWrap: {
    height: 170,
    borderRadius: theme.radii.lg,
    overflow: 'hidden',
    backgroundColor: theme.colors.darkBg,
  },
  bannerImg: { width: '100%', height: '100%' },
  bannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 30, 22, 0.25)',
  },
  bannerBadges: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    flexDirection: 'row',
    gap: 8,
  },
  ref: { fontSize: 20, fontWeight: '700', color: theme.colors.primary },
  sub: { fontSize: 13, color: theme.colors.inkMuted },
  badges: { flexDirection: 'row', gap: 8, marginTop: 4 },
  feedback: { color: theme.colors.primary, fontWeight: '600', fontSize: 13, marginTop: 4 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.ink },
  text: { fontSize: 14, color: theme.colors.ink },
  muted: { fontSize: 12, color: theme.colors.inkMuted },
  contactRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  contactBtn: {
    flex: 1,
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.primary,
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactText: { color: theme.colors.primary, fontWeight: '600' },
  actionStack: { gap: 8 },
  primaryBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  secondaryText: { color: theme.colors.ink, fontWeight: '600', fontSize: 14 },
  disabled: { opacity: 0.45 },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
  },
  timelineRow: { borderLeftWidth: 2, borderLeftColor: theme.colors.border, paddingLeft: 10, paddingVertical: 4 },
  timelineState: { fontWeight: '600', fontSize: 13, color: theme.colors.ink },
});
