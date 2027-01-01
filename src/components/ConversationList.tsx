import { orderedConversations } from '@/chat/conversationOrder';
import { useUnreadConversationIds } from '@/hooks/use-unread-chats';
import { market } from '@/components/MarketDesign';
import { currentLocale } from '@/localization/i18n';
import { useUiText } from '@/localization/useUiText';
import { useMemo, useState } from 'react';
import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { Header } from '@/flow2/components/Header';
import { Icon } from '@/flow2/components/Icon';
import { Screen } from '@/flow2/components/Screen';
import { palette } from '@/flow2/constants/theme';
import { useType } from '@/hooks/use-type';
import type { FlowChatMessage } from '@/flow2/data/types';

export type ConversationItem = {
  id: string;
  name: string;
  avatarUri?: string;
  lastMessage?: FlowChatMessage;
  lastActivityAt?: number;
};

const AVATAR_COLORS = ['#FCE6DA', '#E5E9FC', '#E1F2E9', '#F9E6EF', '#E5F1F6'];

function formatMessageTime(timestamp: number) {
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp).toLocaleTimeString(currentLocale(), { hour: 'numeric', minute: '2-digit' });
}

function getConversationTime(item: ConversationItem) {
  const timestamp = item.lastMessage?.createdAt ?? item.lastActivityAt;
  return typeof timestamp === 'number' ? formatMessageTime(timestamp) : '';
}

export function ConversationList<T extends ConversationItem>({
  items,
  onOpen,
  loading = false,
  refreshing = false,
  onRefresh,
  emptyMessage,
}: {
  items: T[];
  onOpen: (item: T) => void;
  loading?: boolean;
  refreshing?: boolean;
  onRefresh?: () => void;
  emptyMessage?: string;
}) {
  const ui = useUiText();
  const unread = useUnreadConversationIds();
  const [search, setSearch] = useState('');
  const type = useType();
  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const matches = !query ? items : items.filter(({ name, lastMessage }) => `${name} ${lastMessage?.text ?? ''}`.toLocaleLowerCase().includes(query));
    return orderedConversations(matches, unread);
  }, [items, search, unread]);

  return (
    <Screen header={<Header title={ui('Conversations')} />} style={styles.content} refreshing={refreshing} onRefresh={onRefresh}>
      <View style={styles.searchBox}>
        <Icon name="search" color={palette.muted} size={17} />
        <TextInput
          accessibilityLabel={ui('Search conversations')}
          placeholder={ui('Search...')}
          placeholderTextColor={palette.muted}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.searchInput, { fontSize: type.secondary }]}
        />
        {search.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel={ui('Clear search')} onPress={() => setSearch('')} hitSlop={8} style={styles.clearButton}>
            <Icon name="close" color={palette.muted} size={16} />
          </Pressable>
        ) : null}
      </View>
      {loading ? (
        <View style={styles.loadingState}>
          <ActivityIndicator size="small" color={palette.accent} accessibilityLabel={ui('Loading conversations')} />
        </View>
      ) : visibleItems.length === 0 ? (
        <View style={styles.emptyState}>
          <Text style={[styles.emptyText, { fontSize: type.secondary }]}>{search ? ui('No conversations match your search.') : emptyMessage ?? ui('No conversations available yet.')}</Text>
        </View>
      ) : visibleItems.map((item, index) => {
        const isUnread = unread.has(item.id);
        return (
          <Pressable
            key={item.id}
            accessibilityRole="button"
            accessibilityLabel={ui('Open conversation with {name}', { name: item.name })}
            accessibilityValue={isUnread ? { text: ui('Unread') } : undefined}
            onPress={() => onOpen(item)}
            style={[styles.row, market.panel, isUnread && styles.unreadRow]}>
            <View style={[styles.avatar, { backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] }]}>
              {item.avatarUri ? <Image source={{ uri: item.avatarUri }} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Text style={[styles.avatarText, { fontSize: type.sectionTitle }]}>{item.name.charAt(0).toUpperCase()}</Text>}
            </View>
            <View style={styles.details}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { fontSize: type.body, lineHeight: type.body + 4 }]} numberOfLines={1}>{item.name}</Text>
                {getConversationTime(item) ? <Text style={[styles.time, isUnread && styles.unreadTime, { fontSize: type.micro, lineHeight: type.micro + 4 }]}>{getConversationTime(item)}</Text> : null}
              </View>
              <View style={styles.previewRow}>
                <Text style={[styles.preview, isUnread && styles.unreadPreview, { fontSize: type.micro, lineHeight: type.micro + 4 }]} numberOfLines={1}>{item.lastMessage?.imageUri ? ui('Photo') : item.lastMessage?.text || ui('No messages yet')}</Text>
                {isUnread ? <View style={styles.unreadDot} /> : null}
              </View>
            </View>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1 },
  loadingState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  searchBox: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 8, color: palette.ink },
  clearButton: { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  row: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 12 },
  avatar: { width: 46, height: 46, overflow: 'hidden', borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: palette.ink, fontWeight: '700' },
  details: { flex: 1, minWidth: 0, gap: 0 },
  unreadRow: { backgroundColor: palette.accentSoft, borderColor: palette.accentMid },
  unreadTime: { color: palette.accentDark, fontWeight: '700' },
  unreadPreview: { color: palette.ink, fontWeight: '700' },
  unreadDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent },
  nameRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  name: { flex: 1, color: palette.ink, fontWeight: '700' },
  time: { color: palette.muted },
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  preview: { flex: 1, color: palette.muted },
  emptyText: { paddingVertical: 24, color: palette.muted, textAlign: 'center' },
});
