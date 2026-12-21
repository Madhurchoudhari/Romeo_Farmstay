import { useEffect } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { VILLA_HERO_IMAGE } from '../theme/assets';
import { theme } from '../theme/tokens';

const VILLA_THUMB = VILLA_HERO_IMAGE;

export function DashboardScreen({
  onOpenBooking,
  onEnablePush,
  onOpenMyFarmhouse,
  onOpenPricing,
  onOpenSettlements,
  onOpenNotifications,
  onOpenBookings,
}: {
  onOpenBooking: (bookingId: string) => void;
  onEnablePush: () => void;
  onOpenMyFarmhouse?: () => void;
  onOpenPricing?: () => void;
  onOpenSettlements?: () => void;
  onOpenNotifications?: () => void;
  onOpenBookings?: () => void;
}) {
  const { user, activeFarmhouse, farmhouses, setActiveFarmhouseId } = useAuth();
  const { isOffline } = useNetworkStatus();
  const insets = useSafeAreaInsets();
  const fhId = activeFarmhouse?.id ?? '';

  const query = useQuery({
    queryKey: ['mobile-dashboard', fhId],
    queryFn: () => mobileApi.getDashboard(fhId).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  useEffect(() => {
    if (fhId) {
      onEnablePush();
    }
  }, [fhId, onEnablePush]);

  const cycleFarmhouse = () => {
    if (farmhouses.length <= 1) return;
    const idx = farmhouses.findIndex((f) => f.id === fhId);
    const next = farmhouses[(idx + 1) % farmhouses.length];
    setActiveFarmhouseId(next.id);
  };

  const firstName = (user?.fullName ?? 'Admin').split(' ')[0];

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl
          tintColor={theme.colors.goldAccent}
          refreshing={query.isRefetching}
          onRefresh={() => void query.refetch()}
        />
      }
    >
      {/* Dark Emerald Top Section with villa backdrop */}
      <View style={[styles.darkTop, { paddingTop: insets.top + 14 }]}>
        <Image source={VILLA_HERO_IMAGE} style={StyleSheet.absoluteFill} resizeMode="cover" />
        <View style={styles.darkTopOverlay} />
        <OfflineBanner isOffline={isOffline} />

        <View style={styles.topHeaderRow}>
          <Pressable onPress={cycleFarmhouse} style={styles.fhPill}>
            <Ionicons name="home-outline" size={14} color={theme.colors.goldAccent} />
            <Text numberOfLines={1} style={styles.fhPillText}>
              {activeFarmhouse?.name ?? 'Roamio Farmstay'}
            </Text>
            {farmhouses.length > 1 && (
              <Ionicons name="chevron-down" size={14} color={theme.colors.inkLightMuted} />
            )}
          </Pressable>
          <Pressable onPress={onOpenNotifications} style={styles.bellWrap} accessibilityLabel="Notifications">
            <Ionicons name="notifications-outline" size={20} color="#FFFFFF" />
            {(query.data?.pendingRequestsCount ?? 0) > 0 && <View style={styles.bellDot} />}
          </Pressable>
        </View>

        <Text style={styles.greeting}>Hello, {firstName} 👋</Text>
        <Text style={styles.greetingSub}>Here&apos;s what&apos;s happening today</Text>

        {/* 3-Column Dark KPI Strip (matching mockup) */}
        {query.data && (
          <View style={styles.kpiRow}>
            <View style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <Ionicons name="calendar-outline" size={16} color={theme.colors.goldAccent} />
              </View>
              <Text style={styles.kpiValue}>
                {query.data.arrivalsToday.length + query.data.pendingRequestsCount}
              </Text>
              <Text style={styles.kpiLabel}>TODAY</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <Ionicons name="people-outline" size={16} color={theme.colors.goldAccent} />
              </View>
              <Text style={styles.kpiValue}>{query.data.occupancyPercent30d}%</Text>
              <Text style={styles.kpiLabel}>OCCUPANCY</Text>
            </View>

            <View style={styles.kpiCard}>
              <View style={styles.kpiIconWrap}>
                <Ionicons name="cash-outline" size={16} color={theme.colors.goldAccent} />
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.kpiValue}>
                {formatInrFromPaise(query.data.totalCollectedPaise)}
              </Text>
              <Text style={styles.kpiLabel}>REVENUE</Text>
            </View>
          </View>
        )}
      </View>

      {/* Warm Cream Bottom Sheet */}
      <View style={styles.creamSheet}>
        {/* Quick Admin Shortcuts */}
        {(onOpenMyFarmhouse || onOpenPricing || onOpenSettlements) && (
          <View style={styles.quickRow}>
            {onOpenMyFarmhouse && (
              <Pressable onPress={onOpenMyFarmhouse} style={styles.quickPill}>
                <Ionicons name="business-outline" size={16} color={theme.colors.darkBg} />
                <Text style={styles.quickPillText}>Farmhouse</Text>
              </Pressable>
            )}
            {onOpenPricing && (
              <Pressable onPress={onOpenPricing} style={styles.quickPill}>
                <Ionicons name="pricetag-outline" size={16} color={theme.colors.darkBg} />
                <Text style={styles.quickPillText}>Pricing</Text>
              </Pressable>
            )}
            {onOpenSettlements && (
              <Pressable onPress={onOpenSettlements} style={styles.quickPill}>
                <Ionicons name="wallet-outline" size={16} color={theme.colors.darkBg} />
                <Text style={styles.quickPillText}>Settlements</Text>
              </Pressable>
            )}
          </View>
        )}

        {/* Upcoming Bookings */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Upcoming Bookings</Text>
          {onOpenBookings && (
            <Pressable onPress={onOpenBookings} style={styles.viewAllBtn}>
              <Text style={styles.viewAllText}>View All &gt;</Text>
            </Pressable>
          )}
        </View>

        {query.data && query.data.upcomingStays.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No upcoming stays scheduled yet.</Text>
          </View>
        ) : (
          (query.data?.upcomingStays ?? []).map((s) => (
            <Pressable
              key={s.id}
              onPress={() => onOpenBooking(s.id)}
              style={styles.bookingCard}
            >
              <Image source={VILLA_THUMB} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={styles.guestName}>{s.customerName ?? s.referenceCode}</Text>
                <Text style={styles.bookingMeta}>
                  {formatDateRange(s.checkIn, s.checkOut, activeFarmhouse?.timezone)}
                </Text>
                <View style={styles.bookingBottomRow}>
                  <Text style={styles.bookingPrice}>{formatInrFromPaise(s.totalPaise)}</Text>
                  <View style={styles.confirmedPill}>
                    <Text style={styles.confirmedPillText}>Confirmed</Text>
                  </View>
                </View>
              </View>
            </Pressable>
          ))
        )}

        {/* Arrivals & Departures Today */}
        {query.data && (
          <>
            <Text style={[styles.sectionTitle, { marginTop: 8 }]}>Today&apos;s Summary</Text>
            <View style={styles.txCard}>
              <View style={styles.txIcon}>
                <Ionicons name="log-in-outline" size={18} color={theme.colors.success} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.txTitle}>Arrivals &amp; Departures Today</Text>
                <Text style={styles.txSub}>
                  {query.data.arrivalsToday.length} check-in(s) ·{' '}
                  {query.data.departuresToday.length} check-out(s)
                </Text>
              </View>
              <Text style={styles.txAmount}>
                +{query.data.pendingRequestsCount} Pending
              </Text>
            </View>
          </>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  scrollContent: { flexGrow: 1 },
  darkTop: {
    backgroundColor: theme.colors.darkBg,
    overflow: 'hidden',
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 28,
  },
  darkTopOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 30, 22, 0.78)',
  },
  topHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  fhPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: theme.colors.darkCard,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '82%',
  },
  fhPillText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF', flexShrink: 1 },
  bellWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.darkCard,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.colors.goldAccent,
  },
  greeting: { fontSize: 24, fontWeight: '700', color: '#FFFFFF' },
  greetingSub: { fontSize: 13, color: theme.colors.inkLightMuted, marginTop: 2, marginBottom: 16 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: 'rgba(201, 168, 76, 0.28)',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 5,
  },
  kpiIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: 'rgba(201, 168, 76, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(201, 168, 76, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  kpiValue: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  kpiLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1,
    color: theme.colors.inkLightMuted,
    textAlign: 'center',
  },
  creamSheet: {
    flex: 1,
    backgroundColor: theme.colors.cream,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -16,
    padding: 16,
    gap: 12,
    paddingBottom: 28,
  },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickPill: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: 10,
  },
  quickPillText: { fontSize: 12, fontWeight: '700', color: theme.colors.darkBg },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: theme.colors.ink },
  viewAllBtn: { paddingVertical: 4, paddingHorizontal: 6 },
  viewAllText: { fontSize: 12, fontWeight: '600', color: theme.colors.primary },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 20,
    alignItems: 'center',
  },
  emptyText: { fontSize: 13, color: theme.colors.inkMuted },
  bookingCard: {
    flexDirection: 'row',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 10,
    alignItems: 'center',
  },
  thumb: { width: 76, height: 64, borderRadius: 10 },
  guestName: { fontSize: 15, fontWeight: '700', color: theme.colors.ink },
  bookingMeta: { fontSize: 12, color: theme.colors.inkMuted, marginTop: 2 },
  bookingBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  bookingPrice: { fontSize: 13, fontWeight: '700', color: theme.colors.primary },
  confirmedPill: {
    backgroundColor: theme.colors.successBg,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  confirmedPillText: { fontSize: 11, fontWeight: '700', color: theme.colors.success },
  txCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },
  txIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: theme.colors.successBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txTitle: { fontSize: 14, fontWeight: '700', color: theme.colors.ink },
  txSub: { fontSize: 12, color: theme.colors.inkMuted, marginTop: 2 },
  txAmount: { fontSize: 13, fontWeight: '700', color: theme.colors.primary },
});
