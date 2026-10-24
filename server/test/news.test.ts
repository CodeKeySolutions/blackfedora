import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';
import { OPEN_MAX, runNewsAction } from '../src/news.ts';

async function boot() {
  const store = new MemoryStore();
  const app = createApp({ store, registerLimiter: new MemoryLimiter(100, 1), loginLimiter: new MemoryLimiter(100, 1) });
  await new Promise<void>(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  const call = async (path: string, cookie?: string, body?: unknown) => {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (cookie) headers.cookie = cookie;
    const res = await fetch(base + path, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, cookie: res.headers.get('set-cookie')?.split(';')[0], json: await res.json().catch(() => null) as any };
  };
  const account = async (name: string) => {
    const r = await call('/api/register', undefined, { name, username: name, password: 'a strong password' });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { uid: r.json.uid as string, cookie: r.cookie! };
  };
  const news = async (cookie: string, a: string, args: Record<string, unknown>) => call('/api/news', cookie, { a, args });
  const setRoles = (username: string, roles: string[]) => store.tx(async tx => {
    const a = await tx.get('accounts', username, { lock: true });
    await tx.put('accounts', username, { ...a, roles });
  });
  const paper = async (cookie: string) => (await call('/api/world?topics=news', cookie)).json.news as any[];
  return { store, call, account, news, setRoles, paper, close: async () => { app.close(); await store.close(); } };
}

const story = { title: 'Fire at the Docks', body: 'A warehouse on Pier 9 went up in flames last night. Nobody saw a thing.' };

test('news: only newsagents and staff can publish; articles reach every player and the audit log', async () => {
  const s = await boot();
  try {
    const ink = await s.account('Inky'), joe = await s.account('Joe'), mod = await s.account('Moddy');
    await s.setRoles('inky', ['newsagent']);
    await s.setRoles('moddy', ['moderator']);
    assert.deepEqual((await s.call('/api/me', ink.cookie)).json.roles, ['newsagent']);

    const denied = await s.news(joe.cookie, 'post', story);
    assert.equal(denied.status, 403);
    assert.equal(denied.json.result.ok, false);

    const posted = await s.news(ink.cookie, 'post', story);
    assert.equal(posted.status, 200);
    assert.ok(posted.json.result.ok, posted.json.result.msg);
    const seen = await s.paper(joe.cookie);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].title, 'Fire at the Docks');
    assert.equal(seen[0].byn, 'Inky');

    assert.ok((await s.news(mod.cookie, 'post', { title: 'City Hall Notice', body: 'The mayor reminds every citizen that gambling is illegal.' })).json.result.ok, 'staff can write');
    assert.equal((await s.paper(joe.cookie))[0].title, 'City Hall Notice', 'newest first');

    const log = (await s.call('/api/mod', mod.cookie)).json.log;
    assert.deepEqual(log.map((e: any) => e.a), ['news', 'news']);
  } finally { await s.close(); }
});

test('news: validation, word filter, links, mute and the one-minute press cooldown', async () => {
  const s = await boot();
  try {
    const ink = await s.account('Inky'), boss = await s.account('Boss');
    await s.setRoles('inky', ['newsagent']);
    await s.setRoles('boss', ['admin']);
    const post = async (args: Record<string, unknown>) => (await s.news(ink.cookie, 'post', args)).json.result;
    assert.match((await post({ title: 'Hi', body: story.body })).msg, /headline/);
    assert.match((await post({ title: story.title, body: 'too short' })).msg, /20 characters/);
    assert.match((await post({ title: story.title, body: 'Read all about it at www.example.com tonight.' })).msg, /Links/);
    assert.match((await post({ title: 'Sh1t hits the fan', body: story.body })).msg, /language/);
    assert.equal((await s.paper(ink.cookie)).length, 0);

    assert.ok((await post(story)).ok);
    assert.match((await post({ ...story, title: 'Second edition' })).msg, /Wait a minute/);

    assert.ok((await s.call('/api/mod', boss.cookie, { a: 'mute', args: { uid: ink.uid, hours: 1, reason: 'spam' } })).json.result.ok);
    const t = Date.now() + 120_000;
    assert.match((await runNewsAction(s.store, ink.uid, 'post', { ...story, title: 'Muted news' }, t)).msg, /muted/);
  } finally { await s.close(); }
});

