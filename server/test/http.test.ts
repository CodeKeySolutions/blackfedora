import { createLegacyPlayer } from './helpers.ts';
import { getSessionPlayerId } from '../src/auth.ts';
import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';

import { tokenHash } from '../src/auth.ts';
import { MemoryLimiter } from '../src/limits.ts';

async function boot(art = true) {
  const store = new MemoryStore();
  const app = createApp({
    store,
    artDrawer: art
      ? async (_k, d) =>
          d.includes('bad') ? null : '<circle cx="60" cy="60" r="30" fill="#4B3817"></circle>'
      : null,
    artLimiter: new MemoryLimiter(1, 0.0001),
    registerLimiter: new MemoryLimiter(100, 1),
  });
  await new Promise<void>((r) => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  const call = async (path: string, cookie?: string, body?: unknown) => {
    const res = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: res.status,
      cookie: res.headers.get('set-cookie')?.split(';')[0],
      setCookie: res.headers.get('set-cookie'),
      json: (await res.json().catch(() => null)) as any,
    };
  };
  const account = async (name: string) => {
    const r = await call('/api/register', undefined, {
      name,
      username: name,
      password: 'a strong password',
    });
    assert.equal(r.status, 200);
    return { ...r.json, cookie: r.cookie };
  };
  return {
    app,
    store,
    base,
    call,
    account,
    close: async () => {
      app.close();
      await store.close();
    },
  };
}

test('http: register, play, read the world, and everyone hears about it live', async () => {
  const s = await boot();
  try {
    assert.equal((await s.call('/api/me')).status, 401);
    assert.equal((await s.call('/api/health')).json.ok, true);
    const a = await s.account('Vito'),
      b = await s.account('Salvatore');
    assert.ok(a.cookie && a.uid);
    assert.equal(
      (
        await s.call('/api/register', undefined, {
          name: 'vito',
          username: 'vito',
          password: 'a strong password',
        })
      ).status,
      400,
    );

    // Salvatore listens for live updates
    const ctrl = new AbortController();
    const sse = await fetch(s.base + '/api/events', {
      headers: { cookie: b.cookie },
      signal: ctrl.signal,
    });
    assert.equal(sse.headers.get('content-type'), 'text/event-stream');
    const reader = sse.body!.getReader();
    let seen = '';
    const gotChange = (async () => {
      const dec = new TextDecoder();
      while (!/event: change/.test(seen)) {
        const { value, done } = await reader.read();
        if (done) break;
        seen += dec.decode(value);
      }
      return seen;
    })();

    const me = (await s.call('/api/me', a.cookie)).json;
    assert.equal(me.state.name, 'Vito');
    assert.ok(!('idem' in me.state), 'internal fields are not sent to clients');
    const act = (
      await s.call('/api/act', a.cookie, { a: 'hustle', args: { d: 'docks' }, rid: 'x1' })
    ).json;
    assert.ok(act.result.ok, act.result.msg);
    assert.ok(act.state.en < 100);

    const heard = await Promise.race([
      gotChange,
      new Promise<string>((r) => setTimeout(() => r('timeout'), 3000)),
    ]);
    assert.notEqual(heard, 'timeout');
    assert.match(heard, /"t":\[/);
    ctrl.abort();

    const w = (await s.call('/api/world?topics=players,feed', b.cookie)).json;
    assert.equal(Object.keys(w.players).length, 2);
    assert.ok(!('market' in w));
    assert.equal((await s.call('/api/act', a.cookie, { a: 'nonsense' })).status, 400);
  } finally {
    await s.close();
  }
});

test('http: portrait art goes through the sanitizer and is shown to other players', async () => {
  const s = await boot();
  try {
    const a = await s.account('Painter');
    assert.equal((await s.call('/api/config', a.cookie)).json.art, true);
    const d = await s.call('/api/art/draw', a.cookie, {
      kind: 'portrait',
      desc: 'a scarred dock boss',
    });
    assert.equal(d.status, 200);
    assert.equal(
      (await s.call('/api/art/draw', a.cookie, { kind: 'portrait', desc: 'again please' })).status,
      429,
    );
    const use = (
      await s.call('/api/act', a.cookie, {
        a: 'artuse',
        args: { kind: 'portrait', inner: d.json.inner },
      })
    ).json;
    assert.ok(use.result.ok);
    const bad = (
      await s.call('/api/act', a.cookie, {
        a: 'artuse',
        args: { kind: 'portrait', inner: '<script>alert(1)</script>' },
      })
    ).json;
    assert.equal(bad.result.ok, false);
    const w = (await s.call('/api/world?topics=players', a.cookie)).json;
    assert.ok(Object.values<any>(w.players)[0].art.includes('<circle'));
  } finally {
    await s.close();
  }
});

test('http: art is disabled without an API key, and the client is told', async () => {
  const s = await boot(false);
  try {
    const a = await s.account('Nopainter');
    assert.equal((await s.call('/api/config', a.cookie)).json.art, false);
    assert.equal(
      (await s.call('/api/art/draw', a.cookie, { kind: 'crest', desc: 'a wolf and pistols' }))
        .status,
      501,
    );
  } finally {
    await s.close();
  }
});

test('http: credentials restore progress in another browser, cookies are private, and logout revokes access', async () => {
  const s = await boot();
  try {
    const created = await s.call('/api/register', undefined, {
      username: 'Player_One',
      name: 'Big Tony',
      password: 'a strong password',
    });
    assert.equal(created.status, 200);
    assert.equal(created.json.token, undefined);
    assert.match(created.setCookie!, /HttpOnly; SameSite=Lax/);
    assert.match(created.setCookie!, new RegExp('Path=/api'));
    const first = await s.call('/api/act', created.cookie, {
      a: 'hustle',
      args: { d: 'docks' },
      rid: 'persistent',
    });
    const wrong = await s.call('/api/login', undefined, {
      username: 'Player_One',
      password: 'incorrect',
    });
    const unknown = await s.call('/api/login', undefined, {
      username: 'missing',
      password: 'incorrect',
    });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.json, unknown.json);
    assert.equal(wrong.cookie, undefined);
    const login = await s.call('/api/login', undefined, {
      username: 'PLAYER_ONE',
      password: 'a strong password',
    });
    assert.equal(login.status, 200);
    assert.equal(login.json.uid, created.json.uid);
    const restored = (await s.call('/api/me', login.cookie)).json;
    assert.equal(restored.state.cash, first.json.state.cash);
    assert.equal(restored.state.name, 'Big Tony');
    assert.equal(restored.account, true);
    const out = await s.call('/api/logout', login.cookie, {});
    assert.match(out.setCookie!, /Max-Age=0/);
    assert.equal((await s.call('/api/me', login.cookie)).status, 401);
    assert.equal(
      (await s.call('/api/me', created.cookie)).status,
      200,
      'other sessions remain valid',
    );
    const token = created.cookie!.split('=')[1];
    await s.store.tx(async (tx) => {
      const row = (await tx.get('auth', tokenHash(token)))!;
      row.expires = Date.now() - 1;
      await tx.put('auth', tokenHash(token), row);
    });
    assert.equal((await s.call('/api/me', created.cookie)).status, 401);
    const csrf = await fetch(s.base + '/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://attacker.example' },
      body: '{}',
    });
    assert.equal(csrf.status, 403);
  } finally {
    await s.close();
  }
});

