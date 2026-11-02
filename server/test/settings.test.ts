import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';
import type { VerificationMailer } from '../src/email.ts';
import { tokenHash } from '../src/auth.ts';

const PW = 'a strong password';

test('recovery: username and email lookup, no enumeration, hashed single-use reset and session revocation', async () => {
  const sent: { uid: string; token: string; username: string; to: string }[] = [];
  const s = await boot({ async send() {}, async sendRecovery(to, uid, token, username) { sent.push({ to, uid, token, username }); } });
  try {
    const joe = await s.account('Joe');
    const ann = await s.account('Ann');
    await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW });
    const other = await s.call('/api/login', undefined, { username: 'joe', password: PW });
    const request = async (identifier: unknown) => (await s.call('/api/account/recover', undefined, { identifier })).json;
    const response = await request(' JOE ');
    assert.deepEqual(await request('missing'), response);
    assert.deepEqual(await request('Ann'), response, 'no linked email');
    assert.deepEqual(await request({ bad: 'input' }), response);
    assert.deepEqual(await request('joe@example.com'), response, 'both lookup methods share cooldown');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].username, 'Joe');
    assert.equal(sent[0].to, 'joe@example.com');
    const stored = (await s.store.tx(tx => tx.get('accounts', 'joe')))!;
    assert.equal(stored.passwordReset.hash, tokenHash(sent[0].token));
    assert.ok(!JSON.stringify(stored).includes(sent[0].token));
    await s.store.tx(tx => tx.put('accounts', 'joe', { ...stored, passwordResetSentAt: Date.now() - 61_000 }));
    await request(' JOE@EXAMPLE.COM ');
    assert.equal(sent.length, 2);
    const reset = async (index: number, password = 'a new strong password') => s.call('/api/account/reset-password', undefined, { ...sent[index], password });
    assert.equal((await reset(0)).json.result.ok, false, 'rotation invalidates prior link');
    assert.equal((await reset(1, 'short')).json.result.ok, false);
    assert.equal((await s.call('/api/account/reset-password', undefined, { uid: joe.uid, token: '0'.repeat(64), password: PW })).json.result.ok, false);
    assert.equal((await s.call('/api/account/reset-password', undefined, { uid: ann.uid, token: sent[1].token, password: PW })).json.result.ok, false, 'token bound to account');
    const completed = await reset(1);
    assert.equal(completed.json.result.ok, true);
    assert.match(completed.json.result.msg, /Joe/);
    assert.equal(completed.cookie, undefined, 'reset does not sign in');
    assert.equal((await reset(1)).json.result.ok, false, 'single use');
    assert.equal((await s.call('/api/me', joe.cookie)).status, 401);
    assert.equal((await s.call('/api/me', other.cookie)).status, 401);
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: PW })).status, 401);
    assert.equal((await s.call('/api/login', undefined, { username: 'joe', password: 'a new strong password' })).status, 200);
    assert.equal((await s.store.tx(tx => tx.get('accounts', 'joe')))!.verifiedEmail, true);
  } finally { await s.close(); }
});

test('recovery: expiration and email/password changes invalidate links; failures stay private', async () => {
  const sent: { uid: string; token: string }[] = [];
  let fail = false;
  const s = await boot({ async send() {}, async sendRecovery(_to, uid, token) { sent.push({ uid, token }); if (fail) throw new Error('provider secret'); } });
  try {
    const joe = await s.account('Joe');
    await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW });
    const request = async () => {
      await s.store.tx(async tx => {
        const account = (await tx.get('accounts', 'joe'))!;
        await tx.put('accounts', 'joe', { ...account, passwordResetSentAt: Date.now() - 61_000 });
      });
      return (await s.call('/api/account/recover', undefined, { identifier: 'joe' })).json;
    };
    const reset = async () => (await s.call('/api/account/reset-password', undefined, { ...sent.at(-1), password: 'a new strong password' })).json.result.ok;
    const generic = await request();
    await s.store.tx(async tx => {
      const account = (await tx.get('accounts', 'joe'))!;
      account.passwordReset.expires = Date.now() - 1;
      await tx.put('accounts', 'joe', account);
    });
    assert.equal(await reset(), false);
    await request();
    await s.set(joe.cookie, 'email', { email: 'new@example.com', password: PW });
    assert.equal(await reset(), false);
    assert.deepEqual((await s.call('/api/account/recover', undefined, { identifier: 'joe@example.com' })).json, generic);
    await request();
    await s.set(joe.cookie, 'email', { email: '', password: PW });
    assert.equal(await reset(), false);
    await s.set(joe.cookie, 'email', { email: 'new@example.com', password: PW });
    await request();
    await s.set(joe.cookie, 'password', { password: PW, newPassword: 'changed in settings' });
    assert.equal(await reset(), false);
    fail = true;
    assert.deepEqual(await request(), generic);
    assert.equal((await s.store.tx(tx => tx.get('accounts', 'joe')))!.passwordReset, undefined);
    assert.equal(await reset(), false);
  } finally { await s.close(); }
});

