import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveChannelId } from './pushNotificationService.js';

test('resolveChannelId maps notification types to Android channels accurately', () => {
  assert.equal(resolveChannelId('delivery'), 'delivery');
  assert.equal(resolveChannelId('order'), 'orders');
  assert.equal(resolveChannelId('offer'), 'offers');
  assert.equal(resolveChannelId('stock'), 'offers');
  assert.equal(resolveChannelId('reorder'), 'offers');
  assert.equal(resolveChannelId('payment'), 'payments');
  assert.equal(resolveChannelId('chat'), 'chat');
  assert.equal(resolveChannelId('system'), 'default');
  assert.equal(resolveChannelId('order', 'custom-channel'), 'custom-channel');
});
