import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { DevicePlatform } from '@romeo/shared';
import { mobileApi } from '../lib/apiClient';

const PUSH_TOKEN_KEY = 'romeo_mobile_push_token';

Notifications.setNotificationHandler({
  handleNotification: () =>
    Promise.resolve({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
});

export function usePushNotifications(
  isAuthenticated: boolean,
  onOpenBooking: (bookingId: string) => void
) {
  const registerPushToken = useCallback(async () => {
    try {
      const { status: existing } = await Notifications.getPermissionsAsync();
      let finalStatus = existing;
      if (existing !== Notifications.PermissionStatus.GRANTED) {
        const req = await Notifications.requestPermissionsAsync();
        finalStatus = req.status;
      }
      if (finalStatus !== Notifications.PermissionStatus.GRANTED) return;

      const tokenResult = await Notifications.getExpoPushTokenAsync();
      const token = tokenResult.data;
      const isIos = Platform.OS === 'ios';
      const deviceId =
        (!isIos
          ? Application.getAndroidId()
          : await Application.getIosIdForVendorAsync()) ?? `dev-${Platform.OS}`;

      await mobileApi.registerDeviceToken({
        token,
        platform: isIos ? DevicePlatform.IOS : DevicePlatform.ANDROID,
        deviceId,
      });
      await SecureStore.setItemAsync(PUSH_TOKEN_KEY, token);
    } catch {
      // Push registration failure must never block admin usage
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;

    // Foreground / background tap listener
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as { bookingId?: string } | undefined;
      if (data?.bookingId) {
        onOpenBooking(data.bookingId);
      }
    });

    // Killed-state launch tap listener
    void Notifications.getLastNotificationResponseAsync().then((last) => {
      const data = last?.notification.request.content.data as { bookingId?: string } | undefined;
      if (data?.bookingId) {
        onOpenBooking(data.bookingId);
      }
    });

    return () => sub.remove();
  }, [isAuthenticated, onOpenBooking]);

  return { registerPushToken };
}