test('recovery: disabled delivery stays private and requests are IP limited', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW });
    const known = await s.call('/api/account/recover', undefined, { identifier: 'joe' });
    assert.deepEqual((await s.call('/api/account/recover', undefined, { identifier: 'missing' })).json, known.json);
    assert.equal((await s.store.tx(tx => tx.get('accounts', 'joe')))!.passwordReset, undefined);
  } finally { await s.close(); }
  const store = new MemoryStore();
  const app = createApp({ store, loginLimiter: new MemoryLimiter(1, 0) });
  await new Promise<void>(r => app.server.listen(0, '127.0.0.1', r));
  try {
    const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
    const call = () => fetch(base + '/api/account/recover', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'joe' }) });
    assert.equal((await call()).status, 200);
    assert.equal((await call()).status, 429);
  } finally { app.close(); await store.close(); }
});

async function boot(verificationMailer?: VerificationMailer) {
  const store = new MemoryStore();
  const app = createApp({ store, verificationMailer, registerLimiter: new MemoryLimiter(100, 1), loginLimiter: new MemoryLimiter(100, 1) });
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

test('email verification: automatic delivery, hashed token, cooldown, anonymous confirmation and replay prevention', async () => {
  const sent: { to: string; uid: string; token: string }[] = [];
  const s = await boot({ async send(to, uid, token) { sent.push({ to, uid, token }); } });
  try {
    const joe = await s.account('Joe');
    assert.ok((await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW })).result.ok);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, 'joe@example.com');
    const stored = await s.store.tx(tx => tx.get('accounts', 'joe'));
    assert.equal(stored!.emailVerification.hash, tokenHash(sent[0].token));
    assert.ok(!JSON.stringify(stored).includes(sent[0].token));
    assert.equal((await s.set(joe.cookie, 'resendVerification', {})).result.ok, false);
    assert.equal(sent.length, 1);
    assert.equal((await s.call('/api/email/verify', undefined, { uid: joe.uid, token: '0'.repeat(64) })).json.result.ok, false);
    assert.equal((await s.call('/api/email/verify', undefined, sent[0])).json.result.ok, true);
    assert.equal((await s.call('/api/settings', joe.cookie)).json.verified, true);
    assert.equal((await s.call('/api/email/verify', undefined, sent[0])).json.result.ok, false);
    assert.equal((await s.set(joe.cookie, 'resendVerification', {})).result.ok, false);
    assert.equal((await s.call('/api/settings', undefined, { a: 'resendVerification' })).status, 401);
  } finally { await s.close(); }
});

test('email verification: expiry, resend rotation, address changes and removal invalidate links', async () => {
  const sent: { uid: string; token: string }[] = [];
  const s = await boot({ async send(_to, uid, token) { sent.push({ uid, token }); } });
  const age = () => s.store.tx(async tx => {
    const account = (await tx.get('accounts', 'joe'))!;
    await tx.put('accounts', 'joe', { ...account, emailVerificationSentAt: Date.now() - 61_000 });
  });
  const verify = async (index: number) => (await s.call('/api/email/verify', undefined, sent[index])).json.result.ok;
  try {
    const joe = await s.account('Joe');
    await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW });
    await s.store.tx(async tx => {
      const account = (await tx.get('accounts', 'joe'))!;
      account.emailVerification.expires = Date.now() - 1;
      await tx.put('accounts', 'joe', account);
    });
    assert.equal(await verify(0), false);
    await age();
    assert.equal((await s.set(joe.cookie, 'resendVerification', {})).result.ok, true);
    await age();
    await s.set(joe.cookie, 'resendVerification', {});
    assert.equal(await verify(1), false, 'resending rotates the token');
    await s.set(joe.cookie, 'email', { email: 'new@example.com', password: PW });
    assert.equal(await verify(2), false, 'changing the address invalidates the old token');
    assert.equal(sent.length, 3, 'address changes do not bypass the cooldown');
    await age();
    await s.set(joe.cookie, 'resendVerification', {});
    await s.set(joe.cookie, 'email', { email: '', password: PW });
    assert.equal(await verify(3), false, 'removing the address invalidates its token');
  } finally { await s.close(); }
});

test('email verification: delivery failure keeps the address, clears the token and permits retry after cooldown', async () => {
  let fail = true;
  const s = await boot({ async send() { if (fail) throw new Error('provider secret'); } });
  try {
    const joe = await s.account('Joe');
    const out = await s.set(joe.cookie, 'email', { email: 'joe@example.com', password: PW });
    assert.equal(out.result.ok, true, 'the address was saved');
    assert.match(out.result.msg, /Could not send/);
    assert.ok(!JSON.stringify(out).includes('provider secret'));
    const account = (await s.store.tx(tx => tx.get('accounts', 'joe')))!;
    assert.equal(account.email, 'joe@example.com');
    assert.equal(account.emailVerification, undefined);
    fail = false;
    await s.store.tx(tx => tx.put('accounts', 'joe', { ...account, emailVerificationSentAt: Date.now() - 61_000 }));
    assert.equal((await s.set(joe.cookie, 'resendVerification', {})).result.ok, true);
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
