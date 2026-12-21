import { useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useInfiniteQuery } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import { useAuth } from '../auth/AuthContext';
import { ManualBookingModal } from '../components/ManualBookingModal';
import { OfflineBanner } from '../components/OfflineBanner';
import { BookingStatusChip, PaymentStatusChip } from '../components/StatusChip';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

const FILTERS: Array<{ label: string; state?: BookingState }> = [
  { label: 'All' },
  { label: 'Pending', state: BookingState.REQUESTED },
  { label: 'Confirmed', state: BookingState.CONFIRMED },
  { label: 'Checked In', state: BookingState.CHECKED_IN },
  { label: 'Completed', state: BookingState.COMPLETED },
  { label: 'Cancelled', state: BookingState.CANCELLED },
];

export function BookingsScreen({ onSelectBooking }: { onSelectBooking: (id: string) => void }) {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const insets = useSafeAreaInsets();
  const [selectedState, setSelectedState] = useState<BookingState | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [walkInOpen, setWalkInOpen] = useState(false);
  const fhId = activeFarmhouse?.id ?? '';

  const query = useInfiniteQuery({
    queryKey: ['mobile-bookings', fhId, selectedState ?? 'ALL'],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      mobileApi.listBookings({
        farmhouseId: fhId || undefined,
        bookingState: selectedState,
        page: pageParam,
        limit: 15,
      }),
    getNextPageParam: (last) =>
      last.meta.page < last.meta.totalPages ? last.meta.page + 1 : undefined,
    enabled: Boolean(fhId),
  });

  const items = useMemo(() => {
    const all = query.data?.pages.flatMap((p) => p.data) ?? [];
    const q = searchText.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (item) =>
        item.referenceCode.toLowerCase().includes(q) ||
        item.customer.fullName.toLowerCase().includes(q)
    );
  }, [query.data, searchText]);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <OfflineBanner isOffline={isOffline} />

        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={theme.colors.inkMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Search guest name or ref (RF-...)"
            placeholderTextColor={theme.colors.inkMuted}
            style={styles.searchInput}
          />
          {Boolean(searchText) && (
            <Pressable onPress={() => setSearchText('')} style={styles.clearBtn}>
              <Ionicons name="close-circle" size={18} color={theme.colors.inkMuted} />
            </Pressable>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {FILTERS.map((f) => {
            const active = f.state === selectedState;
            return (
              <Pressable
                key={f.label}
                onPress={() => setSelectedState(f.state)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable onPress={() => setWalkInOpen(true)} style={styles.walkInBtn}>
          <Ionicons name="person-add-outline" size={16} color="#FFFFFF" />
          <Text style={styles.walkInText}>Walk-in / Manual Booking</Text>
        </Pressable>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        onRefresh={() => void query.refetch()}
        refreshing={query.isRefetching}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) {
            void query.fetchNextPage();
          }
        }}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Ionicons name="receipt-outline" size={28} color={theme.colors.inkMuted} />
            <Text style={styles.empty}>
              {query.isLoading ? 'Loading bookings...' : 'No bookings found.'}
            </Text>
          </View>
        }
        renderItem={({ item }) => {
          const guestName = item.customerName ?? item.customer.fullName ?? 'Guest';
          const initial = guestName.slice(0, 1).toUpperCase();
          return (
            <Pressable onPress={() => onSelectBooking(item.id)} style={styles.card}>
              <View style={styles.cardTop}>
                <View style={styles.guestRow}>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>{initial}</Text>
                  </View>
                  <View>
                    <Text style={styles.ref}>{guestName}</Text>
                    <Text style={styles.guest}>{item.referenceCode}</Text>
                  </View>
                </View>
                <Text style={styles.amount}>{formatInrFromPaise(item.totalPaise)}</Text>
              </View>

              <View style={styles.metaRow}>
                <Ionicons name="calendar-outline" size={14} color={theme.colors.inkMuted} />
                <Text style={styles.dates}>
                  {formatDateRange(item.checkIn, item.checkOut, activeFarmhouse?.timezone)} ·{' '}
                  {item.guestCount} guests
                </Text>
              </View>

              <View style={styles.badges}>
                <BookingStatusChip state={item.bookingState} />
                <PaymentStatusChip state={item.paymentState} />
              </View>
            </Pressable>
          );
        }}
      />

      <ManualBookingModal
        visible={walkInOpen}
        farmhouseId={fhId}
        onClose={() => setWalkInOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  header: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: theme.colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
    gap: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cream,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: theme.colors.ink, paddingVertical: 8 },
  clearBtn: { padding: 4 },
  chipsRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterChip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    justifyContent: 'center',
    backgroundColor: theme.colors.sageLight,
  },
  filterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: theme.colors.ink },
  filterTextActive: { color: '#FFFFFF' },
  walkInBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
  },
  walkInText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  listContent: { padding: 14, gap: 12, paddingBottom: 28 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 10,
    shadowColor: '#234735',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.colors.sageLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '700', color: theme.colors.primary },
  ref: { fontSize: 15, fontWeight: '700', color: theme.colors.ink },
  guest: { fontSize: 12, color: theme.colors.inkMuted, marginTop: 1 },
  amount: { fontSize: 16, fontWeight: '700', color: theme.colors.primary },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dates: { fontSize: 12, color: theme.colors.inkMuted },
  badges: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  emptyCard: {
    marginTop: 24,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  empty: { fontSize: 13, color: theme.colors.inkMuted },
});
