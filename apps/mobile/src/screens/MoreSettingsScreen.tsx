import { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { VILLA_HERO_IMAGE } from '../theme/assets';
import { theme } from '../theme/tokens';

const VILLA_AVATAR = VILLA_HERO_IMAGE;

export function MoreSettingsScreen({
  onOpenBooking,
  onOpenMyFarmhouse,
  onOpenPricing,
  onOpenSettlements,
  onOpenCustomers,
  onOpenTeam,
  onOpenNotifications,
  onOpenMessages,
}: {
  onOpenBooking: (bookingId: string) => void;
  onOpenMyFarmhouse?: () => void;
  onOpenPricing?: () => void;
  onOpenSettlements?: () => void;
  onOpenCustomers?: () => void;
  onOpenTeam?: () => void;
  onOpenNotifications?: () => void;
  onOpenMessages?: () => void;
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
  const insets = useSafeAreaInsets();

  const [currPw, setCurrPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [showPwCard, setShowPwCard] = useState(false);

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
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 14 }]}
    >
      {/* Profile Header matching Mockup */}
      <View style={styles.profileRow}>
        <Image source={VILLA_AVATAR} style={styles.avatarImg} />
        <View style={{ flex: 1 }}>
          <Text style={styles.profileName}>Roamio Farmstay</Text>
          <Text style={styles.profileEmail}>{user?.email ?? user?.fullName ?? 'Admin'}</Text>
        </View>
      </View>

      {/* Dark Settings Menu Rows */}
      <View style={styles.menuGroup}>
        {onOpenMyFarmhouse && (
          <Pressable onPress={onOpenMyFarmhouse} style={styles.menuRow}>
            <Ionicons name="business-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Farmhouse Details</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenPricing && (
          <Pressable onPress={onOpenPricing} style={styles.menuRow}>
            <Ionicons name="pricetag-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Pricing Rules</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenSettlements && (
          <Pressable onPress={onOpenSettlements} style={styles.menuRow}>
            <Ionicons name="wallet-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Settlements</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenCustomers && (
          <Pressable onPress={onOpenCustomers} style={styles.menuRow}>
            <Ionicons name="people-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Customers</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenTeam && (
          <Pressable onPress={onOpenTeam} style={styles.menuRow}>
            <Ionicons name="id-card-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Team Members</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenNotifications && (
          <Pressable onPress={onOpenNotifications} style={styles.menuRow}>
            <Ionicons name="notifications-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Notifications</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        {onOpenMessages && (
          <Pressable onPress={onOpenMessages} style={styles.menuRow}>
            <Ionicons name="chatbubbles-outline" size={18} color={theme.colors.goldAccent} />
            <Text style={styles.menuLabel}>Messages</Text>
            <Ionicons name="chevron-forward" size={18} color={theme.colors.inkLightMuted} />
          </Pressable>
        )}

        <View style={styles.menuRow}>
          <Ionicons name="finger-print-outline" size={18} color={theme.colors.goldAccent} />
          <Text style={styles.menuLabel}>Biometric Unlock</Text>
          <Switch
            trackColor={{ false: '#294233', true: theme.colors.goldAccent }}
            thumbColor="#FFFFFF"
            value={biometricEnabled}
            onValueChange={(val) => void setBiometricEnabled(val)}
          />
        </View>

        <Pressable onPress={() => setShowPwCard((v) => !v)} style={styles.menuRow}>
          <Ionicons name="lock-closed-outline" size={18} color={theme.colors.goldAccent} />
          <Text style={styles.menuLabel}>Change Password</Text>
          <Ionicons
            name={showPwCard ? 'chevron-down' : 'chevron-forward'}
            size={18}
            color={theme.colors.inkLightMuted}
          />
        </Pressable>

        <Pressable onPress={() => void Linking.openURL(webAdminUrl)} style={styles.menuRow}>
          <Ionicons name="globe-outline" size={18} color={theme.colors.goldAccent} />
          <Text style={styles.menuLabel}>
            Open Web Panel ({sessionsQuery.data?.length ?? 0} sessions)
          </Text>
          <Ionicons name="open-outline" size={16} color={theme.colors.inkLightMuted} />
        </Pressable>
      </View>

      {showPwCard && (
        <View style={styles.darkCard}>
          <Text style={styles.sectionTitle}>Update Password</Text>
          <TextInput
            secureTextEntry
            placeholder="Current password"
            placeholderTextColor={theme.colors.inkLightMuted}
            value={currPw}
            onChangeText={setCurrPw}
            style={styles.input}
          />
          <TextInput
            secureTextEntry
            placeholder="New strong password"
            placeholderTextColor={theme.colors.inkLightMuted}
            value={newPw}
            onChangeText={setNewPw}
            style={styles.input}
          />
          {Boolean(pwMsg) && <Text style={styles.muted}>{pwMsg}</Text>}
          <Pressable onPress={() => void handleChangePw()} style={styles.secondaryBtn}>
            <Text style={styles.secondaryText}>Save New Password</Text>
          </Pressable>
        </View>
      )}

      {farmhouses.length > 1 && (
        <View style={styles.darkCard}>
          <Text style={styles.sectionTitle}>Switch Farmhouse</Text>
          {farmhouses.map((fh) => (
            <Pressable
              key={fh.id}
              onPress={() => setActiveFarmhouseId(fh.id)}
              style={[
                styles.fhRow,
                fh.id === activeFarmhouse?.id && { borderColor: theme.colors.goldAccent },
              ]}
            >
              <Text style={styles.menuLabel}>{fh.name}</Text>
              {fh.id === activeFarmhouse?.id && (
                <Ionicons name="checkmark-circle" size={18} color={theme.colors.goldAccent} />
              )}
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.darkCard}>
        <Text style={styles.sectionTitle}>Recent Notifications</Text>
        {(notifQuery.data ?? []).length === 0 ? (
          <Text style={styles.muted}>No recent alerts.</Text>
        ) : (
          (notifQuery.data ?? []).slice(0, 4).map((n) => (
            <Pressable
              key={n.id}
              onPress={() => {
                if (n.bookingId) onOpenBooking(n.bookingId);
              }}
              style={styles.notifRow}
            >
              <Text style={styles.notifText}>{n.template.replace(/_/g, ' ')}</Text>
              <Text style={styles.muted}>{n.status}</Text>
            </Pressable>
          ))
        )}
      </View>

      <Pressable onPress={() => void logout()} style={styles.goldLogoutBtn}>
        <Text style={styles.goldLogoutText}>Logout</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.darkBg },
  content: { padding: 16, gap: 14, paddingBottom: 32 },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
  },
  avatarImg: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: theme.colors.goldAccent,
  },
  profileName: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  profileEmail: { fontSize: 13, color: theme.colors.inkLightMuted, marginTop: 2 },
  menuGroup: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    overflow: 'hidden',
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
  },
  menuLabel: { flex: 1, fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  darkCard: {
    backgroundColor: theme.colors.darkCard,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF' },
  muted: { fontSize: 12, color: theme.colors.inkLightMuted },
  input: {
    minHeight: theme.minTapTarget,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    backgroundColor: theme.colors.darkBg,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    minHeight: 44,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 14, fontWeight: '700', color: theme.colors.goldAccent },
  fhRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: theme.radii.sm,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    backgroundColor: theme.colors.darkBg,
  },
  notifRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
  },
  notifText: { fontSize: 13, color: '#FFFFFF', fontWeight: '500' },
  goldLogoutBtn: {
    minHeight: 50,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  goldLogoutText: { fontSize: 15, fontWeight: '700', color: theme.colors.darkBg },
});
