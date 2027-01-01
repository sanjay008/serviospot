type Thread = { id: string; lastMessage?: { createdAt: number }; lastActivityAt?: number };

function activityTime(item: Thread) {
  return item.lastMessage?.createdAt || item.lastActivityAt || 0;
}

export function orderedConversations<T extends Thread>(items: readonly T[], unread: ReadonlySet<string>) {
  return [...items].sort((a, b) =>
    Number(unread.has(b.id)) - Number(unread.has(a.id)) || activityTime(b) - activityTime(a)
  );
}
