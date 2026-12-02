import { useEffect } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

export function DashboardScreen({
  onOpenBooking,
  onEnablePush,
}: {
  onOpenBooking: (bookingId: string) => void;
  onEnablePush: () => void;
}) {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const fhId = activeFarmhouse?.id ?? '';

  const query = useQuery({
    queryKey: ['mobile-dashboard', fhId],
    queryFn: () => mobileApi.getDashboard(fhId).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  // Prompt for notifications after the admin reaches the dashboard (sensible moment, not on first launch)
  useEffect(() => {
    if (fhId) {
      onEnablePush();
    }
  }, [fhId, onEnablePush]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={query.isRefetching} onRefresh={() => void query.refetch()} />
      }
    >
      <OfflineBanner isOffline={isOffline} />

      <Text style={styles.heading}>{activeFarmhouse?.name ?? 'Dashboard'}</Text>
      <Text style={styles.sub}>Today&apos;s operations &amp; 30-day summary</Text>

      {query.data && (
        <>
          <View style={styles.grid}>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Pending Requests</Text>
              <Text style={[styles.statValue, { color: theme.colors.terracotta }]}>
                {query.data.pendingRequestsCount}
              </Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>30d Occupancy</Text>
              <Text style={styles.statValue}>{query.data.occupancyPercent30d}%</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Arrivals Today</Text>
              <Text style={styles.statValue}>{query.data.arrivalsToday.length}</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statLabel}>Collected Revenue</Text>
              <Text style={styles.statValue}>
                {formatInrFromPaise(query.data.totalCollectedPaise)}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionTitle}>Upcoming Stays</Text>
          {query.data.upcomingStays.length === 0 ? (
            <Text style={styles.empty}>No upcoming stays scheduled.</Text>
          ) : (
            query.data.upcomingStays.map((s) => (
              <Pressable
                key={s.id}
                onPress={() => onOpenBooking(s.id)}
                style={styles.rowCard}
              >
                <View>
                  <Text style={styles.rowTitle}>{s.referenceCode}</Text>
                  <Text style={styles.rowSub}>
                    {s.customerName ?? 'Guest'} ·{' '}
                    {formatDateRange(s.checkIn, s.checkOut, activeFarmhouse?.timezone)}
                  </Text>
                </View>
                <Text style={styles.rowAmount}>{formatInrFromPaise(s.totalPaise)}</Text>
              </Pressable>
            ))
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 24, fontWeight: '700', color: theme.colors.primary },
  sub: { fontSize: 13, color: theme.colors.inkMuted, marginBottom: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: {
    width: '48%',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
  },
  statLabel: { fontSize: 12, color: theme.colors.inkMuted },
  statValue: { fontSize: 22, fontWeight: '700', color: theme.colors.primary, marginTop: 4 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: theme.colors.ink, marginTop: 8 },
  empty: { fontSize: 13, color: theme.colors.inkMuted },
  rowCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 14,
    minHeight: theme.minTapTarget,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowTitle: { fontSize: 15, fontWeight: '700', color: theme.colors.ink },
  rowSub: { fontSize: 12, color: theme.colors.inkMuted, marginTop: 2 },
  rowAmount: { fontSize: 14, fontWeight: '700', color: theme.colors.primary },
});
