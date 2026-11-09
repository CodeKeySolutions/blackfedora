import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { SqliteStore } from '../src/store/sqlite.ts';
import { newState } from '../src/game/context.ts';
import {
  combatMatchup,
  combatStrength,
  COMBAT_APPROACHES,
  DAY,
  HOUR,
  operationWindow,
  operationScores,
  turfScores,
  turfOwner,
  OPERATION_DURATION,
  OPERATION_LIFETIME,
} from '../../shared/src/index.ts';
import type { CombatApproach, TurfDoc, Family } from '../../shared/src/index.ts';
import { act, join, patch, state, getWorld, T0 } from './helpers.ts';

test('combat: all three counters work, equipment changes strengths, and matching stances give no bonus', () => {
  const attacker = newState('Attacker', T0),
    defender = newState('Defender', T0);
  for (const approach of Object.keys(COMBAT_APPROACHES) as CombatApproach[]) {
    defender.stance = COMBAT_APPROACHES[approach].beats;
    const win = combatMatchup(attacker, defender, approach);
    assert.equal(win.counter, 1);
    assert.equal(win.attack, combatStrength(attacker, approach) * 1.15);
    defender.stance = approach;
    assert.equal(combatMatchup(attacker, defender, approach).counter, 0);
    const counter = (Object.keys(COMBAT_APPROACHES) as CombatApproach[]).find(
      (a) => COMBAT_APPROACHES[a].beats === approach,
    )!;
    defender.stance = counter;
    assert.equal(combatMatchup(attacker, defender, approach).counter, -1);
  }
  attacker.eq.tool = { k: 'lockpick', q: 50, m: '', mn: '', u: 14 };
  assert.ok(combatStrength(attacker, 'ambush') > combatStrength(attacker, 'assault'));
  attacker.eq.weapon = { k: 'chopper', q: 99, m: '', mn: '', u: 80 };
  assert.ok(combatStrength(attacker, 'assault') > combatStrength(attacker, 'intimidation'));
});

const family = (name: string): Family => ({
  name,
  don: name,
  dn: name,
  tag: name,
  ts: 0,
  motto: '',
  crest: '',
});
const contribution = (
  fid: string,
  uid: string,
  start: number,
  role: 'muscle' | 'supplies' | 'intel',
  actions = 4,
): TurfDoc => ({
  d: operationWindow(start).d,
  fid,
  uid,
  p: 0,
  t: start,
  operation: { start, role, actions },
});

test('operations: coordinated small crews beat larger single-role crews, ties grant nothing, influence settles at close and expires', () => {
  const start = operationWindow(T0).start,
    d = operationWindow(start).d;
  const turf: Record<string, TurfDoc> = {
    a: contribution('small', 'a', start, 'muscle'),
    b: contribution('small', 'b', start, 'supplies'),
    c: contribution('small', 'c', start, 'intel'),
  };
  for (let i = 0; i < 20; i++) turf['large' + i] = contribution('large', 'l' + i, start, 'muscle');
  const world = { fams: { small: family('small'), large: family('large') }, turf };
  assert.deepEqual(operationScores(turf, start, d), { small: 150, large: 60 });
  assert.equal(turfOwner(world, d, start + OPERATION_DURATION - 1), null);
  assert.equal(turfOwner(world, d, start + OPERATION_DURATION)?.fid, 'small');
  assert.equal(turfScores(world, d, start + OPERATION_DURATION + 36 * HOUR).small, 75);
  assert.equal(turfOwner(world, d, start + OPERATION_DURATION + OPERATION_LIFETIME), null);
  turf.large1 = contribution('large', 'l1', start, 'supplies');
  turf.large2 = contribution('large', 'l2', start, 'intel');
  assert.equal(turfOwner(world, d, start + OPERATION_DURATION), null);
  // Ordinary activity still adds its own influence, independently of operation results.
  turf.work = { d, uid: 'a', fid: 'small', p: 40, t: start + OPERATION_DURATION };
  assert.equal(turfOwner(world, d, start + OPERATION_DURATION)?.pts, 40);
  assert.equal(operationWindow(start + OPERATION_DURATION).active, false);
  assert.equal(operationWindow(start + 8 * HOUR).active, true);
  assert.notEqual(operationWindow(start + 8 * HOUR).d, d);
});

