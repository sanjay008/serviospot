import test from 'node:test';
import assert from 'node:assert/strict';
import { orderedConversations } from '../src/chat/conversationOrder.ts';

test('unread first, newest first within each group, reorder after reading', () => {
  const items = [
    { id: 'a', lastActivityAt: 10 },
    { id: 'b', lastActivityAt: NaN },
    { id: 'c', lastActivityAt: 30 },
    { id: 'd', lastMessage: { createdAt: 20 } },
  ];
  const order = (...ids) => orderedConversations(items, new Set(ids)).map(item => item.id);
  assert.deepEqual(order('a', 'd'), ['d', 'a', 'c', 'b']);
  assert.deepEqual(order('a'), ['a', 'c', 'd', 'b']);
  assert.deepEqual(order(), ['c', 'd', 'a', 'b']);
  assert.deepEqual(items.map(item => item.id), ['a', 'b', 'c', 'd']);
});
