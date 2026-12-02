import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { OfflineBanner } from '../components/OfflineBanner';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { formatDateRange } from '../lib/format';
import { theme } from '../theme/tokens';

export function CalendarScreen() {
  const { activeFarmhouse } = useAuth();
  const { isOffline } = useNetworkStatus();
  const queryClient = useQueryClient();
  const fhId = activeFarmhouse?.id ?? '';

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const fromIso = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const toIso = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);

  const [checkIn, setCheckIn] = useState(fromIso);
  const [checkOut, setCheckOut] = useState(fromIso);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <OfflineBanner isOffline={isOffline} />
      <Text style={styles.heading}>Calendar ({fromIso.slice(0, 7)})</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Block Dates</Text>
        {Boolean(errorMsg) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {errorMsg}
          </Text>
        )}
        <TextInput
          placeholder="Check-in YYYY-MM-DD"
          value={checkIn}
          onChangeText={setCheckIn}
          style={styles.input}
        />
        <TextInput
          placeholder="Check-out YYYY-MM-DD"
          value={checkOut}
          onChangeText={setCheckOut}
          style={styles.input}
        />
        <TextInput
          placeholder="Reason (optional)"
          value={reason}
          onChangeText={setReason}
          style={styles.input}
        />
        <Pressable
          disabled={isOffline || blockMut.isPending}
          onPress={() => blockMut.mutate()}
          style={[styles.primaryBtn, (isOffline || blockMut.isPending) && { opacity: 0.5 }]}
        >
          <Text style={styles.btnText}>Create Date Block</Text>
        </Pressable>
      </View>

      {query.data && (
        <>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Bookings ({query.data.bookings.length})</Text>
            {query.data.bookings.map((b) => (
              <Text key={b.id} style={styles.item}>
                {b.referenceCode} · {formatDateRange(b.checkIn, b.checkOut, activeFarmhouse?.timezone)}
              </Text>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Active Holds ({query.data.holds.length})</Text>
            {query.data.holds.map((h) => (
              <Text key={h.id} style={styles.item}>
                Hold ({h.guestCount}g) · {formatDateRange(h.checkIn, h.checkOut, activeFarmhouse?.timezone)}
              </Text>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Date Blocks ({query.data.blocks.length})</Text>
            {query.data.blocks.map((bl) => (
              <View key={bl.id} style={styles.blockRow}>
                <Text style={styles.item}>
                  {formatDateRange(bl.checkIn, bl.checkOut, activeFarmhouse?.timezone)}
                  {bl.reason ? ` (${bl.reason})` : ''}
                </Text>
                <Pressable
                  disabled={isOffline}
                  onPress={() => deleteBlockMut.mutate(bl.id)}
                  style={styles.removeBtn}
                >
                  <Text style={styles.removeText}>Remove</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16, gap: 12 },
  heading: { fontSize: 22, fontWeight: '700', color: theme.colors.primary },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    gap: 8,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.ink },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
  },
  primaryBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnText: { color: '#FFFFFF', fontWeight: '700' },
  error: { color: theme.colors.danger, backgroundColor: theme.colors.dangerBg, padding: 8, borderRadius: 6 },
  item: { fontSize: 13, color: theme.colors.ink },
  blockRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  removeBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  removeText: { color: theme.colors.danger, fontWeight: '600', fontSize: 12 },
});
