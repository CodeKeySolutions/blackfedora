import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { createApp } from '../src/http.ts';
import { MemoryStore } from '../src/store/memory.ts';

test('PNG artwork: static assets, custom drawings, defaults, caching and invalid input', async () => {
  const store = new MemoryStore();
  const clientDir = fileURLToPath(new URL('../../client', import.meta.url));
  const app = createApp({ store, clientDir });
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  try {
    const assetsPath = '../../client/components/art/assets.js';
    const { scenes, icons, skyline } = await import(assetsPath);
    for (const path of [skyline, ...Object.values(scenes).map((s: any) => s.src), ...Object.values(icons)]) {
      const response = await fetch(base + path);
      assert.equal(response.status, 200, String(path));
      assert.equal(response.headers.get('content-type'), 'image/png');
      assert.match(response.headers.get('cache-control')!, /immutable/);
      const metadata = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
      assert.equal(metadata.format, 'png');
    }
    for (const query of [
      'kind=portrait&seed=Vito',
      'kind=crest&seed=Family',
      new URLSearchParams({ art: '<circle cx="60" cy="60" r="30" fill="#4B3817"/>' }).toString(),
    ]) {
      const url = base + '/art/figure.png?' + query;
      const response = await fetch(url);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('content-type'), 'image/png');
      const png = Buffer.from(await response.arrayBuffer());
      assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
      const metadata = await sharp(png).metadata();
      assert.equal(metadata.width, 240);
      assert.equal(metadata.height, 280);
      const cached = await fetch(url, { headers: { 'if-none-match': response.headers.get('etag')! } });
      assert.equal(cached.status, 304);
      const head = await fetch(url, { method: 'HEAD' });
      assert.equal(head.headers.get('content-length'), String(png.length));
      assert.equal((await head.arrayBuffer()).byteLength, 0);
    }
    for (const art of ['<script>alert(1)</script>', '<image href="file:///private"/>', '']) {
      const response = await fetch(base + '/art/figure.png?' + new URLSearchParams({ art }));
      assert.ok([400, 422].includes(response.status));
    }
  } finally { app.close(); await store.close(); }
});
