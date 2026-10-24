import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { join } from './helpers.ts';
import { MemoryLimiter } from '../src/limits.ts';
import { tokenHash } from '../src/auth.ts';

async function boot() {
  const store = new MemoryStore();
  const app = createApp({ store, registerLimiter: new MemoryLimiter(100, 1), loginLimiter: new MemoryLimiter(100, 1) });
  await new Promise<void>(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  const call = async (path: string, auth?: string, body?: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (auth) { if (auth.includes('=')) headers.cookie = auth; else headers.authorization = 'Bearer ' + auth; }
    const res = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], json: await res.json().catch(() => null) as any };
  };
  const account = async (name: string) => {
    const r = await call('/api/register', undefined, { name, username: name, password: 'a strong password' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { uid: r.json.uid as string, cookie: r.cookie! };
  };
  const mod = async (cookie: string, a: string, args: Record<string, unknown>) => (await call('/api/mod', cookie, { a, args })).json?.result;
  const setRoles = (username: string, roles: string[]) => store.tx(async tx => {
    const a = await tx.get('accounts', username, { lock: true });
    await tx.put('accounts', username, { ...a, roles });
  });
  return { store, call, account, mod, setRoles, close: async () => { app.close(); await store.close(); } };
}

test('moderation: only staff see the panel; staff roles come from accounts.roles', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), joe = await s.account('Joe');
    await s.setRoles('boss', ['superadmin', 'beta']);
    assert.deepEqual((await s.call('/api/me', joe.cookie)).json.roles, []);
    assert.deepEqual((await s.call('/api/me', boss.cookie)).json.roles, ['superadmin']);
    assert.equal((await s.call('/api/mod', joe.cookie)).status, 403);
    assert.equal((await s.call('/api/mod', joe.cookie, { a: 'ban', args: { uid: boss.uid, hours: 0, reason: 'nope' } })).status, 403);
    assert.equal((await s.call('/api/mod', boss.cookie)).status, 200);
  } finally { await s.close(); }
});

test('moderation: a ban ends live sessions and login, and is logged; unban restores access', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), joe = await s.account('Joe');
    await s.setRoles('boss', ['admin']);
    const legacy = await join(s.store, 'Oldtimer', Date.now());
    assert.equal((await s.mod(boss.cookie, 'ban', { uid: joe.uid, hours: 0, reason: '' })).ok, false, 'reason required');
    assert.equal((await s.mod(boss.cookie, 'ban', { uid: boss.uid, hours: 0, reason: 'self' })).ok, false, 'no self-ban');
    assert.ok((await s.mod(boss.cookie, 'ban', { uid: joe.uid, hours: 24, reason: 'scamming' })).ok);
    assert.equal((await s.call('/api/me', joe.cookie)).status, 401, 'existing session revoked');
    assert.equal((await s.call('/api/act', joe.cookie, { a: 'hustle', args: { d: 'docks' } })).status, 401);
    const login = await s.call('/api/login', undefined, { username: 'joe', password: 'a strong password' });
    assert.equal(login.status, 401);
    assert.match(login.json.error, /banned until .*scamming/);

    // Legacy token players without an account lose their token too
    assert.ok((await s.mod(boss.cookie, 'ban', { uid: legacy.uid, hours: 0, reason: 'botting' })).ok);
    assert.equal((await s.call('/api/me', legacy.token)).status, 401);
    // Any session that still exists is refused while the ban lasts
    await s.store.tx(tx => tx.put('auth', tokenHash(legacy.token), { uid: legacy.uid }));
    const me = await s.call('/api/me', legacy.token);
    assert.equal(me.status, 403);
    assert.equal(me.json.error, 'banned');
    assert.match(me.json.msg, /botting/);

    const panel = (await s.call('/api/mod', boss.cookie)).json;
    assert.equal(panel.sanctions.length, 2);
    assert.deepEqual(panel.log.map((e: any) => e.a), ['ban', 'ban']);
    assert.equal(panel.log[1].reason, 'scamming');

    assert.ok((await s.mod(boss.cookie, 'unban', { uid: joe.uid, reason: 'appeal accepted' })).ok);
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: 'a strong password' })).status, 200);

    // "banned" in accounts.roles blocks login and existing sessions too
    const fresh = (await s.call('/api/login', undefined, { username: 'joe', password: 'a strong password' })).cookie!;
    await s.setRoles('joe', ['banned']);
    assert.equal((await s.call('/api/me', fresh)).status, 403);
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: 'a strong password' })).status, 401);
  } finally { await s.close(); }
});

