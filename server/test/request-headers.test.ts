import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import type { IncomingMessage } from 'node:http';
import { createApp } from '../src/http.ts';
import { MemoryStore } from '../src/store/memory.ts';
import { checkRequestHeaders } from '../src/request-headers.ts';
import { BROWSER_AGENT } from './browser-client.ts';
import { fileURLToPath } from 'node:url';

test('ads.txt is readable by crawlers without exposing other routes', async () => {
  const store = new MemoryStore();
  const app = createApp({ store, clientDir: fileURLToPath(new URL('../../client', import.meta.url)) });
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  try {
    const headers = { 'user-agent': 'Google-adstxt' };
    const response = await fetch(base + '/ads.txt', { headers });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') || '', /text\/plain/);
    assert.equal((await response.text()).trim(), 'google.com, pub-2291100587432740, DIRECT, f08c47fec0942fa0');
    const head = await fetch(base + '/ads.txt', { method: 'HEAD', headers });
    assert.equal(head.status, 200);
    assert.equal(await head.text(), '');
    assert.equal((await fetch(base + '/ads.txt', { method: 'POST', headers })).status, 403);
    assert.equal((await fetch(base + '/api/me', { headers })).status, 403);
    assert.equal((await fetch(base + '/', { headers })).status, 403);
  } finally { app.close(); await store.close(); }
});

test('headers: reject script clients before pages, artwork and API handlers', async () => {
  const store = new MemoryStore();
  const app = createApp({ store });
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  try {
    for (const agent of ['', 'python-requests/2.32.0', 'Python-urllib/3.12', 'curl/8.0', 'node', 'undici', 'SomeWeirdAgent/1.0', BROWSER_AGENT + ' HeadlessChrome/130.0']) {
      for (const path of ['/', '/art/figure.png', '/api/config', '/api/events', '/api/login']) {
        const response = await fetch(base + path, {
          headers: { 'user-agent': agent, 'content-type': 'application/json' },
          ...(path === '/api/login' ? { method: 'POST', body: '{}' } : {}),
        });
        assert.equal(response.status, 403, agent + ' ' + path);
        assert.deepEqual(await response.json(), { error: 'browser_required' });
      }
    }
    assert.equal((await fetch(base + '/api/health')).status, 200);
    const browsers = [BROWSER_AGENT,
      'Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'];
    const metadataCases: Record<string, string>[] = [{}, { 'sec-fetch-site': 'same-origin', 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' }];
    for (const agent of browsers) {
      for (const metadata of metadataCases) {
        const response = await fetch(base + '/api/config', { headers: { 'user-agent': agent, ...metadata } });
        assert.equal(response.status, 200);
      }
    }
    const rejectedCases: Record<string, string>[] = [
      { 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' },
      { 'sec-fetch-dest': 'document' },
      { origin: 'https://attacker.example' }, { origin: 'null' }, { origin: 'not a url' },
    ];
    for (const headers of rejectedCases) {
      const response = await fetch(base + '/api/config', { headers: { 'user-agent': BROWSER_AGENT, ...headers } });
      assert.equal(response.status, 403);
    }
    const malformed = await fetch(base + '/api/config', { headers: { 'user-agent': BROWSER_AGENT, 'sec-fetch-site': 'strange' } });
    assert.equal(malformed.status, 400);
    const missingAccept = await fetch(base + '/api/config', { headers: { 'user-agent': BROWSER_AGENT, accept: '' } });
    assert.equal(missingAccept.status, 400);
  } finally { app.close(); await store.close(); }
});

test('headers: allow external links to the website; reject missing and duplicate user-agent headers', () => {
  const request = {
    headers: { 'user-agent': BROWSER_AGENT, accept: 'text/html', 'sec-fetch-site': 'cross-site', 'sec-fetch-mode': 'navigate', 'sec-fetch-dest': 'document' },
    rawHeaders: ['User-Agent', BROWSER_AGENT, 'Accept', 'text/html'], method: 'GET',
  } as IncomingMessage;
  assert.equal(checkRequestHeaders(request, '/'), null);
  request.headers['sec-fetch-site'] = 'same-origin';
  assert.equal(checkRequestHeaders(request, '/api/config')?.status, 403);
  delete request.headers['user-agent'];
  assert.equal(checkRequestHeaders(request, '/')?.code, 'browser_required');
  request.headers['user-agent'] = BROWSER_AGENT;
  request.rawHeaders.push('user-agent', 'python-requests/2.0');
  assert.equal(checkRequestHeaders(request, '/')?.status, 400);
});
