import { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { BookingState } from '@romeo/shared';
import { AppModal } from '../components/AppModal';
import { mobileApi, type MobileCustomer } from '../lib/apiClient';
import { BookingStatusChip, PaymentStatusChip } from '../components/StatusChip';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

const AVATAR_COLORS = ['#234735', '#3E6B4F', '#6B8F71', '#8A6D4B', '#4A6741', '#2F5D50'];

export function CustomersScreen({
  onOpenBooking,
}: {
  onOpenBooking?: (bookingId: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selected, setSelected] = useState<MobileCustomer | null>(null);
  const insets = useSafeAreaInsets();

  const query = useQuery({
    queryKey: ['mobile-customers', debounced],
    queryFn: () =>
      mobileApi
        .listCustomers({ search: debounced || undefined, limit: 50 })
        .then((r) => r.data),
  });

  const bookingsQuery = useQuery({
    queryKey: ['mobile-customer-bookings', selected?.id],
    queryFn: () => mobileApi.listCustomerBookings(selected!.id).then((r) => r.data),
    enabled: Boolean(selected),
  });

  const customers = useMemo(() => query.data ?? [], [query.data]);
  const bookings = bookingsQuery.data ?? [];
  const totalSpent = bookings.reduce((sum, b) => sum + b.totalPaise, 0);

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={theme.colors.inkLightMuted} />
          <TextInput
            value={search}
            onChangeText={(t) => {
              setSearch(t);
              setDebounced(t.trim());
            }}
            placeholder="Search name, phone or email"
            placeholderTextColor={theme.colors.inkLightMuted}
            style={styles.searchInput}
          />
          {Boolean(search) && (
            <Pressable onPress={() => { setSearch(''); setDebounced(''); }} style={styles.clearBtn}>
              <Ionicons name="close-circle" size={18} color={theme.colors.inkLightMuted} />
            </Pressable>
          )}
        </View>
        <Text style={styles.count}>
          {customers.length} customer{customers.length === 1 ? '' : 's'}
        </Text>
      </View>

      <FlatList
        data={customers}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        onRefresh={() => void query.refetch()}
        refreshing={query.isRefetching}
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Ionicons name="people-outline" size={28} color={theme.colors.inkLightMuted} />
            <Text style={styles.empty}>
              {query.isLoading ? 'Loading customers…' : 'No customers found.'}
            </Text>
          </View>
        }
        renderItem={({ item, index }) => (
          <CustomerCard
            customer={item}
            index={index}
            onPress={() => setSelected(item)}
          />
        )}
      />

      {/* Customer bookings popup */}
      <AppModal
        visible={Boolean(selected)}
        onRequestClose={() => setSelected(null)}
        animationType="slide"
      >
        <Pressable style={styles.modalBackdrop} onPress={() => setSelected(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {selected && (
              <>
                <View style={styles.sheetHeader}>
                  <View style={styles.sheetAvatarWrap}>
                    <Text style={styles.sheetAvatarText}>
                      {((selected.displayName ?? selected.fullName) || '?').trim().slice(0, 1).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sheetName} numberOfLines={1}>{selected.displayName ?? selected.fullName}</Text>
                    <Text style={styles.sheetSub}>
                      {selected.phone ?? selected.email ?? 'No contact'} ·{' '}
                      {selected.bookingCount} booking{selected.bookingCount === 1 ? '' : 's'}
                    </Text>
                  </View>
                  <Pressable onPress={() => setSelected(null)} hitSlop={8}>
                    <Ionicons name="close" size={22} color="#FFFFFF" />
                  </Pressable>
                </View>

                {bookings.length > 0 && (
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total booked value</Text>
                    <Text style={styles.totalValue}>{formatInrFromPaise(totalSpent)}</Text>
                  </View>
                )}

                <ScrollView style={{ maxHeight: 420 }}>
                  {bookingsQuery.isLoading ? (
                    <Text style={styles.sheetEmpty}>Loading bookings…</Text>
                  ) : bookings.length === 0 ? (
                    <Text style={styles.sheetEmpty}>No bookings at your farmhouse(s).</Text>
                  ) : (
                    bookings.map((b) => (
                      <Pressable
                        key={b.id}
                        style={styles.bookingRow}
                        onPress={() => {
                          const id = b.id;
                          setSelected(null);
                          onOpenBooking?.(id);
                        }}
                      >
                        <View style={{ flex: 1, gap: 4 }}>
                          <View style={styles.bookingTopRow}>
                            <Text style={styles.bookingRef}>{b.referenceCode}</Text>
                            {b.isManual && (
                              <View style={styles.manualChip}>
                                <Text style={styles.manualChipText}>Walk-in</Text>
                              </View>
                            )}
                          </View>
                          <Text style={styles.bookingMeta}>
                            {b.farmhouse.name} · {formatDateRange(b.checkIn, b.checkOut)} ·{' '}
                            {b.guestCount} guests
                          </Text>
                          <View style={styles.badgeRow}>
                            <BookingStatusChip state={b.bookingState} />
                            <PaymentStatusChip state={b.paymentState} />
                          </View>
                        </View>
                        <View style={styles.bookingRight}>
                          <Text style={styles.bookingAmount}>{formatInrFromPaise(b.totalPaise)}</Text>
                          <Ionicons name="chevron-forward" size={16} color={theme.colors.goldAccent} />
                        </View>
                      </Pressable>
                    ))
                  )}
                </ScrollView>
              </>
            )}
          </Pressable>
        </Pressable>
      </AppModal>
    </View>
  );
}

function CustomerCard({
  customer,
  index,
  onPress,
}: {
  customer: MobileCustomer;
  index: number;
  onPress: () => void;
}) {
  const displayName = customer.displayName ?? customer.fullName;
  const initial = (displayName || '?').trim().slice(0, 1).toUpperCase();
  const color = AVATAR_COLORS[index % AVATAR_COLORS.length];
  const contact = customer.phone ?? customer.email ?? 'No contact';
  const city = customer.customerProfile?.city;
  const blocked = customer.customerProfile?.isBlocked;

  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={[styles.avatar, { backgroundColor: color }]}>
        <Text style={styles.avatarText}>{initial}</Text>
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.nameRow}>
          <Text style={styles.name} numberOfLines={1}>{displayName}</Text>
          {blocked && (
            <View style={styles.blockedChip}>
              <Text style={styles.blockedText}>Blocked</Text>
            </View>
          )}
        </View>
        <Text style={styles.contact} numberOfLines={1}>{contact}</Text>
        <Text style={styles.meta}>
          {customer.bookingCount} booking{customer.bookingCount === 1 ? '' : 's'}
          {city ? ` · ${city}` : ''}
          {` · Joined ${new Date(customer.createdAt).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}`}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={theme.colors.goldAccent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  header: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    backgroundColor: theme.colors.darkCard,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
    gap: 8,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    backgroundColor: theme.colors.darkBg,
    paddingHorizontal: 14,
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 14, color: '#FFFFFF', paddingVertical: 8 },
  clearBtn: { padding: 4 },
  count: { fontSize: 12, color: theme.colors.inkLightMuted, paddingHorizontal: 4 },
  list: { padding: 14, gap: 10, paddingBottom: 28 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 14,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', flexShrink: 1 },
  blockedChip: {
    backgroundColor: 'rgba(217,75,75,0.2)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  blockedText: { fontSize: 10, fontWeight: '800', color: '#FCA5A5' },
  contact: { fontSize: 12, color: theme.colors.inkLightMuted },
  meta: { fontSize: 11, color: theme.colors.inkLightMuted },
  emptyCard: {
    marginTop: 24,
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  empty: { fontSize: 13, color: theme.colors.inkLightMuted },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.darkCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 18,
    paddingBottom: 32,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sheetAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.colors.goldAccent,
  },
  sheetAvatarText: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  sheetName: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  sheetSub: { fontSize: 12, color: theme.colors.inkLightMuted, marginTop: 2 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: theme.colors.darkBg,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 12,
  },
  totalLabel: { fontSize: 12, color: theme.colors.inkLightMuted, fontWeight: '600' },
  totalValue: { fontSize: 16, fontWeight: '800', color: theme.colors.goldAccent },
  sheetEmpty: { fontSize: 13, color: theme.colors.inkLightMuted, textAlign: 'center', paddingVertical: 20 },
  bookingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.darkBg,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 12,
    marginBottom: 8,
  },
  bookingTopRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bookingRef: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  manualChip: {
    backgroundColor: 'rgba(221,185,114,0.15)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  manualChipText: { fontSize: 9, fontWeight: '800', color: theme.colors.goldAccent, letterSpacing: 0.3 },
  bookingMeta: { fontSize: 12, color: theme.colors.inkLightMuted },
  badgeRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 },
  bookingRight: { alignItems: 'flex-end', gap: 4 },
  bookingAmount: { fontSize: 14, fontWeight: '800', color: theme.colors.goldAccent },
});
