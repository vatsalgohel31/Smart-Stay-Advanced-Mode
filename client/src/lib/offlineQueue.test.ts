import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clearOfflineQueue,
  describeMutation,
  enqueueOfflineMutation,
  flushOfflineQueue,
  isQueueableMutation,
  readOfflineQueue,
  type StorageLike,
} from './offlineQueue';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

test('isQueueableMutation permits guard, resident, and admin mutations only', () => {
  assert.equal(isQueueableMutation('/api/guard/visitors/1/status', 'PATCH'), true);
  assert.equal(isQueueableMutation('/api/resident/complaints', 'POST'), true);
  assert.equal(isQueueableMutation('/api/admin/notices/2', 'DELETE'), true);
  assert.equal(isQueueableMutation('/api/guard/verify-code', 'POST'), false);
  assert.equal(isQueueableMutation('/api/guard/visitors', 'GET'), false);
  assert.equal(isQueueableMutation('/api/auth/login/admin', 'POST'), false);
  assert.equal(isQueueableMutation('/api/auth/logout', 'POST'), false);
});

test('enqueue, read, and FIFO flush when back online', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineMutation(
    {
      path: '/api/guard/visitors/v1/status',
      method: 'PATCH',
      body: JSON.stringify({ status: 'inside' }),
      label: describeMutation('/api/guard/visitors/v1/status', 'PATCH'),
    },
    storage
  );
  enqueueOfflineMutation(
    {
      path: '/api/resident/complaints',
      method: 'POST',
      body: JSON.stringify({ category: 'water', title: 'Leak', description: 'Pipe leak' }),
      label: describeMutation('/api/resident/complaints', 'POST'),
    },
    storage
  );

  assert.equal(readOfflineQueue(storage).length, 2);

  const executed: string[] = [];
  const result = await flushOfflineQueue(async (item) => {
    executed.push(item.path);
    return { ok: true, status: 200 };
  }, storage);

  assert.equal(result.synced, 2);
  assert.equal(result.remaining, 0);
  assert.deepEqual(executed, ['/api/guard/visitors/v1/status', '/api/resident/complaints']);
  assert.equal(readOfflineQueue(storage).length, 0);
});

test('flushOfflineQueue preserves FIFO order on network error and drops 4xx conflicts', async () => {
  const storage = createMemoryStorage();
  enqueueOfflineMutation(
    { path: '/api/resident/polls/p1/vote', method: 'POST', body: '{"optionId":"o1"}', label: 'Vote' },
    storage
  );
  enqueueOfflineMutation(
    { path: '/api/guard/walkin', method: 'POST', body: '{"guestName":"A"}', label: 'Walk-in' },
    storage
  );
  enqueueOfflineMutation(
    { path: '/api/resident/messages', method: 'POST', body: '{"body":"Hi"}', label: 'Message' },
    storage
  );

  let call = 0;
  const result = await flushOfflineQueue(async () => {
    call += 1;
    if (call === 1) return { ok: false, status: 400, message: 'Code already used' };
    throw new TypeError('Failed to fetch');
  }, storage);

  assert.equal(result.synced, 0);
  assert.equal(result.droppedErrors.length, 1);
  assert.equal(result.remaining, 2);
  assert.deepEqual(
    readOfflineQueue(storage).map((q) => q.path),
    ['/api/guard/walkin', '/api/resident/messages']
  );

  clearOfflineQueue(storage);
  assert.equal(readOfflineQueue(storage).length, 0);
});
