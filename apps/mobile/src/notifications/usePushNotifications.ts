import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import * as Application from 'expo-application';
import * as Notifications from 'expo-notifications';
import { secureSet } from '../lib/secureStorage';
import { DevicePlatform } from '@romeo/shared';
import { mobileApi } from '../lib/apiClient';

const PUSH_TOKEN_KEY = 'romeo_mobile_push_token';

const isWeb = Platform.OS === 'web';

if (!isWeb) {
  Notifications.setNotificationHandler({
    handleNotification: () =>
      Promise.resolve({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
      }),
  });
}

type PushData = { bookingId?: string; conversationId?: string; type?: string };

export function usePushNotifications(
  isAuthenticated: boolean,
  onOpenBooking: (bookingId: string) => void,
  onOpenChat?: () => void
) {
  const registerPushToken = useCallback(async () => {
    if (isWeb) return;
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
      await secureSet(PUSH_TOKEN_KEY, token);
    } catch {
      // Push registration failure must never block admin usage
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated || isWeb) return;

    const handleData = (data: PushData | undefined) => {
      if (data?.bookingId) {
        onOpenBooking(data.bookingId);
      } else if (data?.conversationId || data?.type === 'chat_message') {
        onOpenChat?.();
      }
    };

    // Foreground / background tap listener
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleData(response.notification.request.content.data as PushData | undefined);
    });

    // Killed-state launch tap listener
    void Notifications.getLastNotificationResponseAsync().then((last) => {
      handleData(last?.notification.request.content.data as PushData | undefined);
    });

    return () => sub.remove();
  }, [isAuthenticated, onOpenBooking, onOpenChat]);

  return { registerPushToken };
}
