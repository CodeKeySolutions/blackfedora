import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { createActionRegistry } from '../src/game/action.ts';
import { runAction } from '../src/game/index.ts';
import { createApp } from '../src/http.ts';
import { Router } from '../src/http/router.ts';
import { MemoryStore } from '../src/store/memory.ts';
import { browserFetch } from './browser-client.ts';

test('framework: duplicate registrations fail instead of replacing a feature', () => {
  const router = new Router();
  router.add('GET', '/example', () => {});
  assert.throws(() => router.add('GET', '/example', () => {}), /Duplicate route/);
  // Different methods and different application instances have their own registrations.
  router.add('POST', '/example', () => {});
  new Router().add('GET', '/example', () => {});

  const handler = async () => ({ ok: true, msg: '' });
  assert.throws(
    () => createActionRegistry({ example: handler }, { example: handler }),
    /Duplicate game action/,
  );
  const actions = createActionRegistry({ example: handler });
  assert.equal(actions.example, handler);
  assert.equal(actions.toString, undefined);
});

test('framework: inherited object names cannot dispatch game actions', async () => {
  const store = new MemoryStore();
  for (const name of ['toString', 'constructor', '__proto__']) {
    assert.deepEqual(await runAction(store, 'missing-player', name, {}, undefined), {
      error: 'unknown_action',
    });
  }
  await store.close();
});

test('framework: HTTP policy still applies before feature handlers and unknown API paths', async () => {
  const store = new MemoryStore();
  const app = createApp({ store });
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  try {
    const request = (path: string, body: string, contentType = 'application/json') =>
      browserFetch(origin + path, {
        method: 'POST',
        headers: { 'content-type': contentType },
        body,
      });
    const unsupported = await request('/api/missing', '{}', 'text/plain');
    assert.equal(unsupported.status, 415);
    assert.deepEqual(await unsupported.json(), { error: 'json_required' });
    const unknown = await request('/api/missing', '{}');
    assert.equal(unknown.status, 404);
    assert.deepEqual(await unknown.json(), { error: 'not_found' });
    for (const body of ['[]', 'null', '"string"', '{']) {
      const invalid = await request('/api/login', body);
      assert.equal(invalid.status, 400);
      assert.deepEqual(await invalid.json(), { error: 'bad_json' });
    }
    const large = await request('/api/login', JSON.stringify({ username: 'x'.repeat(65 * 1024) }));
    assert.equal(large.status, 413);
    assert.deepEqual(await large.json(), { error: 'too_large' });
  } finally {
    await app.close();
    await store.close();
  }
});

test(
  'framework: shutdown waits for an in-flight request before storage can close',
  { timeout: 5000 },
  async () => {
    const store = new MemoryStore();
    let started!: () => void;
    let finish!: (art: string) => void;
    const drawingStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    const drawing = new Promise<string>((resolve) => {
      finish = resolve;
    });
    const app = createApp({
      store,
      artDrawer: async () => {
        started();
        return drawing;
      },
    });
    await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
    const origin = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
    try {
      const registration = await browserFetch(origin + '/api/register', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ username: 'shutdown', password: 'a strong password' }),
      });
      assert.equal(registration.status, 200);
      await registration.json();
      const cookie = registration.headers.get('set-cookie')!.split(';')[0];
      const pending = browserFetch(origin + '/api/art/draw', {
        method: 'POST',
        headers: { 'content-type': 'application/json', cookie },
        body: JSON.stringify({ desc: 'a dock boss' }),
      });
      await drawingStarted;
      let closed = false;
      const closing = app.close().then(() => {
        closed = true;
      });
      await new Promise<void>((resolve) => setImmediate(resolve));
      assert.equal(closed, false);
      finish('<circle cx="60" cy="60" r="10"/>');
      const response = await pending;
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { inner: '<circle cx="60" cy="60" r="10"/>' });
      await closing;
      assert.equal(closed, true);
      await app.close(); // Cleanup is idempotent.
    } finally {
      finish('');
      await app.close();
      await store.close();
    }
  },
);
