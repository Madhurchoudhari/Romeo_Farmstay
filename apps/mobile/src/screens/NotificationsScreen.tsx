import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { mobileApi, type NotificationItem } from '../lib/apiClient';
import { theme } from '../theme/tokens';

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function statusColor(status: string): string {
  switch (status) {
    case 'DELIVERED':
    case 'READ':
    case 'SENT':
      return theme.colors.success;
    case 'FAILED':
    case 'DEAD':
      return theme.colors.danger;
    case 'PENDING':
      return '#B45309';
    default:
      return theme.colors.inkLightMuted;
  }
}

function notificationTarget(n: NotificationItem): 'booking' | 'chat' | null {
  const payload = n.payload as { conversationId?: string; bookingId?: string };
  if (n.bookingId || payload.bookingId) return 'booking';
  if (payload.conversationId || n.template === 'CHAT_MESSAGE') return 'chat';
  return null;
}

function notificationTitle(n: NotificationItem): string {
  const payload = n.payload as { senderName?: string; title?: string };
  if (n.template === 'CHAT_MESSAGE' && payload.senderName) {
    return payload.senderName;
  }
  return n.template.replace(/_/g, ' ');
}

function notificationPreview(n: NotificationItem): string | null {
  const payload = n.payload as { body?: string };
  return typeof payload.body === 'string' && payload.body ? payload.body : null;
}

export function NotificationsScreen({
  onOpenBooking,
  onOpenMessages,
}: {
  onOpenBooking: (bookingId: string) => void;
  onOpenMessages?: () => void;
}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => mobileApi.listNotifications().then((r) => r.data),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => mobileApi.markNotificationRead(id),
    onSuccess: (_d, id) => {
      queryClient.setQueryData<NotificationItem[]>(['mobile-notifications'], (old) =>
        old?.filter((n) => n.id !== id)
      );
    },
  });

  const handlePress = (n: NotificationItem) => {
    const target = notificationTarget(n);
    if (target === 'booking') {
      const bookingId = n.bookingId ?? (n.payload as { bookingId?: string }).bookingId;
      if (bookingId) onOpenBooking(bookingId);
    } else if (target === 'chat') {
      onOpenMessages?.();
    } else {
      return;
    }
    markRead.mutate(n.id);
  };

  const items = query.data ?? [];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {items.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons name="notifications-off-outline" size={30} color={theme.colors.sage} />
          </View>
          <Text style={styles.emptyTitle}>All caught up</Text>
          <Text style={styles.empty}>Booking alerts and chat messages will appear here.</Text>
        </View>
      ) : (
        items.map((n: NotificationItem) => {
          const target = notificationTarget(n);
          const preview = notificationPreview(n);
          const isChat = n.template === 'CHAT_MESSAGE';
          return (
            <Pressable
              key={n.id}
              disabled={!target}
              onPress={() => handlePress(n)}
              style={styles.card}
            >
              <View style={styles.iconWrap}>
                <Ionicons
                  name={isChat ? 'chatbubble-ellipses-outline' : 'mail-outline'}
                  size={18}
                  color={theme.colors.goldAccent}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{notificationTitle(n)}</Text>
                {preview ? <Text style={styles.preview} numberOfLines={1}>{preview}</Text> : null}
                <Text style={styles.sub}>
                  {n.channel} · {timeAgo(n.createdAt)}
                </Text>
              </View>
              <View style={[styles.statusChip, { borderColor: statusColor(n.status) }]}>
                <Text style={[styles.statusText, { color: statusColor(n.status) }]}>
                  {n.status}
                </Text>
              </View>
              {target ? (
                <Ionicons name="chevron-forward" size={16} color={theme.colors.inkLightMuted} />
              ) : null}
            </Pressable>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  content: { padding: 16, gap: 10, paddingBottom: 32 },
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
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: theme.colors.sageLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', textTransform: 'capitalize' },
  preview: { fontSize: 12, color: '#C9D6CE', marginTop: 2 },
  sub: { fontSize: 12, color: theme.colors.inkLightMuted, marginTop: 2 },
  statusChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  statusText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  emptyCard: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 32,
    marginTop: 40,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: theme.colors.sageLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: '#FFFFFF' },
  empty: { fontSize: 13, color: theme.colors.inkLightMuted, textAlign: 'center' },
});
