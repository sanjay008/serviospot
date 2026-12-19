import assert from 'node:assert/strict';
import test from 'node:test';
import { allowsPush, allNotifications } from '../src/notifications/preferences.ts';

const all = { push: true, email: true, requests: true, messages: true, proposals: true, reviews: true };

test('push off suppresses all alerts regardless of email and categories', () => {
  for (const type of ['message', 'lead', 'proposal', 'review', 'other']) {
    assert.equal(allowsPush({ ...all, push: false }, { type }), false);
    assert.equal(allowsPush({ ...all, email: false }, { type }), true);
  }
  assert.equal(allowsPush(undefined, {}), false);
});

test('subswitches independently filter foreground notifications', () => {
  for (const [key, data] of [
    ['requests', { type: 'new_lead' }],
    ['messages', { ref_type: 'conversation' }],
    ['proposals', { type: 'new_proposal', ref_type: 'request' }],
    ['reviews', { url: '/customer/review' }],
  ]) {
    assert.equal(allowsPush({ ...all, [key]: false }, data), false);
    assert.equal(allowsPush(all, data), true);
  }
});

test('master switch includes email and all four categories', () => {
  assert.deepEqual(allNotifications(true), all);
  assert.deepEqual(allNotifications(false), Object.fromEntries(Object.keys(all).map(key => [key, false])));
});
