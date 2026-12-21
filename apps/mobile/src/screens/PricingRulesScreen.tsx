import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PriceRuleType } from '@romeo/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

const RULE_TYPES: PriceRuleType[] = [
  PriceRuleType.BASE,
  PriceRuleType.WEEKEND,
  PriceRuleType.SEASONAL,
  PriceRuleType.HOLIDAY,
];

export function PricingRulesScreen() {
  const { activeFarmhouse } = useAuth();
  const queryClient = useQueryClient();
  const fhId = activeFarmhouse?.id ?? '';

  const rulesQuery = useQuery({
    queryKey: ['mobile-price-rules', fhId],
    queryFn: () => mobileApi.listPriceRules(fhId).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  const [name, setName] = useState('');
  const [ruleType, setRuleType] = useState<PriceRuleType>(PriceRuleType.WEEKEND);
  const [amountInr, setAmountInr] = useState('12000');
  const [feedback, setFeedback] = useState('');

  const createMutation = useMutation({
    mutationFn: () =>
      mobileApi.createPriceRule(fhId, {
        name: name.trim(),
        ruleType,
        amountPaise: Math.max(100, (Number(amountInr) || 0) * 100),
        daysOfWeek: ruleType === PriceRuleType.WEEKEND ? [0, 6] : [],
        priority: ruleType === PriceRuleType.HOLIDAY ? 30 : ruleType === PriceRuleType.SEASONAL ? 20 : 10,
        isActive: true,
      }),
    onSuccess: () => {
      setName('');
      setFeedback('Price rule added.');
      void queryClient.invalidateQueries({ queryKey: ['mobile-price-rules', fhId] });
    },
    onError: (err: unknown) => {
      setFeedback(err instanceof MobileApiError ? err.message : 'Unable to add price rule.');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (ruleId: string) => mobileApi.deletePriceRule(fhId, ruleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['mobile-price-rules', fhId] });
    },
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Active Price Rules</Text>
        {rulesQuery.isLoading ? (
          <ActivityIndicator color={theme.colors.primary} />
        ) : (rulesQuery.data ?? []).length === 0 ? (
          <Text style={styles.muted}>No price rules configured yet.</Text>
        ) : (
          (rulesQuery.data ?? []).map((rule) => (
            <View key={rule.id} style={styles.ruleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.ruleName}>{rule.name}</Text>
                <Text style={styles.muted}>
                  {rule.ruleType} · Priority {rule.priority}
                </Text>
              </View>
              <Text style={styles.amount}>{formatInrFromPaise(rule.amountPaise)}</Text>
              {rule.ruleType !== 'BASE' && (
                <Pressable
                  onPress={() => deleteMutation.mutate(rule.id)}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteText}>Remove</Text>
                </Pressable>
              )}
            </View>
          ))
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>Add Price Rule</Text>
        <View style={styles.chips}>
          {RULE_TYPES.map((rt) => (
            <Pressable
              key={rt}
              onPress={() => setRuleType(rt)}
              style={[styles.chip, ruleType === rt && styles.chipActive]}
            >
              <Text style={[styles.chipText, ruleType === rt && styles.chipTextActive]}>{rt}</Text>
            </Pressable>
          ))}
        </View>

        <Text style={styles.label}>Rule Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholder="e.g. Monsoon Weekend Rate"
        />

        <Text style={styles.label}>Nightly Rate (INR)</Text>
        <TextInput
          value={amountInr}
          onChangeText={setAmountInr}
          keyboardType="number-pad"
          style={styles.input}
        />

        {Boolean(feedback) && <Text style={styles.feedback}>{feedback}</Text>}

        <Pressable
          disabled={createMutation.isPending || name.trim().length < 2}
          onPress={() => {
            setFeedback('');
            createMutation.mutate();
          }}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>
            {createMutation.isPending ? 'Adding...' : 'Add Price Rule'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16, gap: 14 },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    gap: 10,
  },
  title: { fontSize: 18, fontWeight: '700', color: theme.colors.primary },
  muted: { fontSize: 12, color: theme.colors.inkMuted },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.border,
  },
  ruleName: { fontSize: 15, fontWeight: '600', color: theme.colors.ink },
  amount: { fontSize: 14, fontWeight: '700', color: theme.colors.primary },
  deleteBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    justifyContent: 'center',
    borderRadius: theme.radii.sm,
    backgroundColor: theme.colors.dangerBg,
  },
  deleteText: { color: theme.colors.danger, fontSize: 12, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 38,
    paddingHorizontal: 12,
    justifyContent: 'center',
    borderRadius: 999,
    backgroundColor: theme.colors.sageLight,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  chipActive: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { fontSize: 12, fontWeight: '600', color: theme.colors.ink },
  chipTextActive: { color: theme.colors.primaryForeground },
  label: { fontSize: 12, fontWeight: '600', color: theme.colors.ink },
  input: {
    minHeight: theme.minTapTarget,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    backgroundColor: theme.colors.cream,
    color: theme.colors.ink,
    fontSize: 15,
  },
  feedback: { fontSize: 13, fontWeight: '600', color: theme.colors.primary },
  primaryBtn: {
    minHeight: 48,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: theme.colors.primaryForeground, fontWeight: '700', fontSize: 15 },
});
