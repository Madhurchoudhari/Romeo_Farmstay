import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError } from '../lib/apiClient';
import { theme } from '../theme/tokens';

export function LoginScreen() {
  const { login, isLockedByBiometrics, unlockWithBiometrics } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLogin = async () => {
    setError('');
    if (!email.trim() || password.length < 8) {
      setError('Enter your admin email and password.');
      return;
    }
    setBusy(true);
    try {
      await login({ email: email.trim().toLowerCase(), password });
    } catch (err) {
      setError(err instanceof MobileApiError ? err.message : 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  };

  if (isLockedByBiometrics) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.centerWrap}>
          <View style={styles.emblem}>
            <Ionicons name="finger-print-outline" size={34} color={theme.colors.goldAccent} />
          </View>
          <Text style={styles.title}>Session Locked</Text>
          <Text style={styles.subtitle}>Unlock Roamio Farmstay with biometrics</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void unlockWithBiometrics()}
            style={styles.goldBtn}
          >
            <Text style={styles.goldBtnText}>Unlock with Biometrics</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.brandHeader}>
            <View style={styles.emblem}>
              <Ionicons name="home-outline" size={28} color={theme.colors.goldAccent} />
            </View>
            <Text style={styles.brandName}>Roamio Farmstay</Text>
          </View>

          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Login to manage your farmstay</Text>

          {Boolean(error) && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={16} color="#FCA5A5" />
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            </View>
          )}

          <View style={styles.form}>
            <View style={styles.inputRow}>
              <Ionicons name="mail-outline" size={18} color={theme.colors.inkLightMuted} />
              <TextInput
                accessibilityLabel="Email"
                autoCapitalize="none"
                keyboardType="email-address"
                placeholder="Email Address"
                placeholderTextColor={theme.colors.inkLightMuted}
                value={email}
                onChangeText={setEmail}
                style={styles.input}
              />
            </View>

            <View style={styles.inputRow}>
              <Ionicons name="lock-closed-outline" size={18} color={theme.colors.inkLightMuted} />
              <TextInput
                accessibilityLabel="Password"
                secureTextEntry={!showPassword}
                placeholder="Password"
                placeholderTextColor={theme.colors.inkLightMuted}
                value={password}
                onChangeText={setPassword}
                style={styles.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Toggle password visibility"
                onPress={() => setShowPassword((v) => !v)}
                style={styles.eyeBtn}
              >
                <Ionicons
                  name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={theme.colors.inkLightMuted}
                />
              </Pressable>
            </View>

            <View style={styles.metaRow}>
              <Pressable
                onPress={() => setRememberMe((v) => !v)}
                style={styles.rememberRow}
              >
                <Ionicons
                  name={rememberMe ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={rememberMe ? theme.colors.goldAccent : theme.colors.inkLightMuted}
                />
                <Text style={styles.rememberText}>Remember Me</Text>
              </Pressable>
              <Text style={styles.forgotText}>Contact Owner for Reset</Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Sign In"
              disabled={busy}
              onPress={() => void handleLogin()}
              style={[styles.goldBtn, busy && { opacity: 0.65 }]}
            >
              <Text style={styles.goldBtnText}>{busy ? 'Signing in...' : 'Login'}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.colors.darkBg },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 24 },
  centerWrap: { flex: 1, justifyContent: 'center', padding: 24, alignItems: 'center' },
  brandHeader: { alignItems: 'center', marginBottom: 22 },
  emblem: {
    width: 60,
    height: 60,
    borderRadius: 18,
    backgroundColor: theme.colors.darkCard,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  brandName: { fontSize: 16, fontWeight: '700', color: theme.colors.goldAccent, letterSpacing: 1 },
  title: { fontSize: 28, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' },
  subtitle: {
    fontSize: 13,
    color: theme.colors.inkLightMuted,
    textAlign: 'center',
    marginTop: 6,
    marginBottom: 24,
  },
  form: { gap: 14 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 52,
    backgroundColor: theme.colors.darkCard,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: theme.radii.md,
    paddingHorizontal: 14,
    gap: 10,
  },
  input: { flex: 1, fontSize: 15, color: '#FFFFFF', paddingVertical: 12 },
  eyeBtn: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  rememberRow: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  rememberText: { fontSize: 12, color: theme.colors.inkLightMuted },
  forgotText: { fontSize: 12, color: theme.colors.goldAccent },
  goldBtn: {
    marginTop: 10,
    minHeight: 52,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.goldAccent,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  goldBtnText: { fontSize: 16, fontWeight: '700', color: theme.colors.darkBg },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(217, 75, 75, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(252, 165, 165, 0.35)',
    borderRadius: theme.radii.sm,
    padding: 10,
    marginBottom: 12,
  },
  error: { flex: 1, color: '#FCA5A5', fontSize: 13, fontWeight: '600' },
});
