import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { mobileApi } from '../lib/apiClient';
import { theme } from '../theme/tokens';

export function NotificationBell({ onPress }: { onPress: () => void }) {
  const query = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => mobileApi.listNotifications().then((r) => r.data),
    staleTime: 30_000,
  });

  const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
  const recentCount = (query.data ?? []).filter(
    (n) => new Date(n.createdAt).getTime() > dayAgo && n.status !== 'FAILED'
  ).length;

  return (
    <Pressable onPress={onPress} style={styles.bell} hitSlop={10} accessibilityLabel="Notifications">
      <Ionicons name="notifications-outline" size={22} color={theme.colors.primary} />
      {recentCount > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{recentCount > 9 ? '9+' : recentCount}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bell: { padding: 8, marginRight: 4 },
  badge: {
    position: 'absolute',
    top: 2,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: theme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
});
