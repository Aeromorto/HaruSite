const assert = require('node:assert/strict');
const { test } = require('node:test');
const { WorkerThrottlerStorage } = require('../dist/throttler.worker');

test('limite do Worker persiste entre requisições e libera após o bloqueio', async (t) => {
  let now = 100_000;
  t.mock.method(Date, 'now', () => now);
  const storage = new WorkerThrottlerStorage();
  const hit = (key) => storage.increment(key, 60_000, 2, 60_000);

  assert.equal((await hit('cotacao-ip1')).totalHits, 1);
  now += 500;
  assert.equal((await hit('cotacao-ip1')).totalHits, 2);
  const blocked = await hit('cotacao-ip1');
  assert.equal(blocked.isBlocked, true);
  assert.equal(blocked.timeToBlockExpire, 60);
  assert.equal((await hit('cotacao-ip2')).isBlocked, false);
  assert.equal((await hit('catalogo-ip1')).isBlocked, false);

  now += 59_999;
  assert.equal((await hit('cotacao-ip1')).isBlocked, true);
  now++;
  assert.equal((await hit('cotacao-ip1')).totalHits, 1);
});
