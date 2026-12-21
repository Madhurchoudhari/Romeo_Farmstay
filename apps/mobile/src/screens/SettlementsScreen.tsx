import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { mobileApi } from '../lib/apiClient';
import { formatDateRange, formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

export function SettlementsScreen() {
  const query = useQuery({
    queryKey: ['mobile-settlements'],
    queryFn: () => mobileApi.listAdminSettlements().then((r) => r.data),
  });

  const data = query.data;
  const s = data?.summary;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Summary cards */}
      {s && (
        <View style={styles.summaryGrid}>
          <View style={[styles.sumCard, styles.sumGreen]}>
            <Text style={[styles.sumLabel, styles.sumLabelLight]}>Pending Net</Text>
            <Text style={styles.sumValue}>{formatInrFromPaise(s.pendingNetPaise)}</Text>
            <Text style={[styles.sumSub, styles.sumSubLight]}>{s.pendingCount} bookings</Text>
          </View>
          <View style={styles.sumCard}>
            <Text style={styles.sumLabel}>Settled Net</Text>
            <Text style={styles.sumValue}>{formatInrFromPaise(s.settledNetPaise)}</Text>
            <Text style={styles.sumSub}>{s.settledCount} bookings</Text>
          </View>
          <View style={[styles.sumCard, styles.sumGreen]}>
            <Text style={[styles.sumLabel, styles.sumLabelLight]}>Commission</Text>
            <Text style={styles.sumValue}>{formatInrFromPaise(s.totalCommissionPaise)}</Text>
            <Text style={[styles.sumSub, styles.sumSubLight]}>@ {data?.commissionPercent ?? 10}%</Text>
          </View>
        </View>
      )}

      {/* Pending */}
      <View style={styles.sectionHeader}>
        <Ionicons name="time-outline" size={18} color={theme.colors.goldAccent} />
        <Text style={styles.sectionTitle}>Pending Settlement</Text>
      </View>
      {(data?.pending ?? []).length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.empty}>
            {query.isLoading ? 'Loading…' : 'No pending settlements.'}
          </Text>
        </View>
      ) : (
        data!.pending.map((p) => (
          <View key={p.bookingId} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ref}>{p.referenceCode}</Text>
                <Text style={styles.sub}>
                  {p.customerName ?? 'Guest'} · {p.farmhouseName}
                </Text>
                <Text style={styles.sub}>
                  {formatDateRange(p.checkIn, p.checkOut)} · {p.guestCount} guests
                </Text>
              </View>
              <View style={styles.netWrap}>
                <Text style={styles.netValue}>{formatInrFromPaise(p.netPaise)}</Text>
                <Text style={styles.netLabel}>you keep</Text>
              </View>
            </View>
            <View style={styles.amountRow}>
              <Text style={styles.amountItem}>
                Gross {formatInrFromPaise(p.grossPaise)}
              </Text>
              <Text style={styles.amountItem}>
                − Commission {formatInrFromPaise(p.commissionPaise)} ({p.commissionPercent}%)
              </Text>
            </View>
            <View style={styles.pendingChip}>
              <Text style={styles.pendingChipText}>PENDING PAYOUT</Text>
            </View>
          </View>
        ))
      )}

      {/* Settled history */}
      <View style={styles.sectionHeader}>
        <Ionicons name="checkmark-done-outline" size={18} color={theme.colors.success} />
        <Text style={styles.sectionTitle}>Settled</Text>
      </View>
      {(data?.settled ?? []).length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.empty}>
            {query.isLoading ? 'Loading…' : 'No settlements yet.'}
          </Text>
        </View>
      ) : (
        data!.settled.map((it) => (
          <View key={it.settlementId} style={[styles.card, styles.settledCard]}>
            <View style={styles.cardTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ref}>{it.referenceCode}</Text>
                <Text style={styles.sub}>
                  {it.customerName ?? 'Guest'} · {it.farmhouseName}
                </Text>
                <Text style={styles.sub}>
                  {formatDateRange(it.checkIn, it.checkOut)} · settled{' '}
                  {new Date(it.settledAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                  })}
                </Text>
              </View>
              <View style={styles.netWrap}>
                <Text style={[styles.netValue, { color: theme.colors.success }]}>
                  {formatInrFromPaise(it.netPaise)}
                </Text>
                <Text style={styles.netLabel}>paid out</Text>
              </View>
            </View>
            <View style={styles.amountRow}>
              <Text style={styles.amountItem}>
                Gross {formatInrFromPaise(it.grossPaise)}
              </Text>
              <Text style={styles.amountItem}>
                Commission {formatInrFromPaise(it.commissionPaise)}
                {it.commissionPercent != null ? ` (${it.commissionPercent}%)` : ''}
              </Text>
            </View>
            {it.method && (
              <Text style={styles.sub}>
                via {it.method}
                {it.reference ? ` · ${it.reference}` : ''}
              </Text>
            )}
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  summaryGrid: { flexDirection: 'row', gap: 10 },
  sumCard: {
    flex: 1,
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 12,
    gap: 2,
  },
  sumGreen: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.goldAccent,
  },
  sumLabelLight: { color: 'rgba(255,255,255,0.75)' },
  sumSubLight: { color: 'rgba(255,255,255,0.8)' },
  sumLabel: { fontSize: 10, fontWeight: '700', color: theme.colors.inkLightMuted, textTransform: 'uppercase', letterSpacing: 0.4 },
  sumValue: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  sumSub: { fontSize: 10, color: theme.colors.inkLightMuted },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  card: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 14,
    gap: 8,
  },
  settledCard: { opacity: 0.9 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  ref: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: theme.colors.inkLightMuted, marginTop: 2 },
  netWrap: { alignItems: 'flex-end' },
  netValue: { fontSize: 17, fontWeight: '800', color: theme.colors.goldAccent },
  netLabel: { fontSize: 10, color: theme.colors.inkLightMuted, fontWeight: '600' },
  amountRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  amountItem: { fontSize: 11, color: theme.colors.inkLightMuted, fontWeight: '600' },
  pendingChip: {
    alignSelf: 'flex-start',
    backgroundColor: '#FEF3C7',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pendingChipText: { fontSize: 10, fontWeight: '800', color: '#92400E', letterSpacing: 0.4 },
  emptyCard: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 20,
    alignItems: 'center',
  },
  empty: { fontSize: 13, color: theme.colors.inkLightMuted },
});
