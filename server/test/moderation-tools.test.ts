import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';
import { patch } from './helpers.ts';
import { skey } from '../../shared/src/index.ts';

/** A server behind a pretend proxy, so each test player can come from their own address. */
async function boot() {
  const store = new MemoryStore();
  const app = createApp({ store, trustProxy: true, registerLimiter: new MemoryLimiter(100, 1), loginLimiter: new MemoryLimiter(100, 1), actionLimiter: new MemoryLimiter(1000, 100) });
  await new Promise<void>(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  const call = async (path: string, who?: { cookie?: string; ip: string }, body?: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'application/json', 'x-forwarded-for': who?.ip || '10.0.0.1' };
    if (who?.cookie) headers.cookie = who.cookie;
    const res = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], json: await res.json().catch(() => null) as any };
  };
  const account = async (name: string, ip: string) => {
    const r = await call('/api/register', { ip }, { name, username: name, password: 'a strong password' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { uid: r.json.uid as string, cookie: r.cookie!, ip };
  };
  const setRoles = (username: string, roles: string[]) => store.tx(async tx => {
    const a = await tx.get('accounts', username, { lock: true });
    await tx.put('accounts', username, { ...a, roles });
  });
  const act = async (who: { cookie: string; ip: string }, a: string, args: Record<string, unknown>) => (await call('/api/act', who, { a, args })).json;
  const mod = async (who: { cookie: string; ip: string }, a: string, args: Record<string, unknown>) => (await call('/api/mod', who, { a, args })).json?.result;
  const inspect = async (who: { cookie: string; ip: string }, uid: string) => (await call('/api/mod/player?uid=' + uid, who)).json;
  return { store, call, account, setRoles, act, mod, inspect, close: async () => { app.close(); await store.close(); } };
}

test('tools: staff clear portraits and crests', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss', '10.0.0.1'), joe = await s.account('Joe', '10.0.0.2');
    await s.setRoles('boss', ['moderator']);
    await patch(s.store, joe.uid, S => { S.art = '<circle cx="60" cy="60" r="30"></circle>'; });
    assert.equal((await s.inspect(boss, joe.uid)).hasPortrait, true);
    assert.ok((await s.mod(boss, 'clearart', { uid: joe.uid, reason: 'offensive drawing' })).ok);
    assert.equal((await s.call('/api/me', joe)).json.state.art, '');
    assert.equal((await s.mod(boss, 'clearart', { uid: joe.uid, reason: 'again' })).ok, false);

    await s.store.tx(tx => tx.put('families', 'f1', { name: 'Rats', tag: 'RAT', don: joe.uid, dn: 'Joe', ts: 1, motto: '', crest: '<rect></rect>' }));
    assert.ok((await s.mod(boss, 'clearcrest', { fid: 'f1', reason: 'rude crest' })).ok);
    assert.equal((await s.call('/api/world?topics=fams', boss)).json.fams.f1.crest, '');
    const log = (await s.call('/api/mod', boss)).json.log.map((e: any) => e.a);
    assert.deepEqual(log, ['clearcrest', 'clearart']);
  } finally { await s.close(); }
});

