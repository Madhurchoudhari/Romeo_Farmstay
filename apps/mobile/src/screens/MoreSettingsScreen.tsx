import { useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { theme } from '../theme/tokens';

export function MoreSettingsScreen({
  onOpenBooking,
}: {
  onOpenBooking: (bookingId: string) => void;
}) {
  const {
    user,
    farmhouses,
    activeFarmhouse,
    setActiveFarmhouseId,
    biometricEnabled,
    setBiometricEnabled,
    logout,
  } = useAuth();

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  const notifQuery = useQuery({
    queryKey: ['mobile-notifications'],
    queryFn: () => mobileApi.listNotifications().then((r) => r.data),
  });

  const sessionsQuery = useQuery({
    queryKey: ['mobile-sessions'],
    queryFn: () => mobileApi.listSessions().then((r) => r.data),
  });

  const handleChangePw = async () => {
    setPwMsg('');
    try {
      await mobileApi.changePassword({ currentPassword: currPw, newPassword: newPw });
      setCurrPw('');
      setNewPw('');
      setPwMsg('Password updated.');
    } catch (err) {
      setPwMsg(err instanceof MobileApiError ? err.message : 'Unable to update password.');
    }
  };

  const webAdminUrl: string =
    (process.env.EXPO_PUBLIC_ADMIN_WEB_URL as string | undefined) ?? 'http://localhost:5188';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>{user?.fullName}</Text>
        <Text style={styles.muted}>{user?.email}</Text>
      </View>

      {farmhouses.length > 1 && (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Switch Farmhouse</Text>
          {farmhouses.map((fh) => (
            <Pressable
              key={fh.id}
              onPress={() => setActiveFarmhouseId(fh.id)}
              style={[
                styles.fhRow,
                fh.id === activeFarmhouse?.id && { borderColor: theme.colors.primary, borderWidth: 2 },
              ]}
            >
              <Text style={styles.text}>{fh.name}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.sectionTitle}>Biometric Unlock</Text>
          <Switch
            value={biometricEnabled}
            onValueChange={(val) => void setBiometricEnabled(val)}
          />
        </View>
        <Text style={styles.muted}>Require Face ID / Fingerprint when reopening the app.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Notifications Inbox</Text>
        {(notifQuery.data ?? []).slice(0, 5).map((n) => (
          <Pressable
            key={n.id}
            onPress={() => {
              if (n.bookingId) onOpenBooking(n.bookingId);
            }}
            style={styles.notifRow}
          >
            <Text style={styles.text}>{n.template.replace(/_/g, ' ')}</Text>
            <Text style={styles.muted}>{n.status}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Change Password</Text>
        <TextInput
          secureTextEntry
          placeholder="Current password"
          value={currPw}
          onChangeText={setCurrPw}
          style={styles.input}
        />
        <TextInput
          secureTextEntry
          placeholder="New password"
          value={newPw}
          onChangeText={setNewPw}
          style={styles.input}
        />
        {Boolean(pwMsg) && <Text style={styles.muted}>{pwMsg}</Text>}
        <Pressable onPress={() => void handleChangePw()} style={styles.secondaryBtn}>
          <Text style={styles.text}>Update Password</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Active Sessions ({sessionsQuery.data?.length ?? 0})</Text>
        <Pressable
          onPress={() => void Linking.openURL(webAdminUrl)}
          style={styles.secondaryBtn}
        >
          <Text style={styles.text}>Open Web Panel (Reports &amp; Bulk Pricing)</Text>
        </Pressable>
        <Text style={styles.muted}>App Version: 0.1.0</Text>
      </View>

      <Pressable onPress={() => void logout()} style={styles.logoutBtn}>
        <Text style={styles.logoutText}>Sign Out</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16, gap: 12 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    gap: 8,
  },
  title: { fontSize: 18, fontWeight: '700', color: theme.colors.primary },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: theme.colors.ink },
  text: { fontSize: 14, color: theme.colors.ink, fontWeight: '600' },
  muted: { fontSize: 12, color: theme.colors.inkMuted },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fhRow: {
    padding: 12,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  notifRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
  },
  secondaryBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.border,
    backgroundColor: theme.colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtn: {
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  logoutText: { color: '#FFFFFF', fontWeight: '700' },
});
