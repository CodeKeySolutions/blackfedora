import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { join, act, patch, getWorld, T0 } from './helpers.ts';

const deaths = async (store: MemoryStore) => (await getWorld(store, ['deaths'])).deaths!;

test('deaths: a winning mugging puts the victim on the list with the mugger and weapon', async () => {
  const store = new MemoryStore();
  const a = await join(store, 'Vinnie'),
    v = await join(store, 'Joe');
  await patch(store, a.uid, (S) => {
    S.xp = 40 * 25;
  });
  await patch(store, v.uid, (S) => {
    S.cash = 1000;
  });
  const hit = await act(store, a.uid, 'mug', { tid: v.uid });
  assert.ok(hit.result.ok, hit.result.msg);
  assert.ok(hit.topics.includes('deaths'));
  const [d] = await deaths(store);
  assert.equal(d.n, 'Joe');
  assert.equal(d.u, v.uid);
  assert.equal(d.k, 'mug');
  assert.equal(d.byn, 'Vinnie');
  assert.equal(d.by, a.uid);
  assert.equal(d.w, 'bare fists');
});

test('deaths: a failed mugging puts the attacker on the list, beaten by the target', async () => {
  const store = new MemoryStore();
  const a = await join(store, 'Weakling'),
    v = await join(store, 'Tony');
  await patch(store, v.uid, (S) => {
    S.xp = 40 * 25;
  });
  const hit = await act(store, a.uid, 'mug', { tid: v.uid });
  assert.equal(hit.result.ok, false);
  const [d] = await deaths(store);
  assert.deepEqual([d.n, d.k, d.byn], ['Weakling', 'fight', 'Tony']);
});

test('deaths: botching a job badly enough names the job; a scratch or getting busted does not count', async () => {
  const store = new MemoryStore();
  const p = await join(store, 'Clumsy');
  await patch(store, p.uid, (S) => {
    S.hp = 5;
    S.ne = 40;
  });
  const out = await act(
    store,
    p.uid,
    'crime',
    { id: 'pick' },
    { random: () => 0.99, now: T0 + 60_000 },
  );
  assert.match(out.result.msg, /hospital/);
  const [d] = await deaths(store);
  assert.deepEqual([d.n, d.k, d.x, d.byn], ['Clumsy', 'job', 'Pickpocket the theatre queue', '']);

  const q = await join(store, 'Tough');
  await patch(store, q.uid, (S) => {
    S.ne = 40;
  });
  await act(store, q.uid, 'crime', { id: 'pick' }, { random: () => 0.99 });
  assert.equal((await deaths(store)).length, 1, 'took damage but stayed standing');
});
