let focusedChat: { id: string } | undefined;
let chatScreenFocused = false;

export function focusChatScreen() {
  chatScreenFocused = true;
  return () => {
    chatScreenFocused = false;
  };
}

export function focusChat(id: string) {
  const chat = { id };
  focusedChat = chat;
  chatScreenFocused = true;
  return () => {
    // A previous screen can finish unmounting after the next one gains focus.
    if (focusedChat === chat) focusedChat = undefined;
  };
}

function recordOf(value: unknown): Record<string, unknown> {
  if (!value) return {};
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {};
    } catch {
      return {};
    }
  }
  return typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function textOf(data: Record<string, unknown>, ...keys: string[]) {
  for (const key of keys) {
    const value = data[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (typeof value === 'number') return String(value);
  }
  return '';
}

export function notificationDataOf(note: { request?: { content?: { data?: unknown; title?: string | null; body?: string | null } } }) {
  const content = note.request?.content;
  const data = { ...recordOf(content?.data), ...recordOf(recordOf(content?.data).body) };
  return {
    data,
    title: typeof content?.title === 'string' ? content.title : '',
    body: typeof content?.body === 'string' ? content.body : '',
  };
}

export function isChatNotification(data: Record<string, unknown>, title = '', body = '') {
  const destination = data.url ?? data.href ?? data.link;
  if (typeof destination === 'string' && /^\/(vendor\/leads|customer\/requests)\?view=packages(?:&|$)/.test(destination)) return false;
  const chatUrl = typeof data.url === 'string' && /\/chat\/?\?/i.test(data.url);
  const kind = [data.type, data.notification_type, data.screen, data.ref_type, data.url, title, body]
    .filter((value) => typeof value === 'string').join(' ');
  return chatUrl || /message|conversation|chat/i.test(kind) || !!textOf(data, 'conversation_id', 'conversationId');
}

function conversationIdOf(data: Record<string, unknown>) {
  const chatUrl = typeof data.url === 'string' && /\/chat\/?\?/i.test(data.url);
  let id = data.conversation_id ?? data.conversationId;
  if (id == null && chatUrl) {
    const params = new URLSearchParams(String(data.url).split('?')[1]?.split('#')[0] ?? '');
    id = params.get('conversation') ?? params.get('conversation_id') ?? params.get('conversationId');
  }
  if (id == null) id = data.ref_id;
  return typeof id === 'string' || typeof id === 'number' ? String(id) : '';
}

export function isActiveChatNotification(
  data: Record<string, unknown>,
  appState: string | null,
  title = '',
  body = '',
) {
  if (appState !== 'active' || (!chatScreenFocused && !focusedChat?.id)) return false;
  if (isChatNotification(data, title, body)) return true;
  const id = conversationIdOf(data);
  return !!focusedChat?.id && !!id && id === focusedChat.id;
}

export function isChatScreenOpen() {
  return chatScreenFocused || !!focusedChat?.id;
}

/** Count each unread message notification once, even across overlapping pages. */
export function unreadChatNotifications(rows: Record<string, unknown>[]) {
  const unread = new Map<string, string>();
  for (const row of rows) {
    const id = textOf(row, 'notification_id', 'id');
    const read = row.read ?? row.is_read;
    if (!id || row.read_at || /^(1|true|yes)$/i.test(String(read))) continue;
    const data = { ...row, ...recordOf(row.data), url: row.url ?? row.href ?? row.link ?? recordOf(row.data).url };
    if (isChatNotification(data)) unread.set(id, conversationIdOf(data));
  }
  return unread;
}
