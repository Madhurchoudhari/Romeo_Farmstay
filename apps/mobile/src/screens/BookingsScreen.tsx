import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import { useAuth } from '../auth/AuthContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { BookingStatusChip, PaymentStatusChip } from '../components/StatusChip';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

const FILTERS: Array<{ label: string; state?: BookingState }> = [
  { label: 'All' },
  { label: 'New Requests', state: BookingState.REQUESTED },
  { label: 'Confirmed', state: BookingState.CONFIRMED },
  { label: 'Completed', state: BookingState.COMPLETED },
  { label: 'Cancelled', state: BookingState.CANCELLED },
];

export function BookingsScreen({ onSelectBooking }: { onSelectBooking: (id: string) => void }) {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const [selectedState, setSelectedState] = useState<BookingState | undefined>(undefined);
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

  const items = query.data?.pages.flatMap((p) => p.data) ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <OfflineBanner isOffline={isOffline} />
        <View style={styles.chipsRow}>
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
        </View>
      </View>

      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        refreshing={query.isRefetching}
        onRefresh={() => void query.refetch()}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) {
            void query.fetchNextPage();
          }
        }}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => onSelectBooking(item.id)}
            style={styles.card}
          >
            <View style={styles.rowBetween}>
              <Text style={styles.ref}>{item.referenceCode}</Text>
              <Text style={styles.amount}>{formatInrFromPaise(item.totalPaise)}</Text>
            </View>
            <Text style={styles.guest}>
              {item.customerName ?? item.customer.fullName} · {item.guestCount} guests
            </Text>
            <Text style={styles.dates}>
              {formatDateRange(item.checkIn, item.checkOut, activeFarmhouse?.timezone)}
            </Text>
            <View style={styles.badges}>
              <BookingStatusChip state={item.bookingState} />
              <PaymentStatusChip state={item.paymentState} />
            </View>
          </Pressable>
        )}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {query.isLoading ? 'Loading bookings...' : 'No bookings in this view.'}
          </Text>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  header: { paddingHorizontal: 16, paddingTop: 12 },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.surface,
  },
  filterChipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  filterText: { fontSize: 12, fontWeight: '600', color: theme.colors.ink },
  filterTextActive: { color: '#FFFFFF' },
  list: { padding: 16, gap: 10 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ref: { fontSize: 15, fontWeight: '700', color: theme.colors.primary },
  amount: { fontSize: 15, fontWeight: '700', color: theme.colors.ink },
  guest: { fontSize: 14, color: theme.colors.ink },
  dates: { fontSize: 12, color: theme.colors.inkMuted },
  badges: { flexDirection: 'row', gap: 8, marginTop: 4 },
  empty: { textAlign: 'center', color: theme.colors.inkMuted, marginTop: 32 },
});
