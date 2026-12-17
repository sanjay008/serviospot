import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { API_URL, COMPANY_LOGIN } from '@/api/client';

/**
 * Sends events to the ERP analytics API (`POST /v1/analytics/events`).
 * Runs next to Firebase and never blocks or breaks the app: failures are ignored.
 * Set EXPO_PUBLIC_ANALYTICS_API_KEY (EAS environment for store builds). Without it, nothing is sent.
 */
const ANALYTICS_KEY = (process.env.EXPO_PUBLIC_ANALYTICS_API_KEY ?? '').trim();
const ANALYTICS_COMPANY = (process.env.EXPO_PUBLIC_ANALYTICS_COMPANY ?? '').trim() || COMPANY_LOGIN;
const DEVICE_KEY = 'analyticsDeviceId';

const randomId = () => {
  const bytes = new Uint8Array(16);
  const cryptoApi = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  if (cryptoApi?.getRandomValues) cryptoApi.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const sessionId = randomId();
let deviceIdPromise: Promise<string> | null = null;
let language: string | undefined;

/** Anonymous id, created once per install. Not linked to the account. */
function deviceId() {
  deviceIdPromise ??= AsyncStorage.getItem(DEVICE_KEY)
    .then(async (saved) => {
      if (saved) return saved;
      const created = randomId();
      await AsyncStorage.setItem(DEVICE_KEY, created);
      return created;
    })
    .catch(() => sessionId);
  return deviceIdPromise;
}

export function setEventLanguage(value: string | undefined) {
  language = value;
}

export function sendEvent(eventName: string, params: Record<string, string | number | boolean> = {}) {
  if (!ANALYTICS_KEY || !API_URL || Platform.OS === 'web') return;
  void (async () => {
    try {
      const body = {
        event_name: eventName,
        platform: Platform.OS,
        app_version: Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? undefined,
        device_id: await deviceId(),
        session_id: sessionId,
        ...(language ? { language } : {}),
        timestamp: new Date().toISOString(),
        params,
      };
      await fetch(`${API_URL}/v1/analytics/events`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'x-company': ANALYTICS_COMPANY,
          'x-api-key': ANALYTICS_KEY,
        },
        body: JSON.stringify(body),
      });
    } catch {
      // Analytics must never affect the app.
    }
  })();
}