test('news: authors pull their own articles, staff pull anyone\'s, others cannot', async () => {
  const s = await boot();
  try {
    const ink = await s.account('Inky'), other = await s.account('Penny'), mod = await s.account('Moddy'), joe = await s.account('Joe');
    await s.setRoles('inky', ['newsagent']);
    await s.setRoles('penny', ['newsagent']);
    await s.setRoles('moddy', ['moderator']);
    assert.ok((await s.news(ink.cookie, 'post', story)).json.result.ok);
    assert.ok((await s.news(other.cookie, 'post', { title: 'Rail Strike Looms', body: 'Workers at the yards say they will walk out on Monday.' })).json.result.ok);
    // Posts may share a timestamp; identify authors without relying on tie order.
    const paper = await s.paper(joe.cookie);
    const penny = paper.find(post => post.by === other.uid)!;
    const inky = paper.find(post => post.by === ink.uid)!;

    assert.equal((await s.news(joe.cookie, 'remove', { id: inky.id })).status, 403);
    assert.equal((await s.news(other.cookie, 'remove', { id: inky.id })).status, 403, 'reporters cannot pull each other');
    assert.ok((await s.news(ink.cookie, 'remove', { id: inky.id })).json.result.ok);
    assert.ok((await s.news(mod.cookie, 'remove', { id: penny.id })).json.result.ok);
    assert.equal((await s.paper(joe.cookie)).length, 0);
    assert.equal((await s.news(mod.cookie, 'remove', { id: penny.id })).json.result.ok, false);

    const log = (await s.call('/api/mod', mod.cookie)).json.log;
    assert.deepEqual(log.filter((e: any) => e.a === 'delnews').map((e: any) => e.reason).sort(), ['pulled by its author', 'pulled by staff']);
  } finally { await s.close(); }
});

test('news: admins hand out the newsagent role from the Mod tab; moderators cannot', async () => {
  const s = await boot();
  try {
    const boss = await s.account('Boss'), mod = await s.account('Moddy'), joe = await s.account('Joe');
    await s.setRoles('boss', ['admin']);
    await s.setRoles('moddy', ['moderator']);
    const role = (cookie: string, on: boolean) => s.call('/api/mod', cookie, { a: 'role', args: { uid: joe.uid, role: 'newsagent', on, reason: 'new hire' } });
    assert.equal((await role(mod.cookie, true)).json.result.ok, false);
    assert.ok((await role(boss.cookie, true)).json.result.ok);
    assert.deepEqual((await s.call('/api/me', joe.cookie)).json.roles, ['newsagent']);
    assert.ok((await s.news(joe.cookie, 'post', story)).json.result.ok);
    assert.ok((await role(boss.cookie, false)).json.result.ok);
    assert.equal((await s.news(joe.cookie, 'post', { ...story, title: 'Another one' })).status, 403);
  } finally { await s.close(); }
});

test('news: the paper keeps the latest articles only', async () => {
  const s = await boot();
  try {
    const ink = await s.account('Inky');
    await s.setRoles('inky', ['newsagent']);
    const t0 = Date.now();
    for (let i = 0; i < OPEN_MAX + 3; i++)
      assert.ok((await runNewsAction(s.store, ink.uid, 'post', { ...story, title: 'Edition ' + i }, t0 + i * 61_000)).ok);
    const all = await s.store.tx(tx => tx.list('news'));
    assert.equal(all.length, OPEN_MAX);
  } finally { await s.close(); }
});