test('http: registration validates credentials and aliases without creating partial accounts', async () => {
  const s = await boot();
  try {
    for (const body of [
      { name: 'Anonymous' },
      { username: 'Bad Name', password: 'a strong password' },
      { username: 'valid', password: 'short' },
      { username: 'valid', password: 'x'.repeat(257) },
    ]) {
      assert.equal((await s.call('/api/register', undefined, body)).status, 400);
    }
    await s.account('Existing');
    assert.equal(
      (
        await s.call('/api/register', undefined, {
          username: 'Other',
          name: 'Existing',
          password: 'a strong password',
        })
      ).status,
      400,
    );
    assert.equal(
      (await s.call('/api/login', undefined, { username: 'Other', password: 'a strong password' }))
        .status,
      401,
    );
  } finally {
    await s.close();
  }
});

test('http: legacy players attach a password without resetting their character, and old tokens are revoked', async () => {
  const s = await boot();
  try {
    const legacy = await createLegacyPlayer(s.store, 'Old Timer');
    assert.ok(!('error' in legacy));
    const headers = { authorization: 'Bearer ' + legacy.token, 'content-type': 'application/json' };
    const before = (await (await fetch(s.base + '/api/me', { headers })).json()) as any;
    assert.equal(before.account, false);
    const claim = await fetch(s.base + '/api/account/claim', {
      method: 'POST',
      headers,
      body: JSON.stringify({ username: 'old_timer', password: 'a strong password' }),
    });
    assert.equal(claim.status, 200);
    assert.equal(await getSessionPlayerId(s.store, legacy.token), null);
    const login = await s.call('/api/login', undefined, {
      username: 'old_timer',
      password: 'a strong password',
    });
    const after = (await s.call('/api/me', login.cookie)).json;
    assert.equal(after.uid, legacy.uid);
    assert.equal(after.state.cash, before.state.cash);
    assert.deepEqual(after.state.inv, before.state.inv);
    assert.equal(
      (
        await s.call('/api/account/claim', login.cookie, {
          username: 'another',
          password: 'a strong password',
        })
      ).status,
      400,
    );
    assert.equal(
      (
        await s.call('/api/account/claim', undefined, {
          username: 'thief',
          password: 'a strong password',
        })
      ).status,
      401,
    );
  } finally {
    await s.close();
  }
});

test('http: login attempts are rate limited', async () => {
  const s = await boot();
  try {
    for (let i = 0; i < 10; i++)
      assert.equal(
        (await s.call('/api/login', undefined, { username: 'missing', password: 'incorrect' }))
          .status,
        401,
      );
    assert.equal(
      (await s.call('/api/login', undefined, { username: 'missing', password: 'incorrect' }))
        .status,
      429,
    );
  } finally {
    await s.close();
  }
});
