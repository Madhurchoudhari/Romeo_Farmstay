import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { theme } from '../theme/tokens';

const AVATAR_COLORS = ['#234735', '#3E6B4F', '#6B8F71', '#8A6D4B', '#4A6741', '#2F5D50'];

export function TeamScreen() {
  const { activeFarmhouse } = useAuth();
  const fhId = activeFarmhouse?.id ?? '';

  const query = useQuery({
    queryKey: ['mobile-team', fhId],
    queryFn: () => mobileApi.listStaff(fhId).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  const members = query.data ?? [];
  const forbidden = query.error instanceof MobileApiError && query.error.status === 403;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.headerCard}>
        <Ionicons name="people-circle-outline" size={22} color={theme.colors.sageLight} />
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Your Team</Text>
          <Text style={styles.headerSub}>
            {members.length} member{members.length === 1 ? '' : 's'} at{' '}
            {activeFarmhouse?.name ?? 'this farmhouse'}
          </Text>
        </View>
      </View>

      {forbidden ? (
        <View style={styles.emptyCard}>
          <Ionicons name="lock-closed-outline" size={26} color={theme.colors.inkLightMuted} />
          <Text style={styles.emptyTitle}>No access</Text>
          <Text style={styles.empty}>
            You don&apos;t have permission to view the team list. Ask your admin to grant the
            &quot;Manage staff&quot; permission.
          </Text>
        </View>
      ) : members.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="people-outline" size={26} color={theme.colors.inkLightMuted} />
          <Text style={styles.emptyTitle}>
            {query.isLoading ? 'Loading…' : 'No team members yet'}
          </Text>
          <Text style={styles.empty}>
            Staff and employees you add from the web admin panel will appear here as profile cards.
          </Text>
        </View>
      ) : (
        members.map((m, i) => {
          const initial = m.fullName.trim().slice(0, 1).toUpperCase() || '?';
          const color = AVATAR_COLORS[i % AVATAR_COLORS.length];
          const roleNames = m.roles.map((r) => r.name).join(', ') || 'Staff';
          return (
            <View key={m.id} style={styles.card}>
              <View style={[styles.avatar, { backgroundColor: color }]}>
                <Text style={styles.avatarText}>{initial}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>{m.fullName}</Text>
                  <View
                    style={[
                      styles.activeDot,
                      { backgroundColor: m.isActive ? theme.colors.success : theme.colors.inkLightMuted },
                    ]}
                  />
                </View>
                <View style={styles.roleRow}>
                  {m.roles.slice(0, 2).map((r) => (
                    <View key={r.id} style={styles.roleChip}>
                      <Text style={styles.roleChipText}>{r.name}</Text>
                    </View>
                  ))}
                  {m.roles.length > 2 && (
                    <Text style={styles.moreRoles}>+{m.roles.length - 2}</Text>
                  )}
                </View>
                {(m.phone || m.email) && (
                  <Text style={styles.contact} numberOfLines={1}>
                    {m.phone ?? m.email}
                  </Text>
                )}
              </View>
              <View style={styles.rightCol}>
                <Ionicons
                  name={m.isActive ? 'checkmark-circle' : 'pause-circle'}
                  size={18}
                  color={m.isActive ? theme.colors.success : theme.colors.inkLightMuted}
                />
                <Text style={styles.statusText}>{m.isActive ? 'Active' : 'Inactive'}</Text>
              </View>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.lg,
    padding: 16,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: '#FFFFFF' },
  headerSub: { fontSize: 12, color: theme.colors.sageLight, marginTop: 2 },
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
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 19, fontWeight: '800' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', flexShrink: 1 },
  activeDot: { width: 8, height: 8, borderRadius: 4 },
  roleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  roleChip: {
    backgroundColor: theme.colors.sageLight,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  roleChipText: { fontSize: 10, fontWeight: '700', color: theme.colors.primary },
  moreRoles: { fontSize: 11, color: theme.colors.inkLightMuted, fontWeight: '600' },
  contact: { fontSize: 12, color: theme.colors.inkLightMuted },
  rightCol: { alignItems: 'center', gap: 2 },
  statusText: { fontSize: 10, fontWeight: '700', color: theme.colors.inkLightMuted },
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 28,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', color: '#FFFFFF' },
  empty: { fontSize: 13, color: theme.colors.inkLightMuted, textAlign: 'center', lineHeight: 19 },
});