test('moderation: mutes stop chat; mods can delete chat and rename, but cannot touch admins or roles', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), mia = await s.account('Mia'), joe = await s.account('Joe');
    await s.setRoles('boss', ['admin']);
    assert.equal((await s.mod(mia.cookie, 'mute', { uid: joe.uid, hours: 1, reason: 'spam' })).ok, false, 'not staff yet');
    assert.equal((await s.mod(boss.cookie, 'role', { uid: mia.uid, role: 'admin', on: true, reason: 'trusted' })).ok, false, 'only superadmins make admins');
    assert.ok((await s.mod(boss.cookie, 'role', { uid: mia.uid, role: 'moderator', on: true, reason: 'trusted' })).ok);
    assert.deepEqual((await s.call('/api/me', mia.cookie)).json.roles, ['moderator']);
    assert.equal((await s.mod(mia.cookie, 'role', { uid: joe.uid, role: 'moderator', on: true, reason: 'pls' })).ok, false, 'mods cannot grant roles');
    assert.equal((await s.mod(mia.cookie, 'ban', { uid: boss.uid, hours: 0, reason: 'coup' })).ok, false, 'mods cannot ban admins');

    const say = async (text: string) => (await s.call('/api/act', joe.cookie, { a: 'chat', args: { text } })).json.result;
    assert.ok((await say('hello')).ok);
    let chat = (await s.call('/api/world?topics=chat', boss.cookie)).json.chat;
    assert.ok((await s.mod(mia.cookie, 'delchat', { id: chat[0].id, reason: 'rude' })).ok);
    chat = (await s.call('/api/world?topics=chat', boss.cookie)).json.chat;
    assert.equal(chat.length, 0);

    assert.ok((await s.mod(mia.cookie, 'mute', { uid: joe.uid, hours: 1, reason: 'spam' })).ok);
    await new Promise(r => setTimeout(r, 2100)); // chat cooldown
    const muted = await say('still here');
    assert.equal(muted.ok, false);
    assert.match(muted.msg, /muted .*spam/);
    assert.ok((await s.mod(mia.cookie, 'unmute', { uid: joe.uid, reason: 'served' })).ok);
    assert.ok((await say('sorry')).ok);

    assert.equal((await s.mod(mia.cookie, 'rename', { uid: joe.uid, name: 'Mia', reason: 'x' + 'yz' })).ok, false, 'alias taken');
    assert.ok((await s.mod(mia.cookie, 'rename', { uid: joe.uid, name: 'Joseph', reason: 'offensive alias' })).ok);
    const players = (await s.call('/api/world?topics=players', boss.cookie)).json.players;
    assert.equal(players[joe.uid].name, 'Joseph');
    assert.equal((await s.call('/api/me', joe.cookie)).json.state.name, 'Joseph');
    // The old alias is free again
    assert.equal((await s.call('/api/register', undefined, { name: 'Joe', username: 'joe2', password: 'a strong password' })).status, 200);

    const log = (await s.call('/api/mod', boss.cookie)).json.log.map((e: any) => e.a);
    assert.deepEqual(log, ['rename', 'unmute', 'mute', 'delchat', 'addmoderator']);
  } finally { await s.close(); }
});

