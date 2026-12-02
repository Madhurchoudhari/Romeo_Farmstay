import { StyleSheet, Text, View } from 'react-native';
import type { BookingState, PaymentState } from '@romeo/shared';
import { BOOKING_STATE_MAP, PAYMENT_STATE_MAP } from '../lib/statusMaps';

export function BookingStatusChip({ state }: { state: BookingState }) {
  const info = BOOKING_STATE_MAP[state];
  return (
    <View style={[styles.chip, { backgroundColor: info.bg }]}>
      <Text style={[styles.label, { color: info.text }]}>{info.label}</Text>
    </View>
  );
}

export function PaymentStatusChip({ state }: { state: PaymentState }) {
  const info = PAYMENT_STATE_MAP[state];
  return (
    <View style={[styles.chip, { backgroundColor: info.bg }]}>
      <Text style={[styles.label, { color: info.text }]}>{info.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
});
