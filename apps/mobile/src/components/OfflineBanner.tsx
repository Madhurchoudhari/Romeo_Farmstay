import { StyleSheet, Text, View } from 'react-native';

export function OfflineBanner({
  isOffline,
  lastUpdated,
}: {
  isOffline: boolean;
  lastUpdated?: string;
}) {
  if (!isOffline) return null;
  return (
    <View accessibilityRole="alert" style={styles.banner}>
      <Text style={styles.text}>
        Offline — showing cached data{lastUpdated ? ` (last updated ${lastUpdated})` : ''}. Actions
        are disabled until reconnected.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 12,
  },
  text: {
    color: '#92400E',
    fontSize: 12,
    fontWeight: '600',
  },
});
