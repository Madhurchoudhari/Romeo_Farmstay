import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/AuthContext';
import { MobileApiError, mobileApi } from '../lib/apiClient';
import { theme } from '../theme/tokens';

export function MyFarmhouseScreen() {
  const { activeFarmhouse } = useAuth();
  const queryClient = useQueryClient();
  const fhId = activeFarmhouse?.id ?? '';

  const detailQuery = useQuery({
    queryKey: ['mobile-farmhouse-detail', fhId],
    queryFn: () => mobileApi.getFarmhouseDetail(fhId).then((r) => r.data),
    enabled: Boolean(fhId),
  });

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [city, setCity] = useState('');
  const [maxGuests, setMaxGuests] = useState('8');
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    const fh = detailQuery.data;
    if (fh) {
      setName(fh.name);
      setDescription(fh.description ?? '');
      setCity(fh.city ?? '');
      setMaxGuests(String(fh.maxGuests));
    }
  }, [detailQuery.data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      mobileApi.updateFarmhouse(fhId, {
        name: name.trim(),
        description: description.trim() || undefined,
        city: city.trim() || undefined,
        maxGuests: Math.max(1, Number(maxGuests) || 1),
      }),
    onSuccess: () => {
      setFeedback('Farmhouse profile updated.');
      void queryClient.invalidateQueries({ queryKey: ['mobile-farmhouse-detail', fhId] });
      void queryClient.invalidateQueries({ queryKey: ['mobile-dashboard', fhId] });
    },
    onError: (err: unknown) => {
      setFeedback(err instanceof MobileApiError ? err.message : 'Unable to save changes.');
    },
  });

  if (detailQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.card}>
        <Text style={styles.title}>Property Profile</Text>
        <Text style={styles.sub}>
          Mode: {detailQuery.data?.bookingMode ?? 'INSTANT'} · Check-in{' '}
          {detailQuery.data?.checkInTime ?? '14:00'} / Check-out{' '}
          {detailQuery.data?.checkOutTime ?? '11:00'}
        </Text>

        <Text style={styles.label}>Farmhouse Name</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholder="Farmhouse name"
        />

        <Text style={styles.label}>City / Location</Text>
        <TextInput
          value={city}
          onChangeText={setCity}
          style={styles.input}
          placeholder="Lonavala, Karjat..."
        />

        <Text style={styles.label}>Max Guests</Text>
        <TextInput
          value={maxGuests}
          onChangeText={setMaxGuests}
          keyboardType="number-pad"
          style={styles.input}
        />

        <Text style={styles.label}>Description</Text>
        <TextInput
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          style={[styles.input, styles.textArea]}
          placeholder="Describe the property, pool, lawns, and house vibe"
        />

        {Boolean(feedback) && <Text style={styles.feedback}>{feedback}</Text>}

        <Pressable
          accessibilityRole="button"
          disabled={saveMutation.isPending}
          onPress={() => {
            setFeedback('');
            saveMutation.mutate();
          }}
          style={styles.saveBtn}
        >
          <Text style={styles.saveBtnText}>
            {saveMutation.isPending ? 'Saving...' : 'Save Changes'}
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.colors.cream },
  content: { padding: 16 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.colors.cream },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.radii.lg,
    borderWidth: 1,
    borderColor: theme.colors.border,
    padding: 16,
    gap: 8,
  },
  title: { fontSize: 20, fontWeight: '700', color: theme.colors.primary },
  sub: { fontSize: 12, color: theme.colors.inkMuted, marginBottom: 6 },
  label: { fontSize: 12, fontWeight: '600', color: theme.colors.ink, marginTop: 4 },
  input: {
    minHeight: theme.minTapTarget,
    borderWidth: 1,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: theme.colors.cream,
    color: theme.colors.ink,
    fontSize: 15,
  },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  feedback: { fontSize: 13, fontWeight: '600', color: theme.colors.primary, marginTop: 4 },
  saveBtn: {
    minHeight: 48,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  saveBtnText: { color: theme.colors.primaryForeground, fontWeight: '700', fontSize: 15 },
});
