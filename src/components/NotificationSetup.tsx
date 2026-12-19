import { router } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';

import { allNotifications } from '@/notifications/preferences';
import { registerExpoPush } from '@/notifications/expoPush';
import { useGetNotificationSettingsQuery } from '@/api';
import { getAuthToken } from '@/api/client';
import { recordOf, toNotify } from '@/api/mappers';
import type { NotifyPrefs } from '@/data/types';
import { useUiText } from '@/localization/useUiText';
import { notificationPermission, prepareNotifications, setForegroundPreferences, hrefFromNotification, markNotificationHandled, subscribeToOpens } from '@/notifications/push';
import { useApp } from '@/state/store';

const opened = new Set<string>();

function usePreferences() {
  const { session, restored, notify, setNotify } = useApp();
  const ui = useUiText();
  const enabled = restored && session.signedIn;
  const settings = useGetNotificationSettingsQuery(undefined, { skip: !enabled });
  const record = recordOf(settings.data, 'settings', 'notification_settings');
  const ready = enabled && !settings.isError && !!record && record.push != null;
  const [error, setError] = useState('');
  const [saving, setSaving] = useState<NotifyPrefs | null>(null);
  const [permission, setPermission] = useState<Awaited<ReturnType<typeof notificationPermission>>>();
  const blocked = permission === 'denied' || permission === 'unavailable';
  const locked = useRef(false);
  const current = useMemo(() => ready ? toNotify(record, notify) : notify, [ready, record, notify]);
  const prefs = useMemo(() => {
    const next = saving ?? current;
    return ready && next.push && permission === 'granted' ? next : allNotifications(false);
  }, [saving, current, ready, permission]);

  useEffect(() => {
    setForegroundPreferences(prefs);
    return () => setForegroundPreferences();
  }, [prefs]);

  useEffect(() => {
    if (!ready) return;
    let active = true;
    const check = async (initial: boolean) => {
      try {
        const status = await notificationPermission();
        if (!active || locked.current) return;
        const next = initial && current.push && status === 'undetermined' ? await prepareNotifications() : status;
        if (active && !locked.current) setPermission(next);
      } catch {
        if (active) setPermission('unavailable');
      }
    };
    void check(true);
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check(false);
    });
    return () => { active = false; listener.remove(); };
  }, [ready, current.push]);

  useEffect(() => {
    if (prefs.push && current.push) return registerExpoPush();
  }, [session.email, session.mode, prefs.push, current.push]);

  const confirmEnable = () => new Promise<boolean>((resolve) => {
    Alert.alert(ui('Allow notifications?'), ui('Turn on push, email and all notification categories?'), [
      { text: ui('Cancel'), style: 'cancel', onPress: () => resolve(false) },
      { text: ui('Allow'), onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });

  const change = async (key: keyof NotifyPrefs, value: boolean) => {
    if (!ready || locked.current || (key !== 'push' && !prefs.push)) return;
    const auth = getAuthToken();
    locked.current = true;
    const next = key === 'push' ? allNotifications(value) : { ...current, [key]: value };
    setSaving(key === 'push' && value ? allNotifications(false) : next);
    setError('');
    try {
      if (key === 'push' && value) {
        const existing = await notificationPermission();
        if (existing === 'granted' && !await confirmEnable()) return;
        const status = await prepareNotifications();
        setPermission(status);
        if (status !== 'granted') {
          Alert.alert(ui('Push notifications'), ui('Notification permission is blocked. Allow notifications in your phone settings.'), [
            { text: ui('Cancel'), style: 'cancel' },
            { text: ui('Open phone settings'), onPress: () => void Linking.openSettings() },
          ]);
          return;
        }
        setSaving(next);
      }
      if (auth !== getAuthToken()) return;
      const result = await setNotify(next);
      if (!result.ok) {
        setError(result.reason);
        return;
      }
      if (auth !== getAuthToken()) return;
      const saved = recordOf(await settings.refetch().unwrap(), 'settings', 'notification_settings');
      const confirmed = saved && toNotify(saved, current);
      if (!confirmed || (Object.keys(next) as (keyof NotifyPrefs)[]).some((field) => confirmed[field] !== next[field])) {
        setError(ui('Could not save notification settings. Please try again.'));
      }
    } catch {
      setError(ui('Could not verify notification settings. Please try again.'));
    } finally {
      locked.current = false;
      setSaving(null);
    }
  };

  return { prefs, ready, error, change, blocked, enabled, loading: settings.isLoading,
    retry: settings.refetch, disabled: !ready || permission === undefined || saving !== null || settings.isFetching };
}

const Preferences = createContext<ReturnType<typeof usePreferences> | null>(null);

export function useNotificationPreferences() {
  const context = useContext(Preferences);
  if (!context) throw new Error('NotificationSetup is missing');
  return context;
}

export function NotificationSetup({ children }: { children: ReactNode }) {
  const { session } = useApp();
  const preferences = usePreferences();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    return subscribeToOpens((notification, replace) => {
      const id = notification.request.identifier;
      if (opened.has(id)) return;
      const href = hrefFromNotification(notification, session.mode === 'provider' ? 'provider' : 'customer');
      if (!href) return;
      opened.add(id);
      markNotificationHandled();
      if (replace) router.replace(href as never);
      else router.push(href as never);
    });
  }, [session.mode]);

  return <Preferences.Provider value={preferences}>{children}</Preferences.Provider>;
}
