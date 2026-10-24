import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';

const PW = 'a strong password';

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
    const r = await call('/api/register', undefined, { name, username: name, password: PW });
    assert.equal(r.status, 200, JSON.stringify(r.json));
    return { uid: r.json.uid as string, cookie: r.cookie! };
  };
  const set = async (cookie: string, a: string, args: Record<string, unknown>) => (await call('/api/settings', cookie, { a, args })).json;
  return { store, call, account, set, close: async () => { app.close(); await store.close(); } };
}

test('settings: the theme is saved on the account and returned with /api/me', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    assert.equal((await s.call('/api/me', joe.cookie)).json.theme, 'system');
    assert.deepEqual((await s.call('/api/settings', joe.cookie)).json, { username: 'Joe', email: '', verified: false, theme: 'system' });
    assert.equal((await s.set(joe.cookie, 'theme', { theme: 'purple' })).result.ok, false);
    assert.ok((await s.set(joe.cookie, 'theme', { theme: 'dark' })).result.ok);
    assert.equal((await s.call('/api/me', joe.cookie)).json.theme, 'dark');
    const again = await s.call('/api/login', undefined, { username: 'joe', password: PW });
    assert.equal((await s.call('/api/me', again.cookie)).json.theme, 'dark', 'follows the account to another session');
  } finally { await s.close(); }
});

test('settings: linking an email needs the password, checks the address and keeps addresses unique', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe'), ann = await s.account('Ann');
    assert.match((await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: 'wrong password' })).result.msg, /current password/);
    assert.match((await s.set(joe.cookie, 'email', { email: 'not an email', password: PW })).result.msg, /does not look/);
    const linked = await s.set(joe.cookie, 'email', { email: ' Joe@Example.com ', password: PW });
    assert.ok(linked.result.ok);
    assert.equal(linked.settings.email, 'joe@example.com');
    assert.equal(linked.settings.verified, false);
    assert.match((await s.set(ann.cookie, 'email', { email: 'JOE@example.com', password: PW })).result.msg, /another account/);

    assert.ok((await s.set(joe.cookie, 'email', { email: 'joe@new.example', password: PW })).result.ok);
    assert.ok((await s.set(ann.cookie, 'email', { email: 'joe@example.com', password: PW })).result.ok, 'old address is freed');
    const removed = await s.set(joe.cookie, 'email', { email: '', password: PW });
    assert.ok(removed.result.ok);
    assert.equal(removed.settings.email, '');
    assert.equal((await s.call('/api/settings', joe.cookie)).json.email, '');
  } finally { await s.close(); }
});

test('settings: changing the password keeps this session, ends the others and changes the login', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    const other = await s.call('/api/login', undefined, { username: 'joe', password: PW });
    assert.equal((await s.set(joe.cookie, 'password', { password: 'wrong password', newPassword: 'another strong one' })).result.ok, false);
    assert.match((await s.set(joe.cookie, 'password', { password: PW, newPassword: 'short' })).result.msg, /10 characters/);
    assert.ok((await s.set(joe.cookie, 'password', { password: PW, newPassword: 'another strong one' })).result.ok);
    assert.equal((await s.call('/api/me', joe.cookie)).status, 200, 'this session stays');
    assert.equal((await s.call('/api/me', other.cookie)).status, 401, 'other sessions end');
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: PW })).status, 401);
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: 'another strong one' })).status, 200);
  } finally { await s.close(); }
});

test('settings: signed-out requests are refused', async () => {
  const s = await boot();
  try {
    assert.equal((await s.call('/api/settings')).status, 401);
    assert.equal((await s.call('/api/settings', undefined, { a: 'theme', args: { theme: 'dark' } })).status, 401);
  } finally { await s.close(); }
});
