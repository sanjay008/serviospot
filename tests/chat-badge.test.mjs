import test from 'node:test';
import assert from 'node:assert/strict';
import { unreadChatNotifications } from '../src/notifications/activeChat.ts';

test('counts unique unread chats only and keeps each conversation separate', () => {
  const rows = [
    { notification_id: 1, type: 'message', ref_id: 45, is_read: '0' },
    { notification_id: 1, type: 'message', ref_id: 45 },
    { id: 2, ref_type: 'conversation', ref_id: 45 },
    { id: 3, href: '/vendor/(tabs)/chat?conversation=79' },
    { id: 4, type: 'message', read: true },
    { id: 5, type: 'message', is_read: '1' },
    { id: 6, type: 'proposal', ref_id: 45 },
  ];
  assert.deepEqual([...unreadChatNotifications(rows)], [['1','45'], ['2','45'], ['3','79']]);
  assert.equal(unreadChatNotifications(rows.map(row => row.ref_id === 45 ? {...row, read:true} : row)).size, 1);
});

test('package notifications do not count as unread chat messages even with a linked conversation', () => {
  const rows = ['/vendor/leads?view=packages', '/customer/requests?view=packages']
    .map((url, index) => ({ notification_id: index + 1, conversation_id: 93, url }));
  assert.equal(unreadChatNotifications(rows).size, 0);
});
