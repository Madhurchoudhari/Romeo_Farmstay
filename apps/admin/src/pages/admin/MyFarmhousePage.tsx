import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  updateFarmhouseBookingSettingsSchema,
  updateOwnFarmhouseSchema,
  type UpdateFarmhouseBookingSettingsInput,
  type UpdateOwnFarmhouseInput,
} from '@romeo/shared';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAuth } from '../../auth/AuthContext.js';
import { Button, Card, EmptyState, FormField, Input, Skeleton } from '../../components/ui/Primitives.js';
import { useToast } from '../../components/ui/Toast.js';
import { api, ApiClientError } from '../../lib/apiClient.js';
import { FarmhouseListingEditor } from './FarmhouseListingEditor.js';
import { LocationPicker, type LatLng } from '../../components/LocationPicker.js';

export function MyFarmhousePage() {
  const { activeFarmhouse } = useAuth();
  const { showSuccess, showError } = useToast();
  const queryClient = useQueryClient();
  const farmhouseId = activeFarmhouse?.id ?? '';

  const farmhouseQuery = useQuery({
    queryKey: ['admin-farmhouse-detail', farmhouseId],
    queryFn: () => api.getMyFarmhouse(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const settingsQuery = useQuery({
    queryKey: ['admin-farmhouse-settings', farmhouseId],
    queryFn: () => api.getBookingSettings(farmhouseId).then((r) => r.data),
    enabled: Boolean(farmhouseId),
  });

  const [coords, setCoords] = useState<LatLng | null>(null);

  const profileForm = useForm<UpdateOwnFarmhouseInput>({
    resolver: zodResolver(updateOwnFarmhouseSchema),
  });

  const settingsForm = useForm<UpdateFarmhouseBookingSettingsInput>({
    resolver: zodResolver(updateFarmhouseBookingSettingsSchema),
  });

  useEffect(() => {
    if (farmhouseQuery.data) {
      profileForm.reset({
        name: farmhouseQuery.data.name,
        description: farmhouseQuery.data.description ?? '',
        addressLine1: farmhouseQuery.data.addressLine1 ?? '',
        city: farmhouseQuery.data.city ?? '',
        state: farmhouseQuery.data.state ?? '',
        pincode: farmhouseQuery.data.pincode ?? '',
        latitude: farmhouseQuery.data.latitude ?? undefined,
        longitude: farmhouseQuery.data.longitude ?? undefined,
        contactPhone: farmhouseQuery.data.contactPhone ?? '',
        checkInTime: farmhouseQuery.data.checkInTime,
        checkOutTime: farmhouseQuery.data.checkOutTime,
      });
      setCoords(
        farmhouseQuery.data.latitude != null && farmhouseQuery.data.longitude != null
          ? { lat: farmhouseQuery.data.latitude, lng: farmhouseQuery.data.longitude }
          : null
      );
    }
  }, [farmhouseQuery.data, profileForm]);

  useEffect(() => {
    if (settingsQuery.data) {
      settingsForm.reset({
        minNights: settingsQuery.data.minNights,
        maxNights: settingsQuery.data.maxNights,
        bookingHorizonDays: settingsQuery.data.bookingHorizonDays,
        maxGuests: settingsQuery.data.maxGuests,
        extraGuestLimit: settingsQuery.data.extraGuestLimit,
        extraGuestChargePaise: settingsQuery.data.extraGuestChargePaise / 100,
      });
    }
  }, [settingsQuery.data, settingsForm]);

  const updateProfileMut = useMutation({
    mutationFn: (input: UpdateOwnFarmhouseInput) =>
      api.updateMyFarmhouse(farmhouseId, {
        ...input,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
      }),
    onSuccess: async () => {
      showSuccess('Farmhouse profile updated.');
      await queryClient.invalidateQueries({ queryKey: ['admin-farmhouse-detail', farmhouseId] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  const updateSettingsMut = useMutation({
    mutationFn: (input: UpdateFarmhouseBookingSettingsInput) =>
      api.updateBookingSettings(farmhouseId, input),
    onSuccess: async () => {
      showSuccess('Booking settings updated.');
      await queryClient.invalidateQueries({ queryKey: ['admin-farmhouse-settings', farmhouseId] });
    },
    onError: (err) => showError(err instanceof ApiClientError ? err.message : 'Update failed'),
  });

  if (!activeFarmhouse) {
    return (
      <EmptyState
        title="No farmhouse selected"
        description="Assign a farmhouse to manage its profile and booking settings."
      />
    );
  }

  if (farmhouseQuery.isLoading || settingsQuery.isLoading) {
    return <Skeleton className="h-64" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-2xl font-bold text-ink">My Farmhouse</h1>
        <p className="text-sm text-ink-muted">
          Operational profile and booking guardrails for {activeFarmhouse.name}.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Profile Details</h2>
          <form
            onSubmit={(e) => void profileForm.handleSubmit((v) => updateProfileMut.mutate(v))(e)}
            className="mt-4 space-y-3"
          >
            <FormField label="Name" htmlFor="fh-name" error={profileForm.formState.errors.name?.message}>
              <Input id="fh-name" {...profileForm.register('name')} />
            </FormField>
            <FormField label="Description" htmlFor="fh-desc">
              <Input id="fh-desc" {...profileForm.register('description')} />
            </FormField>
            <FormField label="Address" htmlFor="fh-addr">
              <Input id="fh-addr" {...profileForm.register('addressLine1')} />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="City" htmlFor="fh-city">
                <Input id="fh-city" {...profileForm.register('city')} />
              </FormField>
              <FormField label="Contact Phone" htmlFor="fh-phone">
                <Input id="fh-phone" {...profileForm.register('contactPhone')} />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="State" htmlFor="fh-state">
                <Input id="fh-state" {...profileForm.register('state')} />
              </FormField>
              <FormField label="Pincode" htmlFor="fh-pin">
                <Input id="fh-pin" {...profileForm.register('pincode')} />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Check-in Time (HH:MM)" htmlFor="fh-ci">
                <Input id="fh-ci" {...profileForm.register('checkInTime')} />
              </FormField>
              <FormField label="Check-out Time (HH:MM)" htmlFor="fh-co">
                <Input id="fh-co" {...profileForm.register('checkOutTime')} />
              </FormField>
            </div>
            <Button type="submit" disabled={updateProfileMut.isPending}>
              {updateProfileMut.isPending ? 'Saving...' : 'Save Profile'}
            </Button>
          </form>
        </Card>

        <Card>
          <h2 className="font-serif text-lg font-semibold text-ink">Booking Rules &amp; Capacity</h2>
          <form
            onSubmit={(e) => void settingsForm.handleSubmit((v) => updateSettingsMut.mutate(v))(e)}
            className="mt-4 space-y-3"
          >
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Min Nights" htmlFor="bs-min">
                <Input
                  id="bs-min"
                  type="number"
                  {...settingsForm.register('minNights', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Max Nights" htmlFor="bs-max">
                <Input
                  id="bs-max"
                  type="number"
                  {...settingsForm.register('maxNights', { valueAsNumber: true })}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Booking Horizon (days)" htmlFor="bs-hor">
                <Input
                  id="bs-hor"
                  type="number"
                  {...settingsForm.register('bookingHorizonDays', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Max Guests" htmlFor="bs-guests">
                <Input
                  id="bs-guests"
                  type="number"
                  {...settingsForm.register('maxGuests', { valueAsNumber: true })}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Extra Guest Limit" htmlFor="bs-egl">
                <Input
                  id="bs-egl"
                  type="number"
                  {...settingsForm.register('extraGuestLimit', { valueAsNumber: true })}
                />
              </FormField>
              <FormField label="Extra Guest Charge (₹ per guest)" htmlFor="bs-egc">
                <Input
                  id="bs-egc"
                  type="number"
                  step="0.01"
                  {...settingsForm.register('extraGuestChargePaise', {
                    setValueAs: (v) =>
                      v === '' || v === null || v === undefined
                        ? 0
                        : Math.round(Number(v) * 100),
                  })}
                />
              </FormField>
            </div>
            <Button type="submit" disabled={updateSettingsMut.isPending}>
              {updateSettingsMut.isPending ? 'Saving...' : 'Save Booking Settings'}
            </Button>
          </form>
        </Card>
      </div>

      <Card>
        <h2 className="font-serif text-lg font-semibold text-ink">Location on Map</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Guests ko exact location dikhegi — map pe click karke pinpoint karo. Pin drop karne pe
          address fields apne aap bhar jaate hain.
        </p>
        <div className="mt-4">
          <LocationPicker
            value={coords}
            onChange={setCoords}
            onAddressFound={(addr) => {
              const current = profileForm.getValues();
              if (addr.addressLine1 && !current.addressLine1)
                profileForm.setValue('addressLine1', addr.addressLine1);
              if (addr.city && !current.city) profileForm.setValue('city', addr.city);
              if (addr.state && !current.state) profileForm.setValue('state', addr.state);
              if (addr.pincode && !current.pincode) profileForm.setValue('pincode', addr.pincode);
            }}
          />
        </div>
      </Card>

      <FarmhouseListingEditor farmhouseId={farmhouseId} />
    </div>
  );
}
