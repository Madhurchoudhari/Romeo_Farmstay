import { useMemo, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { AppModal } from '../components/AppModal';
import { ManualBookingModal } from '../components/ManualBookingModal';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import {
  MobileApiError,
  mobileApi,
  type MobileBookingDetail,
} from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { VILLA_HERO_IMAGE } from '../theme/assets';
import { theme } from '../theme/tokens';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const VILLA_THUMB = VILLA_HERO_IMAGE;

export function CalendarScreen({
  onSelectBooking,
}: {
  onSelectBooking?: (bookingId: string) => void;
}) {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const fhId = activeFarmhouse?.id ?? '';

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const firstDow = new Date(Date.UTC(year, month, 1)).getUTCDay(); // Sun=0..Sat=6
  const fromIso = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const toIso = new Date(Date.UTC(year, month, daysInMonth)).toISOString().slice(0, 10);

  const [selectedIso, setSelectedIso] = useState(now.toISOString().slice(0, 10));
  const [checkIn, setCheckIn] = useState(fromIso);
  const [checkOut, setCheckOut] = useState(fromIso);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [detailBooking, setDetailBooking] = useState<MobileBookingDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [walkInOpen, setWalkInOpen] = useState(false);

  const query = useQuery({
    queryKey: ['mobile-calendar', fhId, fromIso, toIso],
    queryFn: () => mobileApi.getCalendar(fhId, fromIso, toIso).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  const blockMut = useMutation({
    mutationFn: () =>
      mobileApi.createDateBlock(fhId, { checkIn, checkOut, reason: reason.trim() || undefined }),
    onSuccess: async () => {
      setErrorMsg('');
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['mobile-calendar', fhId] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof MobileApiError ? err.message : 'Unable to block dates.');
    },
  });

  const deleteBlockMut = useMutation({
    mutationFn: (blockId: string) => mobileApi.deleteDateBlock(fhId, blockId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['mobile-calendar', fhId] });
    },
  });

  const dayCells = useMemo(() => {
    const cells: Array<{ day: number | null; iso: string; status: 'open' | 'booked' | 'blocked' }> = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push({ day: null, iso: `pad-${i}`, status: 'open' });
    }
    const bookings = query.data?.bookings ?? [];
    const blocks = query.data?.blocks ?? [];

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${fromIso.slice(0, 8)}${String(d).padStart(2, '0')}`;
      const isBooked = bookings.some((b) => iso >= b.checkIn.slice(0, 10) && iso < b.checkOut.slice(0, 10));
      const isBlocked = blocks.some((bl) => iso >= bl.checkIn.slice(0, 10) && iso < bl.checkOut.slice(0, 10));
      cells.push({
        day: d,
        iso,
        status: isBooked ? 'booked' : isBlocked ? 'blocked' : 'open',
      });
    }
    return cells;
  }, [daysInMonth, firstDow, fromIso, query.data]);

  const selectedBookings = useMemo(() => {
    return (query.data?.bookings ?? []).filter(
      (b) => selectedIso >= b.checkIn.slice(0, 10) && selectedIso < b.checkOut.slice(0, 10)
    );
  }, [query.data, selectedIso]);

  const openBookingDetail = async (bookingId: string) => {
    setDetailLoading(true);
    try {
      const res = await mobileApi.getBookingDetail(bookingId);
      setDetailBooking(res.data);
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <>
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 14 }]}
    >
      <OfflineBanner isOffline={isOffline} />
      <View style={styles.headingRow}>
        <Text style={[styles.monthHeading, { flex: 1 }]}>Availability · {fromIso.slice(0, 7)}</Text>
        <Pressable onPress={() => setWalkInOpen(true)} style={styles.walkInBtn}>
          <Ionicons name="person-add-outline" size={15} color={theme.colors.darkBg} />
          <Text style={styles.walkInText}>Walk-in</Text>
        </Pressable>
      </View>

      {/* Dark Monthly Grid */}
      <View style={styles.gridCard}>
        <View style={styles.weekRow}>
          {WEEKDAYS.map((w) => (
            <Text key={w} style={styles.weekLabel}>
              {w}
            </Text>
          ))}
        </View>
        <View style={styles.grid}>
          {dayCells.map((cell) => {
            if (cell.day === null) {
              return <View key={cell.iso} style={styles.dayCellEmpty} />;
            }
            const dayNum = cell.day;
            const isSelected = cell.iso === selectedIso;
            return (
              <Pressable
                key={cell.iso}
                onPress={() => {
                  setSelectedIso(cell.iso);
                  setCheckIn(cell.iso);
                  const nextDay = new Date(Date.UTC(year, month, dayNum + 1))
                    .toISOString()
                    .slice(0, 10);
                  setCheckOut(nextDay);
                }}
                style={[styles.dayCell, isSelected && styles.daySelected]}
              >
                <Text style={[styles.dayNum, isSelected && styles.dayNumSelected]}>
                  {cell.day}
                </Text>
                {cell.status !== 'open' && (
                  <View
                    style={[
                      styles.statusDot,
                      {
                        backgroundColor:
                          cell.status === 'booked' ? '#4ADE80' : theme.colors.goldAccent,
                      },
                    ]}
                  />
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: '#4ADE80' }]} />
            <Text style={styles.legendText}>Booked</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, { backgroundColor: theme.colors.goldAccent }]} />
            <Text style={styles.legendText}>Blocked / Selected</Text>
          </View>
        </View>
      </View>

      {/* Selected Day Summary Card */}
      <View style={styles.darkCard}>
        <Text style={styles.selectedTitle}>
          {selectedIso} · {selectedBookings.length} Booking(s)
        </Text>
        {selectedBookings.length === 0 ? (
          <Text style={styles.mutedLight}>Dates open for booking or blocking.</Text>
        ) : (
          selectedBookings.map((b) => (
            <Pressable
              key={b.id}
              onPress={() => void openBookingDetail(b.id)}
              style={styles.miniBooking}
            >
              <Image source={VILLA_THUMB} style={styles.miniThumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.miniRef}>{b.referenceCode}</Text>
                <Text style={styles.mutedLight}>
                  {formatDateRange(b.checkIn, b.checkOut, activeFarmhouse?.timezone)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={theme.colors.goldAccent} />
            </Pressable>
          ))
        )}
      </View>

      {/* Block Dates Form */}
      <View style={styles.darkCard}>
        <View style={styles.cardTitleRow}>
          <Ionicons name="lock-closed-outline" size={16} color={theme.colors.goldAccent} />
          <Text style={styles.sectionTitle}>Block Dates</Text>
        </View>
        {Boolean(errorMsg) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {errorMsg}
          </Text>
        )}
        <TextInput
          placeholder="Check-in YYYY-MM-DD"
          placeholderTextColor={theme.colors.inkLightMuted}
          value={checkIn}
          onChangeText={setCheckIn}
          style={styles.input}
        />
        <TextInput
          placeholder="Check-out YYYY-MM-DD"
          placeholderTextColor={theme.colors.inkLightMuted}
          value={checkOut}
          onChangeText={setCheckOut}
          style={styles.input}
        />
        <TextInput
          placeholder="Reason (e.g. Owner stay / Maintenance)"
          placeholderTextColor={theme.colors.inkLightMuted}
          value={reason}
          onChangeText={setReason}
          style={styles.input}
        />
        <Pressable
          disabled={isOffline || blockMut.isPending}
          onPress={() => blockMut.mutate()}
          style={[styles.goldBtn, (isOffline || blockMut.isPending) && { opacity: 0.5 }]}
        >
          <Text style={styles.goldBtnText}>Confirm Date Block</Text>
        </Pressable>
      </View>

      {query.data && query.data.blocks.length > 0 && (
        <View style={styles.darkCard}>
          <Text style={styles.sectionTitle}>Active Date Blocks ({query.data.blocks.length})</Text>
          {query.data.blocks.map((bl) => (
            <View key={bl.id} style={styles.blockRow}>
              <Text style={styles.mutedLight}>
                {formatDateRange(bl.checkIn, bl.checkOut, activeFarmhouse?.timezone)}
                {bl.reason ? ` (${bl.reason})` : ''}
              </Text>
              <Pressable
                disabled={isOffline}
                onPress={() => deleteBlockMut.mutate(bl.id)}
                style={styles.removeBtn}
              >
                <Text style={styles.removeText}>Unblock</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

    </ScrollView>

    {/* Booking detail popup */}
    <AppModal
      visible={Boolean(detailBooking) || detailLoading}
      onRequestClose={() => setDetailBooking(null)}
    >
      <Pressable
        style={styles.modalBackdrop}
        onPress={() => setDetailBooking(null)}
      >
        <Pressable style={styles.modalCard} onPress={() => {}}>
          {detailLoading || !detailBooking ? (
            <Text style={styles.mutedLight}>Loading booking…</Text>
          ) : (
            <>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalName} numberOfLines={1}>
                    {detailBooking.customer.fullName || 'Guest'}
                  </Text>
                  <Text style={styles.modalRef}>{detailBooking.referenceCode}</Text>
                </View>
                <Pressable onPress={() => setDetailBooking(null)} hitSlop={8}>
                  <Ionicons name="close" size={20} color="#FFFFFF" />
                </Pressable>
              </View>
              <View style={styles.modalRows}>
                <ModalRow icon="calendar-outline" label="Dates" value={formatDateRange(detailBooking.checkIn, detailBooking.checkOut, activeFarmhouse?.timezone)} />
                <ModalRow icon="people-outline" label="Guests" value={`${detailBooking.guestCount}`} />
                <ModalRow icon="call-outline" label="Phone" value={detailBooking.customer.phone ?? '—'} />
                <ModalRow icon="mail-outline" label="Email" value={detailBooking.customer.email ?? '—'} />
                <ModalRow icon="card-outline" label="Total" value={formatInrFromPaise(detailBooking.totalPaise)} />
                <ModalRow icon="wallet-outline" label="Paid" value={formatInrFromPaise(detailBooking.paidPaise)} />
                <ModalRow icon="pricetag-outline" label="Status" value={detailBooking.bookingState.replace(/_/g, ' ')} />
              </View>
              <View style={styles.modalBtns}>
                <Pressable
                  onPress={() => {
                    const id = detailBooking.id;
                    setDetailBooking(null);
                    onSelectBooking?.(id);
                  }}
                  style={styles.modalPrimary}
                >
                  <Text style={styles.modalPrimaryText}>Full Details</Text>
                </Pressable>
                <Pressable
                  onPress={() => setDetailBooking(null)}
                  style={styles.modalGhost}
                >
                  <Text style={styles.modalGhostText}>Close</Text>
                </Pressable>
              </View>
            </>
          )}
        </Pressable>
      </Pressable>
    </AppModal>

    <ManualBookingModal
      visible={walkInOpen}
      farmhouseId={fhId}
      onClose={() => setWalkInOpen(false)}
    />
    </>
  );
}

function ModalRow({
  icon,
  label,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.modalRow}>
      <Ionicons name={icon} size={15} color={theme.colors.goldAccent} />
      <Text style={styles.modalRowLabel}>{label}</Text>
      <Text style={styles.modalRowValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  monthHeading: { fontSize: 18, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  walkInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: theme.colors.goldAccent,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  walkInText: { color: theme.colors.darkBg, fontSize: 12, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 18,
    gap: 12,
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  modalRef: { fontSize: 12, color: theme.colors.goldAccent, fontWeight: '700', marginTop: 2 },
  modalRows: { gap: 8 },
  modalRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalRowLabel: { width: 56, fontSize: 12, color: theme.colors.inkLightMuted, fontWeight: '600' },
  modalRowValue: { flex: 1, fontSize: 13, color: '#FFFFFF', fontWeight: '600' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
  modalPrimary: {
    flex: 1,
    backgroundColor: theme.colors.goldAccent,
    borderRadius: theme.radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  modalPrimaryText: { color: theme.colors.darkBg, fontWeight: '800', fontSize: 14 },
  modalGhost: {
    paddingHorizontal: 18,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalGhostText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  gridCard: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 14,
    gap: 10,
  },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between' },
  weekLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: theme.colors.inkLightMuted,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  dayCellEmpty: { width: '14.28%', aspectRatio: 1 },
  dayCell: {
    width: '14.28%',
    aspectRatio: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: { backgroundColor: theme.colors.goldAccent },
  dayNum: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  dayNumSelected: { color: theme.colors.darkBg, fontWeight: '700' },
  statusDot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  legendRow: { flexDirection: 'row', justifyContent: 'center', gap: 18, marginTop: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendText: { fontSize: 11, color: theme.colors.inkLightMuted },
  darkCard: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 16,
    gap: 10,
  },
  selectedTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  miniBooking: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniThumb: { width: 52, height: 42, borderRadius: 8 },
  miniRef: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  mutedLight: { fontSize: 12, color: theme.colors.inkLightMuted },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
    backgroundColor: theme.colors.darkBg,
    color: '#FFFFFF',
  },
  goldBtn: {
    minHeight: 46,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldBtnText: { color: theme.colors.darkBg, fontWeight: '700', fontSize: 14 },
  error: { color: '#FCA5A5', backgroundColor: 'rgba(217,75,75,0.2)', padding: 8, borderRadius: 6 },
  blockRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  removeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  removeText: { color: '#FCA5A5', fontWeight: '600', fontSize: 12 },
});
