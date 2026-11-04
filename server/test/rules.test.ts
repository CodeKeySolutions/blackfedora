import { createLegacyPlayer } from './helpers.ts';
import { getSessionPlayerId } from '../src/auth.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MemoryStore } from '../src/store/memory.ts';
import { SqliteStore } from '../src/store/sqlite.ts';
import type { Store } from '../src/store/types.ts';

import { skey } from '../../shared/src/index.ts';
import { act, getWorld, join, patch, state, T0, HOUR } from './helpers.ts';

const stores: [string, () => Store][] = [
  ['memory', () => new MemoryStore()],
  ['sqlite', () => new SqliteStore(':memory:')],
];

for (const [label, make] of stores) {
  const t = (name: string, fn: (store: Store) => Promise<void>) =>
    test(`[${label}] ${name}`, async () => {
      const s = make();
      try {
        await fn(s);
      } finally {
        await s.close();
      }
    });

  t('registration: names are unique, tokens authenticate', async (store) => {
    const a = await join(store, 'Vito');
    assert.equal(await getSessionPlayerId(store, a.token), a.uid);
    assert.equal(await getSessionPlayerId(store, 'nope-nope-nope-nope-nope'), null);
    const dup = await createLegacyPlayer(store, 'vito');
    assert.ok('error' in dup);
    assert.ok('error' in (await createLegacyPlayer(store, 'x')));
  });

  t('hustle spends energy, pays out, and a retried request id is applied once', async (store) => {
    const { uid } = await join(store, 'Alfonso');
    const o1 = await act(store, uid, 'hustle', { d: 'docks' }, { rid: 'r1' });
    assert.ok(o1.result.ok, o1.result.msg);
    const s1 = o1.state;
    assert.ok(s1.en <= 95.01 && s1.en > 94);
    const o2 = await act(store, uid, 'hustle', { d: 'docks' }, { rid: 'r1' });
    assert.equal((o2 as any).replay, true);
    assert.equal(o2.state.en, s1.en);
    assert.equal(o2.state.cash, s1.cash);
    const o3 = await act(store, uid, 'hustle', { d: 'docks' }, { rid: 'r2' });
    assert.ok(o3.state.en < s1.en);
  });

  t('crafting finishes later, stamps the maker, and identical pieces stack', async (store) => {
    const { uid } = await join(store, 'Dutch');
    await patch(store, uid, (S) => {
      S.inv.find((i) => i.k === 'corn')!.n += 3;
      S.inv.find((i) => i.k === 'herb')!.n += 1;
    });
    const r = await act(store, uid, 'craft', { r: 'whiskey', n: 2 });
    assert.ok(r.result.ok, r.result.msg);
    assert.equal(
      (await state(store, uid, T0 + 3 * HOUR + 1000)).inv.filter((i) => i.k === 'whiskey').length,
      0,
    );
    const later = await state(store, uid, T0 + 3 * HOUR + 10 * 60_000);
    const w = later.inv.filter((i) => i.k === 'whiskey');
    assert.equal(
      w.reduce((a, i) => a + i.n, 0),
      2,
    );
    assert.equal(w[0].m, uid);
    assert.equal(w[0].mn, 'Dutch');
    assert.equal(w.length, 1, 'same quality stacks');
  });

  t(
    'a market sale moves goods and money, takes the 5% cut, and credits the seller directly',
    async (store) => {
      const a = await join(store, 'Seller'),
        b = await join(store, 'Buyer');
      await patch(store, a.uid, (S) => {
        S.inv.push({ k: 'knuckles', q: 70, m: a.uid, mn: 'Seller', u: 30, n: 1 });
      });
      const total0 = (await state(store, a.uid)).cash + (await state(store, b.uid)).cash;
      const l = await act(store, a.uid, 'list', {
        key: skey({ k: 'knuckles', q: 70, m: a.uid, u: 30 }),
        n: 1,
        price: 200,
      });
      assert.ok(l.result.ok, l.result.msg);
      const world = await getWorld(store, ['market']);
      const id = Object.keys(world.market!)[0];
      const r = await act(store, b.uid, 'buy', { id, qty: 1 });
      assert.ok(r.result.ok, r.result.msg);
      const A = await state(store, a.uid),
        B = await state(store, b.uid);
      assert.equal(B.cash, 400 - 200);
      assert.equal(A.cash, 400 + 190);
      assert.equal(A.cash + B.cash, total0 - 10, 'only the 5% fee leaves the economy');
      const piece = B.inv.find((i) => i.k === 'knuckles')!;
      assert.equal(piece.mn, 'Seller');
      assert.ok(A.log[0].x.includes('Sold 1×'));
      assert.equal(Object.keys((await getWorld(store, ['market'])).market!).length, 0);
    },
  );

  t('two buyers racing for one listing: exactly one wins, nothing is duplicated', async (store) => {
    const a = await join(store, 'Seller'),
      b = await join(store, 'Buyer1'),
      c = await join(store, 'Buyer2');
    await patch(store, a.uid, (S) => {
      S.inv.push({ k: 'revolver', q: 60, m: a.uid, mn: 'Seller', u: 60, n: 1 });
    });
    await act(store, a.uid, 'list', {
      key: skey({ k: 'revolver', q: 60, m: a.uid, u: 60 }),
      n: 1,
      price: 100,
    });
    const id = Object.keys((await getWorld(store, ['market'])).market!)[0];
    const [r1, r2] = await Promise.all([
      act(store, b.uid, 'buy', { id, qty: 1 }),
      act(store, c.uid, 'buy', { id, qty: 1 }),
    ]);
    assert.equal([r1, r2].filter((r) => r.result.ok).length, 1);
    const owned =
      (await state(store, b.uid)).inv.filter((i) => i.k === 'revolver').length +
      (await state(store, c.uid)).inv.filter((i) => i.k === 'revolver').length;
    assert.equal(owned, 1);
  });

  t(
    'requests: escrow on posting, delivery to the requester, payment to the filler',
    async (store) => {
      const req = await join(store, 'Requester'),
        fil = await join(store, 'Filler');
      const p = await act(store, req.uid, 'order', { k: 'scrap', minQ: 0, n: 4, price: 10 });
      assert.ok(p.result.ok, p.result.msg);
      assert.equal(p.state.cash, 360);
      const id = Object.keys((await getWorld(store, ['orders'])).orders!)[0];
      const f = await act(store, fil.uid, 'fill', { id, n: 4 });
      assert.ok(f.result.ok, f.result.msg);
      const R = await state(store, req.uid),
        F = await state(store, fil.uid);
      assert.equal(R.inv.find((i) => i.k === 'scrap')!.n, 6 + 4);
      assert.equal(F.cash, 400 + 40 - 1);
      assert.equal(Object.keys((await getWorld(store, ['orders'])).orders!).length, 0);
    },
  );

  t(
    'mugging takes cash directly, hospitalises the victim and collects bounties; new arrivals are protected',
    async (store) => {
      const a = await join(store, 'Mugger'),
        v = await join(store, 'Victim'),
        p = await join(store, 'Poster');
      await patch(store, a.uid, (S) => {
        S.xp = 40 * 25;
      });
      await patch(store, v.uid, (S) => {
        S.cash = 1000;
      });
      await patch(store, p.uid, (S) => {
        S.cash = 5000;
      });
      const early = await act(store, a.uid, 'mug', { tid: v.uid }, { now: T0 + 30 * 60_000 });
      assert.equal(early.result.ok, false);
      assert.match(early.result.msg, /just arrived/);
      await act(store, p.uid, 'bounty', { tid: v.uid, amt: 1000 });
      const hit = await act(store, a.uid, 'mug', { tid: v.uid });
      assert.ok(hit.result.ok, hit.result.msg);
      const V = await state(store, v.uid);
      assert.ok(V.cash < 1000 && V.hosp > T0 + 3 * HOUR);
      assert.ok(V.log[0].x.includes('mugged you'));
      assert.ok(hit.state.cash > 400 + 1000, 'attacker also collected the 1000 bounty');
      assert.equal(
        (await getWorld(store, ['bounties'])).bounties &&
          Object.keys((await getWorld(store, ['bounties'])).bounties!).length,
        0,
      );
      const again = await act(store, a.uid, 'mug', { tid: v.uid });
      assert.equal(again.result.ok, false);
    },
  );

  t(
    'families: founding, joining, turf points, street tax paid to the Don, and a turf-flip headline',
    async (store) => {
      const don = await join(store, 'TheDon'),
        mem = await join(store, 'Soldier'),
        out = await join(store, 'Outsider');
      await patch(store, don.uid, (S) => {
        S.xp = 40 * 4;
        S.cash = 9000;
        S.en = 100;
      });
      const f = await act(store, don.uid, 'fnew', { name: 'Marrow Kings', tag: 'mk' });
      assert.ok(f.result.ok, f.result.msg);
      const fid = Object.keys((await getWorld(store, ['fams'])).fams!)[0];
      assert.ok((await act(store, mem.uid, 'fapply', { id: fid })).result.ok);
      assert.ok((await act(store, don.uid, 'fok', { id: fid + '_' + mem.uid })).result.ok);
      // build turf in the docks until the family holds it
      for (let i = 0; i < 14; i++) {
        await patch(store, don.uid, (S) => {
          S.en = 100;
        });
        await act(store, don.uid, 'hustle', { d: 'docks' });
      }
      const feed = (await getWorld(store, ['feed'])).feed!;
      assert.ok(
        feed.some((e) => e.k === 'turf' && e.x.includes('The Docks')),
        'turf flip headline',
      );
      const donBefore = (await state(store, don.uid)).cash;
      const o = await act(store, out.uid, 'hustle', { d: 'docks' });
      assert.ok(o.result.msg.includes('street tax'), o.result.msg);
      assert.ok((await state(store, don.uid)).cash > donBefore, 'Don was paid directly');
      const insider = await act(store, mem.uid, 'hustle', { d: 'docks' });
      assert.ok(!insider.result.msg.includes('street tax'));
      // only the Don may set the crest, and bad art is refused
      assert.equal(
        (
          await act(store, mem.uid, 'artuse', {
            kind: 'crest',
            inner: '<rect width="5" height="5" fill="#000"/>',
          })
        ).result.ok,
        false,
      );
      assert.equal(
        (await act(store, don.uid, 'artuse', { kind: 'crest', inner: '<script>alert(1)</script>' }))
          .result.ok,
        false,
      );
      assert.ok(
        (
          await act(store, don.uid, 'artuse', {
            kind: 'crest',
            inner: '<rect width="5" height="5" fill="#000"/>',
          })
        ).result.ok,
      );
      assert.ok((await getWorld(store, ['fams'])).fams![fid].crest.includes('<rect'));
    },
  );

  t('a thrown error rolls the whole action back', async (store) => {
    await store.tx(async (tx) => {
      await tx.put('x', 'a', { v: 1 });
    });
    await assert.rejects(
      store.tx(async (tx) => {
        await tx.put('x', 'a', { v: 2 });
        await tx.put('x', 'b', { v: 3 });
        throw new Error('boom');
      }),
    );
    await store.tx(async (tx) => {
      assert.deepEqual(await tx.get('x', 'a'), { v: 1 });
      assert.equal(await tx.get('x', 'b'), undefined);
      assert.deepEqual(
        (await tx.list('x', { where: { v: 1 } })).map((r) => r.id),
        ['a'],
      );
    });
  });
}
