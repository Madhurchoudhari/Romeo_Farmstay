import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppModal } from './AppModal';
import { MobileApiError, mobileApi, type MobileDayUseSlot } from '../lib/apiClient';
import { formatInrFromPaise } from '../lib/format';
import { theme } from '../theme/tokens';

type BookingKind = 'stay' | 'dayuse';

export function ManualBookingModal({
  visible,
  farmhouseId,
  onClose,
}: {
  visible: boolean;
  farmhouseId: string;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<BookingKind>('stay');
  const [guestName, setGuestName] = useState('');
  const [phone, setPhone] = useState('');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [slotDate, setSlotDate] = useState('');
  const [slotId, setSlotId] = useState<string | null>(null);
  const [guests, setGuests] = useState('2');
  const [amount, setAmount] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [dateTarget, setDateTarget] = useState<'checkIn' | 'checkOut' | 'slot' | null>(null);

  const slotsQuery = useQuery({
    queryKey: ['mobile-dayuse-slots', farmhouseId],
    queryFn: () => mobileApi.listDayUseSlots(farmhouseId).then((r) => r.data),
    enabled: visible && Boolean(farmhouseId),
  });
  const slots: MobileDayUseSlot[] = (slotsQuery.data ?? []).filter((s) => s.isActive);

  const reset = () => {
    setKind('stay');
    setGuestName('');
    setPhone('');
    setCheckIn('');
    setCheckOut('');
    setSlotDate('');
    setSlotId(null);
    setGuests('2');
    setAmount('');
    setErrorMsg('');
    setDateTarget(null);
  };

  const mut = useMutation({
    mutationFn: () => {
      const base = {
        farmhouseId,
        customerName: guestName.trim(),
        customerPhone: phone.trim() || undefined,
        guestCount: Math.max(1, parseInt(guests, 10) || 1),
        amountRupees: amount.trim() ? Number(amount) : undefined,
      };
      if (kind === 'dayuse') {
        if (!slotId || !slotDate.trim()) throw new Error('Pick a slot and date.');
        return mobileApi.createManualBooking({
          ...base,
          slotUsages: [{ slotId, date: slotDate.trim() }],
        });
      }
      if (!checkIn.trim() || !checkOut.trim()) throw new Error('Enter check-in and check-out dates.');
      return mobileApi.createManualBooking({
        ...base,
        checkIn: checkIn.trim(),
        checkOut: checkOut.trim(),
      });
    },
    onSuccess: async () => {
      reset();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['mobile-bookings'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-calendar'] }),
        queryClient.invalidateQueries({ queryKey: ['mobile-dashboard'] }),
      ]);
      onClose();
    },
    onError: (err) => {
      setErrorMsg(
        err instanceof MobileApiError || err instanceof Error ? err.message : 'Unable to create booking.'
      );
    },
  });

  const selectedSlot = slots.find((s) => s.id === slotId);

  return (
    <AppModal visible={visible} onRequestClose={onClose} animationType="slide">
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <View>
              <Text style={styles.sheetTitle}>Walk-in Booking</Text>
              <Text style={styles.sheetSub}>Offline guest · marks dates as booked</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} hitSlop={8}>
              <Ionicons name="close" size={22} color="#FFFFFF" />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
            {/* Type toggle */}
            <View style={styles.toggleRow}>
              {(
                [
                  { key: 'stay', label: 'Night Stay', icon: 'moon-outline' },
                  { key: 'dayuse', label: 'Day-Use Slot', icon: 'sunny-outline' },
                ] as const
              ).map((t) => (
                <Pressable
                  key={t.key}
                  onPress={() => setKind(t.key)}
                  style={[styles.toggleBtn, kind === t.key && styles.toggleBtnActive]}
                >
                  <Ionicons
                    name={t.icon}
                    size={15}
                    color={kind === t.key ? theme.colors.darkBg : theme.colors.goldAccent}
                  />
                  <Text style={[styles.toggleText, kind === t.key && styles.toggleTextActive]}>
                    {t.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <TextInput
              placeholder="Guest name *"
              placeholderTextColor={theme.colors.inkLightMuted}
              value={guestName}
              onChangeText={setGuestName}
              style={styles.input}
            />
            <TextInput
              placeholder="Phone (optional)"
              placeholderTextColor={theme.colors.inkLightMuted}
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              style={styles.input}
            />

            {kind === 'stay' ? (
              <>
                <DateField
                  label="Check-in"
                  value={checkIn}
                  onPress={() => setDateTarget('checkIn')}
                />
                <DateField
                  label="Check-out"
                  value={checkOut}
                  onPress={() => setDateTarget('checkOut')}
                />
              </>
            ) : (
              <>
                <DateField
                  label="Slot date"
                  value={slotDate}
                  onPress={() => setDateTarget('slot')}
                />
                {slots.length === 0 ? (
                  <Text style={styles.muted}>
                    {slotsQuery.isLoading
                      ? 'Loading slots…'
                      : 'No active day-use slots configured for this farmhouse.'}
                  </Text>
                ) : (
                  <View style={styles.slotWrap}>
                    {slots.map((s) => (
                      <Pressable
                        key={s.id}
                        onPress={() => setSlotId(s.id)}
                        style={[styles.slotChip, slotId === s.id && styles.slotChipActive]}
                      >
                        <Text
                          style={[
                            styles.slotText,
                            slotId === s.id && styles.slotTextActive,
                          ]}
                        >
                          {s.name} · {s.startTime}–{s.endTime} ·{' '}
                          {formatInrFromPaise(s.pricePaise)}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </>
            )}

            <View style={styles.twoCol}>
              <TextInput
                placeholder="Guests"
                placeholderTextColor={theme.colors.inkLightMuted}
                value={guests}
                onChangeText={setGuests}
                keyboardType="number-pad"
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                placeholder="Amount ₹ (collected)"
                placeholderTextColor={theme.colors.inkLightMuted}
                value={amount}
                onChangeText={setAmount}
                keyboardType="decimal-pad"
                style={[styles.input, { flex: 1 }]}
              />
            </View>
            {selectedSlot && kind === 'dayuse' && (
              <Text style={styles.muted}>
                Slot price: {formatInrFromPaise(selectedSlot.pricePaise)} — amount field is what
                you collected.
              </Text>
            )}

            {Boolean(errorMsg) && (
              <Text accessibilityRole="alert" style={styles.error}>
                {errorMsg}
              </Text>
            )}

            <Pressable
              disabled={mut.isPending || !guestName.trim()}
              onPress={() => mut.mutate()}
              style={[styles.primaryBtn, (mut.isPending || !guestName.trim()) && { opacity: 0.5 }]}
            >
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.btnText}>
                {mut.isPending ? 'Creating…' : 'Create Booking'}
              </Text>
            </Pressable>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>

      <DatePickerSheet
        visible={dateTarget !== null}
        title={
          dateTarget === 'checkIn'
            ? 'Select check-in'
            : dateTarget === 'checkOut'
              ? 'Select check-out'
              : 'Select slot date'
        }
        value={
          dateTarget === 'checkIn'
            ? checkIn
            : dateTarget === 'checkOut'
              ? checkOut
              : slotDate
        }
        minDate={
          dateTarget === 'checkOut' && toDate(checkIn)
            ? (() => {
                const d = toDate(checkIn)!;
                d.setDate(d.getDate() + 1);
                return d;
              })()
            : undefined
        }
        onSelect={(iso) => {
          if (dateTarget === 'checkIn') setCheckIn(iso);
          else if (dateTarget === 'checkOut') setCheckOut(iso);
          else setSlotDate(iso);
          setDateTarget(null);
        }}
        onClose={() => setDateTarget(null)}
      />
    </AppModal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: theme.colors.darkCard,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '92%',
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.darkBorder,
  },
  sheetTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  sheetSub: { fontSize: 12, color: theme.colors.inkLightMuted, marginTop: 2 },
  closeBtn: { padding: 6 },
  form: { padding: 18, gap: 12, paddingBottom: 36 },
  toggleRow: { flexDirection: 'row', gap: 10 },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 44,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    backgroundColor: theme.colors.darkBg,
  },
  toggleBtnActive: { backgroundColor: theme.colors.goldAccent, borderColor: theme.colors.goldAccent },
  toggleText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
  toggleTextActive: { color: theme.colors.darkBg },
  input: {
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
    backgroundColor: theme.colors.darkBg,
    color: '#FFFFFF',
  },
  twoCol: { flexDirection: 'row', gap: 10 },
  slotWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slotChip: {
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: theme.colors.darkBg,
  },
  slotChipActive: { backgroundColor: theme.colors.goldAccent, borderColor: theme.colors.goldAccent },
  slotText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  slotTextActive: { color: theme.colors.darkBg },
  muted: { fontSize: 12, color: theme.colors.inkLightMuted },
  error: {
    color: '#FCA5A5',
    backgroundColor: 'rgba(217,75,75,0.15)',
    padding: 10,
    borderRadius: 8,
    fontSize: 13,
  },
  primaryBtn: {
    minHeight: 50,
    borderRadius: theme.radii.md,
    backgroundColor: theme.colors.goldAccent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  btnText: { color: theme.colors.darkBg, fontWeight: '800', fontSize: 15 },
  dateField: {
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: theme.radii.sm,
    paddingHorizontal: 12,
    minHeight: theme.minTapTarget,
    backgroundColor: theme.colors.darkBg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dateLabel: { fontSize: 10, fontWeight: '700', color: theme.colors.inkLightMuted, textTransform: 'uppercase', letterSpacing: 0.5 },
  dateValue: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginTop: 2 },
  pickerBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  pickerCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: theme.colors.darkCard,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    padding: 16,
  },
  pickerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  pickerTitle: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: theme.colors.darkBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthLabel: { fontSize: 15, fontWeight: '800', color: '#FFFFFF' },
  weekRow: { flexDirection: 'row', marginBottom: 4 },
  weekText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.inkLightMuted,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '14.28%', aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dayCell: { borderRadius: 10 },
  dayText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  daySelected: { backgroundColor: theme.colors.goldAccent },
  dayTextSelected: { color: theme.colors.darkBg, fontWeight: '800' },
  manualRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  manualInput: {
    flex: 1,
    borderWidth: 1,
    borderColor: theme.colors.darkBorder,
    borderRadius: 10,
    backgroundColor: theme.colors.darkBg,
    color: '#FFFFFF',
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    fontWeight: '600',
  },
  manualBtn: {
    backgroundColor: theme.colors.goldAccent,
    borderRadius: 10,
    paddingHorizontal: 16,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualBtnText: { color: theme.colors.darkBg, fontWeight: '800', fontSize: 13 },
  manualError: { fontSize: 11, color: '#FCA5A5', marginBottom: 6 },
});

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toDate(iso: string): Date | undefined {
  const s = iso.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(s);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  return undefined;
}

function formatDisplay(iso: string): string {
  const d = toDate(iso);
  if (!d) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${d.getFullYear()}`;
}

function DateField({
  label,
  value,
  onPress,
}: {
  label: string;
  value: string;
  onPress: () => void;
}) {
  const display = formatDisplay(value);
  return (
    <Pressable onPress={onPress} style={styles.dateField}>
      <View style={{ flex: 1 }}>
        <Text style={styles.dateLabel}>{label}</Text>
        <Text style={[styles.dateValue, !display && { color: theme.colors.inkLightMuted }]}>
          {display || 'Select date'}
        </Text>
      </View>
      <Ionicons name="calendar-outline" size={20} color={theme.colors.goldAccent} />
    </Pressable>
  );
}

function DatePickerSheet({
  visible,
  title,
  value,
  minDate,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: string;
  minDate?: Date;
  onSelect: (iso: string) => void;
  onClose: () => void;
}) {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);
  const effectiveMin = minDate && minDate > today ? minDate : today;
  const initial = toDate(value) ?? today;
  const [cursor, setCursor] = useState(
    () => new Date(initial.getFullYear(), initial.getMonth(), 1)
  );
  const [manualDate, setManualDate] = useState('');
  const [manualError, setManualError] = useState('');

  useEffect(() => {
    if (visible) {
      const base = toDate(value) ?? today;
      setCursor(new Date(base.getFullYear(), base.getMonth(), 1));
      setManualDate('');
      setManualError('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const applyManualDate = () => {
    const d = toDate(manualDate);
    if (!d || Number.isNaN(d.getTime())) {
      setManualError('Enter valid date (DD-MM-YYYY)');
      return;
    }
    if (d < effectiveMin) {
      setManualError('Date cannot be in the past');
      return;
    }
    onSelect(toISODate(d));
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: Array<number | null> = [
    ...Array.from({ length: firstWeekday }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const shiftMonth = (delta: number) =>
    setCursor((c) => new Date(c.getFullYear(), c.getMonth() + delta, 1));

  const isDisabled = (day: number) => {
    const d = new Date(year, month, day);
    return d < effectiveMin;
  };

  return (
    <AppModal visible={visible} onRequestClose={onClose} animationType="fade">
      <Pressable style={styles.pickerBackdrop} onPress={onClose}>
        <Pressable style={styles.pickerCard} onPress={() => {}}>
          <View style={styles.pickerHeader}>
            <Text style={styles.pickerTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={20} color={theme.colors.inkLightMuted} />
            </Pressable>
          </View>

          <View style={styles.manualRow}>
            <TextInput
              value={manualDate}
              onChangeText={(t) => {
                setManualDate(t);
                setManualError('');
              }}
              placeholder="DD-MM-YYYY"
              placeholderTextColor={theme.colors.inkLightMuted}
              keyboardType="number-pad"
              maxLength={10}
              style={styles.manualInput}
            />
            <Pressable onPress={applyManualDate} style={styles.manualBtn}>
              <Text style={styles.manualBtnText}>Set</Text>
            </Pressable>
          </View>
          {Boolean(manualError) && <Text style={styles.manualError}>{manualError}</Text>}

          <View style={styles.monthRow}>
            <Pressable onPress={() => shiftMonth(-1)} style={styles.monthBtn} hitSlop={8}>
              <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
            </Pressable>
            <Text style={styles.monthLabel}>
              {MONTH_NAMES[month]} {year}
            </Text>
            <Pressable onPress={() => shiftMonth(1)} style={styles.monthBtn} hitSlop={8}>
              <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={styles.weekText}>
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, i) =>
              day === null ? (
                <View key={`e${i}`} style={styles.cell} />
              ) : (
                <Pressable
                  key={day}
                  disabled={isDisabled(day)}
                  onPress={() => onSelect(toISODate(new Date(year, month, day)))}
                  style={[
                    styles.cell,
                    styles.dayCell,
                    toISODate(new Date(year, month, day)) === value && styles.daySelected,
                    isDisabled(day) && { opacity: 0.3 },
                  ]}
                >
                  <Text
                    style={[
                      styles.dayText,
                      toISODate(new Date(year, month, day)) === value &&
                        styles.dayTextSelected,
                    ]}
                  >
                    {day}
                  </Text>
                </Pressable>
              )
            )}
          </View>
        </Pressable>
      </Pressable>
    </AppModal>
  );
}