test('moderation: the word filter stars chat, refuses links and bad names, and admins can edit it', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), mia = await s.account('Mia'), joe = await s.account('Joe');
    await s.setRoles('boss', ['admin']); await s.setRoles('mia', ['moderator']);
    const say = async (who: string, text: string) => (await s.call('/api/act', who, { a: 'chat', args: { text } })).json.result;
    assert.ok((await say(joe.cookie, 'what the Sh1t is this')).ok);
    let chat = (await s.call('/api/world?topics=chat', boss.cookie)).json.chat;
    assert.equal(chat[0].x, 'what the S*** is this');
    await new Promise(r => setTimeout(r, 2100));
    assert.match((await say(joe.cookie, 'cheap cash at www.scam.example')).msg, /Links are not allowed/);
    const bad = await s.call('/api/register', undefined, { name: 'B1tch Boss', username: 'badname', password: 'a strong password' });
    assert.equal(bad.status, 400);
    assert.match(bad.json.error, /different alias/);
    assert.equal((await s.call('/api/register', undefined, { name: 'Bassman', username: 'bassman', password: 'a strong password' })).status, 200, 'no false positive');

    assert.equal((await s.mod(mia.cookie, 'filter', { words: 'grape', reason: 'test' })).ok, false, 'admins only');
    assert.ok((await s.mod(boss.cookie, 'filter', { words: 'Grape, b4nana shit', links: false, reason: 'tuning' })).ok);
    const panel = (await s.call('/api/mod', boss.cookie)).json;
    assert.deepEqual(panel.filter, { words: ['banana', 'grape', 'shit'], links: false });
    assert.match(panel.log[0].detail, /added banana grape; removed .*fuck.*; links allowed/);
    await new Promise(r => setTimeout(r, 2100));
    assert.ok((await say(joe.cookie, 'grapes and GRAPE, see www.ok.example')).ok);
    chat = (await s.call('/api/world?topics=chat', boss.cookie)).json.chat;
    assert.equal(chat[0].x, 'grapes and G****, see www.ok.example');
  } finally { await s.close(); }
});

test('moderation: players report people and messages; staff see and close reports; ignore is per player', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), joe = await s.account('Joe'), ann = await s.account('Ann');
    await s.setRoles('boss', ['moderator']);
    const act = async (who: string, a: string, args: Record<string, unknown>) => (await s.call('/api/act', who, { a, args })).json;
    assert.ok((await act(joe.cookie, 'chat', { text: 'send me your cash' })).result.ok);
    const mid = (await s.call('/api/world?topics=chat', ann.cookie)).json.chat[0].id;

    assert.equal((await act(ann.cookie, 'report', { mid, why: '' })).result.ok, false, 'needs a reason');
    assert.equal((await act(joe.cookie, 'report', { mid, why: 'me?' })).result.ok, false, 'not yourself');
    assert.ok((await act(ann.cookie, 'report', { mid, why: 'begging for money' })).result.ok);
    assert.match((await act(ann.cookie, 'report', { tid: joe.uid, why: 'again' })).result.msg, /just sent a report/);

    assert.equal((await s.call('/api/mod', ann.cookie)).status, 403);
    let reports = (await s.call('/api/mod', boss.cookie)).json.reports;
    assert.equal(reports.length, 1);
    assert.deepEqual({ tn: reports[0].tn, byn: reports[0].byn, text: reports[0].text, why: reports[0].why }, { tn: 'Joe', byn: 'Ann', text: 'send me your cash', why: 'begging for money' });
    assert.ok((await s.mod(boss.cookie, 'resolve', { id: reports[0].id, reason: 'warned him' })).ok);
    assert.equal((await s.mod(boss.cookie, 'resolve', { id: reports[0].id, reason: 'again' })).ok, false);
    const panel = (await s.call('/api/mod', boss.cookie)).json;
    assert.equal(panel.reports.length, 0);
    assert.equal(panel.log[0].a, 'resolve');

    const ign = await act(ann.cookie, 'ignore', { tid: joe.uid, on: true });
    assert.ok(ign.result.ok);
    assert.deepEqual(ign.state.ign, [joe.uid]);
    assert.equal((await act(ann.cookie, 'ignore', { tid: ann.uid, on: true })).result.ok, false);
    assert.deepEqual((await act(ann.cookie, 'ignore', { tid: joe.uid, on: false })).state.ign, []);
  } finally { await s.close(); }
});
