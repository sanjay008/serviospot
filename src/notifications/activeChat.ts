let focusedChat: { id: string } | undefined;

export function focusChat(id: string) {
  const chat = { id };
  focusedChat = chat;
  return () => {
    // A previous screen can finish unmounting after the next one gains focus.
    if (focusedChat === chat) focusedChat = undefined;
  };
}

export function isActiveChatNotification(data: Record<string, unknown>, appState: string | null) {
  if (appState !== 'active' || !focusedChat?.id) return false;

  const chatUrl = typeof data.url === 'string' && /\/chat\/?\?/i.test(data.url);
  const kind = [data.type, data.notification_type, data.screen, data.ref_type]
    .filter(value => typeof value === 'string').join(' ');
  const message = /message|conversation|chat/i.test(kind);
  if (kind && !message && !chatUrl) return false;

  let id = data.conversation_id ?? data.conversationId;
  if (id == null && chatUrl) {
    const params = new URLSearchParams(String(data.url).split('?')[1].split('#')[0]);
    id = params.get('conversation') ?? params.get('conversation_id') ?? params.get('conversationId');
  }
  if (id == null && message) id = data.ref_id;
  return (typeof id === 'string' || typeof id === 'number') && String(id) === focusedChat.id;
}
