import Constants from 'expo-constants';
import type { DevicePushToken } from 'expo-notifications';
import { AppState, Platform } from 'react-native';

import { apiActions } from '@/api/actions';
import { getAuthToken } from '@/api/client';
import { notificationPermission, prepareNotifications } from './push';

export function registerExpoPush() {
  const platform = Platform.OS;
  const auth = getAuthToken();
  if (!auth || (platform !== 'android' && platform !== 'ios')) return;
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  let disposed = false;
  let busy = false;
  let saved = '';
  let pending: DevicePushToken | undefined;
  let subscription: { remove(): void } | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const active = () => !disposed && getAuthToken() === auth;

  const sync = async (devicePushToken?: DevicePushToken) => {
    if (!active()) return;
    if (busy) {
      if (devicePushToken) pending = devicePushToken;
      return;
    }
    busy = true;
    clearTimeout(retry);
    try {
      if (await prepareNotifications() !== 'granted' || !active()) return;
      const notifications = await import('expo-notifications');
      if (!active()) return;
      // Pass rotated native tokens directly to Expo to avoid triggering the listener again.
      const { data } = await notifications.getExpoPushTokenAsync({ projectId, devicePushToken });
      if (!active()) return;
      subscription ??= notifications.addPushTokenListener((token) => void sync(token));
      const expoToken = data.trim();
      if (!/^(?:Exponent|Expo)PushToken\[[^\s\]]+\]$/.test(expoToken)) throw new Error('Invalid Expo push token');
      if (expoToken === saved || await notificationPermission() !== 'granted' || !active()) return;
      if (__DEV__) console.log(`[Expo Push Token] ${platform}: ${expoToken}`);
      const result = await apiActions.savePushToken(expoToken, platform);
      if (!result.ok) throw new Error('Push registration failed');
      saved = expoToken;
      attempts = 0;
    } catch {
      if (active() && attempts < 4) {
        retry = setTimeout(() => void sync(), 2000 * 2 ** attempts++);
      } else if (active() && __DEV__) {
        console.warn('[Expo Push] Registration failed. Retrying when the app becomes active.');
      }
    } finally {
      busy = false;
      if (pending) {
        const next = pending;
        pending = undefined;
        void sync(next);
      }
    }
  };

  void sync();
  const listener = AppState.addEventListener('change', (state) => {
    if (state === 'active' && !saved) void sync();
  });
  return () => {
    disposed = true;
    clearTimeout(retry);
    subscription?.remove();
    listener.remove();
  };
}
