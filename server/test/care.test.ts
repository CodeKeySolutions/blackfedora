import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { act, join, patch, state, getWorld, T0, HOUR } from './helpers.ts';
import { MIN, maxHp } from '../../shared/src/index.ts';
import { migrate } from '../src/game/context.ts';

const now = T0 + 3 * HOUR;

for (const action of ['clinic', 'bail']) {
  const field = action === 'clinic' ? 'hosp' : 'jail';
  const cost = action === 'clinic' ? 80 : 130;
  test(`${action}: helpers pay, recipients recover, public cards and activity update, retries do not charge twice`, async () => {
    const store = new MemoryStore();
    const helper = await join(store, 'Helper');
    const target = await join(store, 'Patient');
    await patch(store, target.uid, (p) => {
      p[field] = now + 10 * MIN;
      p.hp = 1;
      p.t = now;
    });
    const before = await state(store, target.uid, now);
    const result = await act(
      store,
      helper.uid,
      action,
      { tid: target.uid },
      { now, rid: 'care-once' },
    );
    assert.equal(result.result.ok, true);
    assert.equal(result.state.cash, 400 - cost);
    assert.ok(result.users.includes(target.uid));
    assert.ok(result.topics.includes('players'));
    const after = await state(store, target.uid, now);
    assert.equal(after[field], 0);
    assert.equal(after.cash, before.cash);
    assert.match(after.log[0].x, /Helper/);
    if (action === 'clinic') assert.equal(after.hp, Math.round(maxHp(migrate(after)) * 0.5));
    const world = await getWorld(store, ['players']);
    assert.equal((world.players as any)[target.uid][field], 0);
    const retry = await act(
      store,
      helper.uid,
      action,
      { tid: target.uid },
      { now, rid: 'care-once' },
    );
    assert.equal(retry.replay, true);
    const stale = await act(store, helper.uid, action, { tid: target.uid }, { now });
    assert.equal(stale.result.ok, false);
    assert.equal(stale.state.cash, 400 - cost);
    await store.close();
  });

  test(`${action}: invalid targets, insufficient funds and expired timers never charge or release anyone`, async () => {
    const store = new MemoryStore();
    const helper = await join(store, 'Helper');
    const target = await join(store, 'Patient');
    await patch(store, target.uid, (p) => {
      p[field] = now + 10 * MIN;
      p.t = now;
    });
    await patch(store, helper.uid, (p) => {
      p.cash = cost - 1;
    });
    for (const tid of [target.uid, 'missing', '', 123, {}, null]) {
      const result = await act(store, helper.uid, action, { tid }, { now });
      assert.equal(result.result.ok, false);
      assert.equal(result.state.cash, cost - 1);
    }
    assert.equal((await state(store, target.uid, now))[field], now + 10 * MIN);
    await patch(store, helper.uid, (p) => {
      p.cash = 1000;
    });
    const expired = await act(
      store,
      helper.uid,
      action,
      { tid: target.uid },
      { now: now + 10 * MIN },
    );
    assert.equal(expired.result.ok, false);
    assert.equal(expired.state.cash, 1000);
    await store.close();
  });

  test(`${action}: existing self-service remains available without a target`, async () => {
    const store = new MemoryStore();
    const helper = await join(store, 'Helper');
    await patch(store, helper.uid, (p) => {
      p[field] = now + MIN;
      p.t = now;
    });
    const result = await act(store, helper.uid, action, {}, { now });
    assert.equal(result.result.ok, true);
    assert.equal(result.state[field], 0);
    assert.equal(result.state.cash, 400 - cost / 10);
    await store.close();
  });
}

test('care views filter active timers, show prices and self, escape names, and disable unaffordable actions', async () => {
  const viewPath = '../../client/components/care-roster.js';
  const statePath = '../../client/core/state.js';
  const clockPath = '../../client/core/clock.js';
  const { careRoster } = await import(viewPath);
  const client = await import(statePath);
  const { synchronizeClock } = await import(clockPath);
  synchronizeClock(now);
  client.setCurrentPlayer({
    uid: 'self',
    state: { name: 'Me', xp: 0, cash: 100, hosp: now + MIN, jail: 0 },
  });
  Object.assign(client.worldState.players, {
    patient: { name: '<script>Patient</script>', lvl: 2, hosp: now + 2 * MIN, jail: 0 },
    prisoner: { name: 'Prisoner', lvl: 1, hosp: 0, jail: now + 10 * MIN },
    expired: { name: 'Expired', lvl: 1, hosp: now - 1, jail: now - 1 },
  });
  const hospital = careRoster('hospital');
  assert.match(hospital, /Me/);
  assert.match(hospital, /\(you\)/);
  assert.match(hospital, /&lt;script&gt;Patient&lt;\/script&gt;/);
  assert.doesNotMatch(hospital, /Prisoner|Expired|<script>/);
  assert.match(hospital, /\$20/);
  assert.match(hospital, /data-a="hospital:treat"/);
  const prison = careRoster('prison');
  assert.match(prison, /Prisoner/);
  assert.doesNotMatch(prison, /Patient|Expired/);
  assert.match(prison, /\$130/);
  assert.match(prison, /data-a="prison:bail"[^>]* disabled/);
  client.worldState.players = {};
  client.setPlayerState(null);
  assert.match(careRoster('hospital'), /Nobody is currently in hospital/);
  assert.match(careRoster('prison'), /Nobody is currently in prison/);
});
