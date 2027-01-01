import { useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import { accountApi, api, API_ENABLED, useGetNotificationsQuery, useMarkNotificationReadMutation } from '@/api';
import { rowsOf } from '@/api/mappers';
import { unreadChatNotifications } from '@/notifications/activeChat';
import { subscribeToChatPush } from '@/notifications/push';
import { useAppDispatch } from '@/store';
import { useApp } from '@/state/store';

function useChatNotifications(enabled: boolean) {
  const [active, setActive] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => listener.remove();
  }, []);
  const skip = !enabled || !active;
  const { currentData, refetch, fulfilledTimeStamp } = useGetNotificationsQuery(undefined, {
    skip, pollingInterval: 15000, refetchOnMountOrArgChange: true,
  });
  useEffect(() => {
    if (!skip) return subscribeToChatPush(() => { void refetch(); });
  }, [skip, refetch]);
  const unread = useMemo(() => unreadChatNotifications(rowsOf(currentData)), [currentData]);
  return { unread, fulfilledTimeStamp };
}

export function useUnreadChatCount() {
  const { session, restored } = useApp();
  const { unread } = useChatNotifications(API_ENABLED && restored && session.signedIn);
  const dispatch = useAppDispatch();
  const previous = useRef<Map<string, string> | undefined>(undefined);
  useEffect(() => {
    const before = previous.current;
    previous.current = unread;
    // Refresh the preview and include newly created threads while the list is open.
    if (before && [...unread.keys()].some((id) => !before.has(id))) {
      dispatch(api.util.invalidateTags(['Conversation']));
    }
  }, [dispatch, unread]);
  return unread.size;
}

export function useUnreadConversationIds() {
  // Read the tab badge's cache without starting another polling timer.
  const { currentData } = accountApi.endpoints.getNotifications.useQueryState(undefined);
  return useMemo(() => new Set(unreadChatNotifications(rowsOf(currentData)).values()), [currentData]);
}

export function useReadChat(conversationId: string, enabled: boolean, refreshMessages: () => { unwrap: () => Promise<unknown> }) {
  const focused = useIsFocused();
  const { unread, fulfilledTimeStamp } = useChatNotifications(enabled && focused);
  const [markRead] = useMarkNotificationReadMutation();
  const sent = useRef(new Map<string, number>());
  useEffect(() => {
    if (!focused || !enabled || !conversationId) return;
    const seen = sent.current;
    for (const id of seen.keys()) if (!unread.has(id)) seen.delete(id);
    const ids = [...unread].filter(([id, thread]) => thread === conversationId && (seen.get(id) ?? 0) <= Date.now());
    if (!ids.length) return;

    // Only acknowledge the notifications after fetching this thread while visible.
    let visible = true;
    void refreshMessages().unwrap().then((messages) => {
      if (!visible || !rowsOf(messages).length) return;
      for (const [id] of ids) {
        seen.set(id, Infinity);
        void markRead(id).unwrap().catch(() => seen.set(id, Date.now() + 10000));
      }
    }).catch(() => {
      // Keep the badge until the next successful refresh.
    });
    return () => { visible = false; };
  }, [conversationId, enabled, focused, refreshMessages, markRead, unread, fulfilledTimeStamp]);
}
