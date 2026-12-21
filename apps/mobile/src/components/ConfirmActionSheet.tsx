import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { AppModal } from './AppModal';
import { theme } from '../theme/tokens';

interface ConfirmActionSheetProps {
  visible: boolean;
  title: string;
  summary: string;
  confirmLabel: string;
  destructive?: boolean;
  requireReason?: boolean;
  isPending?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

export function ConfirmActionSheet({
  visible,
  title,
  summary,
  confirmLabel,
  destructive = true,
  requireReason = true,
  isPending = false,
  onConfirm,
  onCancel,
}: ConfirmActionSheetProps) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (visible) {
      setReason('');
      setError('');
    }
  }, [visible]);

  const handlePressConfirm = () => {
    if (requireReason && reason.trim().length < 2) {
      setError('Please enter a reason (at least 2 characters).');
      return;
    }
    setError('');
    onConfirm(reason.trim());
  };

  return (
    <AppModal visible={visible} animationType="slide" onRequestClose={onCancel}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.summary}>{summary}</Text>

          {requireReason && (
            <View style={styles.field}>
              <Text style={styles.label}>Reason *</Text>
              <TextInput
                accessibilityLabel="Reason"
                value={reason}
                onChangeText={setReason}
                placeholder="Enter reason for audit log..."
                multiline
                style={styles.input}
              />
              {Boolean(error) && (
                <Text accessibilityRole="alert" style={styles.error}>
                  {error}
                </Text>
              )}
            </View>
          )}

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={isPending}
              onPress={onCancel}
              style={[styles.btn, styles.cancelBtn]}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: isPending }}
              disabled={isPending}
              onPress={handlePressConfirm}
              style={[
                styles.btn,
                destructive ? styles.dangerBtn : styles.primaryBtn,
                isPending && styles.disabledBtn,
              ]}
            >
              <Text style={styles.confirmText}>
                {isPending ? 'Processing...' : confirmLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  sheet: {
    backgroundColor: theme.colors.surface,
    borderTopLeftRadius: theme.radii.lg,
    borderTopRightRadius: theme.radii.lg,
    padding: 20,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: theme.colors.ink },
  summary: { fontSize: 14, color: theme.colors.inkMuted },
  field: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: theme.colors.inkMuted },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    padding: 10,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  error: { color: theme.colors.danger, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: {
    flex: 1,
    minHeight: theme.minTapTarget,
    borderRadius: theme.radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: { borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.cream },
  primaryBtn: { backgroundColor: theme.colors.primary },
  dangerBtn: { backgroundColor: theme.colors.danger },
  disabledBtn: { opacity: 0.5 },
  cancelText: { color: theme.colors.ink, fontWeight: '600' },
  confirmText: { color: '#FFFFFF', fontWeight: '700' },
});