for (const [label, make] of [
  ['memory', () => new MemoryStore()],
  ['sqlite', () => new SqliteStore(':memory:')],
] as const) {
  test(`[${label}] combat validates before spending, saves private stances and reports both outcomes`, async () => {
    const store = make();
    try {
      const a = await join(store, 'Attacker'),
        b = await join(store, 'Defender');
      assert.equal((await act(store, b.uid, 'stance', { stance: '__proto__' })).result.ok, false);
      assert.equal(
        (await act(store, b.uid, 'stance', { stance: 'assault' })).state.stance,
        'assault',
      );
      const invalid = await act(store, a.uid, 'mug', { tid: b.uid, approach: 'invalid' });
      assert.equal(invalid.result.ok, false);
      assert.equal(invalid.state.en, 100);
      const hit = await act(
        store,
        a.uid,
        'mug',
        { tid: b.uid, approach: 'intimidation' },
        { rid: 'fight' },
      );
      assert.equal(hit.result.ok, true, hit.result.msg);
      assert.match(hit.result.msg, /counter grants \+15% attack/);
      assert.match(hit.state.log[0].x, /Combat report/);
      assert.match((await state(store, b.uid)).log[0].x, /Attacker counter/);
      assert.equal(
        (await act(store, a.uid, 'mug', { tid: b.uid, approach: 'intimidation' }, { rid: 'fight' }))
          .state.en,
        90,
      );
      const world = await getWorld(store, ['players']);
      assert.equal('stance' in world.players![b.uid], false);
      // A stronger defender wins, but the attacker still gets a useful report.
      await patch(store, b.uid, (s) => {
        s.hosp = 0;
        s.xp = 4000;
      });
      const loss = await act(
        store,
        a.uid,
        'mug',
        { tid: b.uid, approach: 'assault' },
        { now: T0 + 4 * HOUR },
      );
      assert.equal(loss.result.ok, false);
      assert.match(loss.result.msg, /Combat report/);
    } finally {
      await store.close();
    }
  });

  test(`[${label}] operations enforce membership, windows, role locks, caps and retries`, async () => {
    const store = make();
    try {
      const start = operationWindow(T0 + 4 * DAY).start;
      const a = await join(store, 'Soldier', start - 3 * DAY);
      const request = { start, role: 'intel' };
      const run = (args = request, rid?: string) =>
        act(store, a.uid, 'fpush', args, { now: start, rid });
      assert.equal((await run()).result.ok, false, 'no family');
      await store.tx(async (tx) => {
        await tx.put('families', 'crew', family('Crew'));
        await tx.put('roster', 'crew_' + a.uid, {
          fid: 'crew',
          uid: a.uid,
          st: 'm',
          role: 'sol',
          ts: start,
          n: 'Soldier',
        });
      });
      assert.match((await run()).result.msg, /24 hours/);
      await store.tx(async (tx) => {
        const r = (await tx.get<any>('roster', 'crew_' + a.uid))!;
        r.ts = start - DAY;
        await tx.put('roster', 'crew_' + a.uid, r);
      });
      assert.equal((await run({ start: start - 8 * HOUR, role: 'intel' })).result.ok, false);
      assert.equal((await run({ start, role: 'constructor' })).result.ok, false);
      await patch(store, a.uid, (s) => {
        s.en = 9;
        s.t = start;
      });
      assert.equal((await run()).result.ok, false, 'insufficient energy');
      await patch(store, a.uid, (s) => {
        s.en = 100;
        s.hosp = start + HOUR;
      });
      assert.equal((await run()).result.ok, false, 'hospitalised');
      await patch(store, a.uid, (s) => {
        s.hosp = 0;
      });
      assert.equal((await run(request, 'first')).state.en, 90);
      assert.equal((await run(request, 'first')).state.en, 90, 'retry spends once');
      assert.equal((await run({ start, role: 'muscle' })).result.ok, false, 'role locked');
      await run();
      await run();
      await run();
      const capped = await run();
      assert.equal(capped.result.ok, false);
      assert.equal(capped.state.en, 60);
      const world = await getWorld(store, ['turf']);
      assert.equal(world.turf!['op_' + start + '_' + a.uid].operation?.actions, 4);
      assert.equal(
        (await act(store, a.uid, 'fpush', request, { now: start + HOUR })).result.ok,
        false,
        'closed window',
      );
    } finally {
      await store.close();
    }
  });
}

test('client: tactics and family operations show saved choices, role locks, standings and completed results', async () => {
  const load = (name: string) => import('../../client/' + name + '.js');
  const [client, clock, operations, players] = await Promise.all([
    load('core/state'),
    load('core/clock'),
    load('features/family/operations'),
    load('features/players/view'),
  ]);
  const start = operationWindow(T0).start;
  const player = newState('Soldier', start - 2 * DAY);
  player.stance = 'ambush';
  client.setCurrentPlayer({ uid: 'soldier', state: player });
  Object.assign(client.worldState, {
    players: {},
    fams: { crew: family('Crew') },
    roster: { member: { fid: 'crew', uid: 'soldier', st: 'm', ts: start - DAY } },
    turf: { ['op_' + start + '_soldier']: contribution('crew', 'soldier', start, 'intel') },
  });
  clock.synchronizeClock(start + 1000);
  try {
    const tactics = players.renderPlayers();
    assert.match(tactics, /id="combat-stance"/);
    assert.match(tactics, /value="ambush" selected/);
    const live = operations.renderOperations('crew');
    assert.match(live, /Live standings/);
    assert.match(live, /Your role: Intelligence/);
    assert.match(live, /4\/4 contributions/);
    assert.equal((live.match(/ disabled/g) || []).length, 3, 'all contribution buttons are capped');
    clock.synchronizeClock(start + HOUR + 1000);
    const ended = operations.renderOperations('crew');
    assert.match(ended, /Crew won the last operation with 20 points/);
    assert.match(ended, /Next operation/);
    assert.doesNotMatch(ended, /data-a="fpush"/);
  } finally {
    clock.synchronizeClock(Date.now());
  }
});