test('tools: trades land in the history, and staff can reverse them', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss', '10.0.0.1'), joe = await s.account('Joe', '10.0.0.2'), ann = await s.account('Ann', '10.0.0.3');
    await s.setRoles('boss', ['moderator']);
    // Joe sends Ann two scrap, then Ann buys Joe's brass on the market
    const scrap = (await s.call('/api/me', joe)).json.state.inv.find((i: any) => i.k === 'scrap');
    assert.ok((await s.act(joe, 'send', { to: ann.uid, key: skey(scrap), n: 2 })).result.ok);
    const brass = (await s.call('/api/me', joe)).json.state.inv.find((i: any) => i.k === 'brass');
    assert.ok((await s.act(joe, 'list', { key: skey(brass), n: 1, price: 100 })).result.ok, 'listed');
    const lid = Object.keys((await s.call('/api/world?topics=market', ann)).json.market)[0];
    assert.ok((await s.act(ann, 'buy', { id: lid, qty: 1 })).result.ok);

    const info = await s.inspect(boss, joe.uid);
    assert.deepEqual(info.ledger.map((e: any) => e.k), ['buy', 'send']);
    const annCash = (await s.call('/api/me', ann)).json.state.cash, joeCash = (await s.call('/api/me', joe)).json.state.cash;

    assert.ok((await s.mod(boss, 'undo', { id: info.ledger[0].id, reason: 'scam' })).ok);
    const annAfter = (await s.call('/api/me', ann)).json.state, joeAfter = (await s.call('/api/me', joe)).json.state;
    assert.equal(annAfter.cash, annCash + 100, 'buyer refunded the full price');
    const brassCount = (st: any) => st.inv.filter((i: any) => i.k === 'brass').reduce((n: number, i: any) => n + i.n, 0);
    assert.equal(brassCount(annAfter), 2, 'item taken back from buyer (back to the starter two)');
    assert.equal(joeAfter.cash, joeCash - 95, 'seller loses what they received');
    assert.equal(joeAfter.inv.find((i: any) => i.k === 'brass').n, 2, 'item returned to seller');
    assert.match((await s.mod(boss, 'undo', { id: info.ledger[0].id, reason: 'again' })).msg, /already reversed/);

    // Ann already spent part of the gift: the reversal takes what is left and says what was missing
    const annScrap = annAfter.inv.find((i: any) => i.k === 'scrap');
    assert.ok((await s.mod(boss, 'takeitem', { uid: ann.uid, key: skey(annScrap), n: 7, reason: 'test removal' })).ok);
    const partial = await s.mod(boss, 'undo', { id: info.ledger[1].id, reason: 'gift to alt' });
    assert.ok(partial.ok);
    assert.match(partial.msg, /partly: Ann was missing 1× scrap/);

    // Cash corrections: mods take, only admins give
    assert.ok((await s.mod(boss, 'adjust', { uid: ann.uid, cash: -50, reason: 'exploit' })).ok);
    assert.equal((await s.mod(boss, 'adjust', { uid: ann.uid, cash: 50, reason: 'refund' })).ok, false);
    await s.setRoles('boss', ['admin']);
    assert.ok((await s.mod(boss, 'adjust', { uid: ann.uid, cash: 50, reason: 'refund' })).ok);
    const history = (await s.inspect(boss, ann.uid)).history.map((e: any) => e.a);
    assert.deepEqual(history, ['adjust', 'adjust', 'takeitem', 'undo']);
  } finally { await s.close(); }
});

test('tools: shared addresses are flagged; admins ban addresses, which blocks sign-up, login and play', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss', '10.0.0.1'), mia = await s.account('Mia', '10.0.0.5');
    const joe = await s.account('Joe', '10.0.0.2'), alt = await s.account('Joealt', '10.0.0.2');
    await s.setRoles('boss', ['admin']); await s.setRoles('mia', ['moderator']);

    const asMod = await s.inspect(mia, joe.uid);
    assert.deepEqual(asMod.shared.map((x: any) => x.name), ['Joealt']);
    assert.equal(asMod.addresses[0].ip, undefined, 'moderators do not see addresses');
    const asAdmin = await s.call('/api/mod', boss);
    assert.deepEqual(asAdmin.json.sharedIps.map((g: any) => [g.ip, g.players.map((p: any) => p.name).sort()]), [['10.0.0.2', ['Joe', 'Joealt']]]);
    assert.equal((await s.call('/api/mod', mia)).json.sharedIps[0].ip, '');

    assert.equal((await s.mod(mia, 'ipban', { ip: '10.0.0.2', reason: 'alts' })).ok, false, 'admins only');
    assert.equal((await s.mod(boss, 'ipban', { ip: '10.0.0.1', reason: 'oops' })).ok, false, 'not your own address');
    assert.ok((await s.mod(boss, 'ban', { uid: joe.uid, hours: 0, ips: true, reason: 'alt farming' })).ok);
    assert.equal((await s.call('/api/me', alt)).status, 403, 'the alt on the same address is blocked too');
    const signup = await s.call('/api/register', { ip: '10.0.0.2' }, { name: 'Newguy', username: 'newguy', password: 'a strong password' });
    assert.equal(signup.status, 403);
    const login = await s.call('/api/login', { ip: '10.0.0.2' }, { username: 'joealt', password: 'a strong password' });
    assert.match(login.json.error, /network address has been banned/);
    assert.equal((await s.call('/api/me', { cookie: alt.cookie, ip: '10.0.0.9' })).status, 200, 'the same session elsewhere still works');
    assert.deepEqual((await s.call('/api/mod', boss)).json.ipbans.map((b: any) => b.ip), ['10.0.0.2']);

    assert.ok((await s.mod(boss, 'ipunban', { ip: '10.0.0.2', reason: 'cleared' })).ok);
    assert.equal((await s.call('/api/login', { ip: '10.0.0.2' }, { username: 'joealt', password: 'a strong password' })).status, 200);
  } finally { await s.close(); }
});
