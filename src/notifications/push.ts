import { isActiveChatNotification, isChatNotification, isChatScreenOpen, notificationDataOf } from './activeChat';
import { allowsPush } from './preferences';
import { AppState, Platform } from 'react-native';

import type { AppNotification, NotifyPrefs } from '@/data/types';

type NotificationsModule = typeof import('expo-notifications');
type PushNote = import('expo-notifications').Notification;

export const CHANNEL_ID = 'default';

let handledLaunch = false;

function loadNotifications(): NotificationsModule | null {
  if (Platform.OS === 'web') return null;
  try {
    return require('expo-notifications') as NotificationsModule;
  } catch {
    return null;
  }
}

const Notifications = loadNotifications();

let preferences: NotifyPrefs | undefined;

export function setForegroundPreferences(next?: NotifyPrefs) {
  preferences = next;
}

function hideChatNotification(note: PushNote) {
  const { data, title, body } = notificationDataOf(note);
  return isActiveChatNotification(data, AppState.currentState, title, body);
}

async function dismissChatNotifications() {
  if (!Notifications || !isChatScreenOpen() || AppState.currentState !== 'active') return;
  const presented = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  await Promise.all(presented.map(async (note) => {
    const { data, title, body } = notificationDataOf(note);
    if (isChatNotification(data, title, body) || hideChatNotification(note)) {
      await Notifications.dismissNotificationAsync(note.request.identifier).catch(() => undefined);
    }
  }));
}

Notifications?.setNotificationHandler({
  handleNotification: async (note) => {
    const { data, title, body } = notificationDataOf(note);
    const show = allowsPush(preferences, data) && !isActiveChatNotification(data, AppState.currentState, title, body);
    return {
      shouldPlaySound: show,
      shouldSetBadge: false,
      shouldShowBanner: show,
      shouldShowList: show,
    };
  },
});

Notifications?.addNotificationReceivedListener((note) => {
  if (!hideChatNotification(note)) return;
  void Notifications.dismissNotificationAsync(note.request.identifier).catch(() => undefined);
});

if (Notifications) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') void dismissChatNotifications();
  });
}

export function notificationOpenedApp() {
  return handledLaunch;
}

export function hrefFromNotification(notification: PushNote, mode?: 'customer' | 'provider') {
  const { data: record } = notificationDataOf(notification);
  const url = record.url ?? record.href ?? record.link;
  if (typeof url === 'string' && url.startsWith('/')) return url;
  const type = typeof record.type === 'string' ? record.type : '';
  const screen = typeof record.screen === 'string' ? record.screen : '';
  const refType = typeof record.ref_type === 'string' ? record.ref_type : '';
  const refId = record.ref_id ?? record.conversation_id;
  const id = typeof refId === 'string' || typeof refId === 'number' ? String(refId) : '';
  if ((type === 'message' || screen === 'message' || refType === 'conversation') && id) {
    const root = mode === 'provider' ? '/vendor/(tabs)/chat' : '/customer/(tabs)/chat';
    return `${root}?conversation=${encodeURIComponent(id)}`;
  }
  return null;
}

export function markNotificationHandled() {
  handledLaunch = true;
  Notifications?.clearLastNotificationResponse();
}

export function subscribeToOpens(onOpen: (notification: PushNote, replace: boolean) => void) {
  if (!Notifications) return () => undefined;
  const last = Notifications.getLastNotificationResponse();
  if (last?.notification) onOpen(last.notification, true);
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    onOpen(response.notification, false);
  });
  return () => subscription.remove();
}

/** Show a phone alert only when the matching settings toggle is on. */
export function wantsPush(prefs: NotifyPrefs, note: Pick<AppNotification, 'title'>) {
  if (!prefs.push) return false;
  const title = note.title.toLowerCase();
  if (title.includes('review')) return prefs.reviews;
  if (title.includes('proposal')) return prefs.proposals;
  if (title.includes('message')) return prefs.messages;
  if (title.includes('request') || title.includes('contact') || title.includes('continued')) return prefs.requests;
  return true;
}

export async function notificationPermission(): Promise<'granted' | 'denied' | 'undetermined' | 'unavailable'> {
  if (!Notifications || Platform.OS === 'web') return 'unavailable';
  const { status } = await Notifications.getPermissionsAsync();
  if (status === 'granted') return 'granted';
  if (status === 'denied') return 'denied';
  return 'undetermined';
}

export async function prepareNotifications() {
  if (!Notifications || Platform.OS === 'web') return 'unavailable' as const;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Default notifications',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return 'granted' as const;
  if (current.canAskAgain === false) return 'denied' as const;
  const requested = await Notifications.requestPermissionsAsync();
  if (requested.status === 'granted') return 'granted' as const;
  return requested.status === 'denied' ? 'denied' as const : 'undetermined' as const;
}

export async function presentLocal(note: Pick<AppNotification, 'title' | 'body' | 'href'>) {
  if (!Notifications || Platform.OS === 'web' || !preferences || !wantsPush(preferences, note)) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: note.title,
        body: note.body,
        data: { url: note.href },
        sound: true,
      },
      trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
    });
  } catch {
    // Permission was denied, or this install does not include the notifications native module yet.
  }
}

export function subscribeToChatPush(refresh: () => void) {
  const listener = Notifications?.addNotificationReceivedListener((note) => {
    const { data, title, body } = notificationDataOf(note);
    if (isChatNotification(data, title, body)) refresh();
  });
  return () => listener?.remove();
}
