import { useState } from 'react';
import { Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError } from '../lib/apiClient';
import { theme } from '../theme/tokens';

export function LoginScreen() {
  const { login, isLockedByBiometrics, unlockWithBiometrics } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
      <SafeAreaView style={styles.container}>
        <View style={styles.card}>
          <Text style={styles.brand}>Romeo Farmstay</Text>
          <Text style={styles.subtitle}>Unlock your admin session</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => void unlockWithBiometrics()}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Unlock with Biometrics</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.brand}>Romeo Farmstay</Text>
        <Text style={styles.subtitle}>Farmhouse Admin Mobile</Text>

        {Boolean(error) && (
          <Text accessibilityRole="alert" style={styles.error}>
            {error}
          </Text>
        )}

        <Text style={styles.label}>Email</Text>
        <TextInput
          accessibilityLabel="Email"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
          placeholder="admin.valley@romeofarmstay.local"
          style={styles.input}
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          accessibilityLabel="Password"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          style={styles.input}
        />

        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => void handleLogin()}
          style={[styles.button, busy && { opacity: 0.5 }]}
        >
          <Text style={styles.buttonText}>{busy ? 'Signing in...' : 'Sign In'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.cream,
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 24,
    gap: 10,
  },
  brand: {
    fontSize: 26,
    fontWeight: '700',
    color: theme.colors.primary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: theme.colors.inkMuted,
    textAlign: 'center',
    marginBottom: 8,
  },
  label: { fontSize: 12, fontWeight: '600', color: theme.colors.inkMuted },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
    fontSize: 15,
    color: theme.colors.ink,
  },
  error: {
    backgroundColor: theme.colors.dangerBg,
    color: theme.colors.danger,
    padding: 10,
    borderRadius: theme.radii.sm,
    fontSize: 13,
  },
  button: {
    marginTop: 8,
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
