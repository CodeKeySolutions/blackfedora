import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { SqliteStore } from '../src/store/sqlite.ts';
import type { Store } from '../src/store/types.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';
import { getMessages, messageStatus } from '../src/messages.ts';
import { browserFetch } from './browser-client.ts';
import { act, getWorld, join, state, T0, HOUR } from './helpers.ts';
import { newState } from '../src/game/context.ts';

const NOW = T0 + 3 * HOUR;
async function email(store: Store, uid: string, verified = true, address = 'sender@example.com') {
  await store.tx(async (tx) => {
    await tx.put('accountOwners', uid, { username: uid });
    await tx.put('accounts', uid, {
      uid,
      username: uid,
      email: address,
      verifiedEmail: verified,
      roles: [],
    });
  });
}

for (const [label, make] of [
  ['memory', () => new MemoryStore()],
  ['sqlite', () => new SqliteStore(':memory:')],
] as const) {
  test(`[${label}] private messages require only the sender's verified email, including after changes or removal`, async () => {
    const store = make();
    try {
      const sender = await join(store, 'Sender'),
        receiver = await join(store, 'Receiver');
      const send = () =>
        act(store, sender.uid, 'pmsend', { tid: receiver.uid, text: 'Meet at the docks.' });
      assert.equal((await send()).result.ok, false, 'no account');
      await email(store, sender.uid, false);
      assert.equal((await send()).result.ok, false, 'unverified email');
      await email(store, sender.uid);
      const sent = await send();
      assert.equal(sent.result.ok, true, sent.result.msg);
      assert.ok(sent.users.includes(receiver.uid), 'recipient receives a private invalidation');
      const inbox = await getMessages(store, receiver.uid);
      assert.ok(!('error' in inbox));
      assert.equal(inbox.canSend, false, 'receiver has no account or email');
      assert.equal(inbox.unread, 1);
      assert.equal(inbox.messages[0].text, 'Meet at the docks.');
      assert.equal(JSON.stringify(inbox).includes('sender@example.com'), false);
      assert.equal(
        (await act(store, receiver.uid, 'pmsend', { tid: sender.uid, text: 'Reply' })).result.ok,
        false,
      );
      await email(store, sender.uid, false, 'changed@example.com');
      assert.match((await send()).result.msg, /verify your email/);
      await email(store, sender.uid, true, '');
      assert.match((await send()).result.msg, /verify your email/);
      const sentFolder = await getMessages(store, sender.uid, 'sent');
      assert.ok(!('error' in sentFolder));
      assert.equal(sentFolder.messages.length, 1, 'history remains readable after email removal');
    } finally {
      await store.close();
    }
  });

  test(`[${label}] messages stay private; only recipients can read or report them and retries do not duplicate`, async () => {
    const store = make();
    try {
      const a = await join(store, 'Sender'),
        b = await join(store, 'Receiver'),
        c = await join(store, 'Outsider');
      await email(store, a.uid);
      const args = { tid: b.uid, text: 'Private plan: red umbrella.' };
      await act(store, a.uid, 'pmsend', args, { rid: 'pm1' });
      await act(store, a.uid, 'pmsend', args, { rid: 'pm1' });
      const inbox = await getMessages(store, b.uid);
      assert.ok(!('error' in inbox));
      assert.equal(inbox.messages.length, 1);
      const id = inbox.messages[0].id;
      assert.equal((await act(store, a.uid, 'pmread', { id })).result.ok, false);
      assert.equal((await act(store, c.uid, 'pmread', { id })).result.ok, false);
      assert.equal(
        (await act(store, c.uid, 'report', { pmid: id, why: 'Trying to read this' })).result.ok,
        false,
      );
      assert.equal(
        (await act(store, a.uid, 'report', { pmid: id, why: 'My own message' })).result.ok,
        false,
      );
      assert.equal((await act(store, b.uid, 'pmread', { id })).result.ok, true);
      assert.equal((await act(store, b.uid, 'pmread', { id })).result.ok, true);
      assert.equal((await store.tx((tx) => messageStatus(tx, b.uid))).unread, 0);
      assert.equal(
        (await act(store, b.uid, 'report', { pmid: id, why: 'An unwanted message' })).result.ok,
        true,
      );
      const reports = await store.tx((tx) => tx.list('reports'));
      assert.equal(reports[0].doc.text, args.text);
      assert.equal(reports[0].doc.mid, 'pm:' + id);
      assert.equal(
        (await act(store, b.uid, 'report', { pmid: id, why: 'Again' }, { now: NOW + 30_000 }))
          .result.ok,
        false,
      );
      const foreign = await getMessages(store, c.uid);
      assert.ok(!('error' in foreign));
      assert.equal(foreign.messages.length, 0);
      const world = await getWorld(store);
      assert.equal(JSON.stringify(world).includes(args.text), false);
      assert.equal(JSON.stringify(await state(store, b.uid)).includes(args.text), false);
      assert.ok(
        'error' in (await getMessages(store, c.uid, 'inbox', id)),
        'foreign cursor rejected',
      );
    } finally {
      await store.close();
    }
  });

  test(`[${label}] ignores in either direction, mutes and bans stop private messages without creating mail`, async () => {
    const store = make();
    try {
      const a = await join(store, 'Sender'),
        b = await join(store, 'Receiver');
      await email(store, a.uid);
      const send = () => act(store, a.uid, 'pmsend', { tid: b.uid, text: 'Hello' });
      await act(store, b.uid, 'ignore', { tid: a.uid, on: true });
      assert.match((await send()).result.msg, /blocked/);
      await act(store, b.uid, 'ignore', { tid: a.uid, on: false });
      await act(store, a.uid, 'ignore', { tid: b.uid, on: true });
      assert.match((await send()).result.msg, /blocked/);
      await act(store, a.uid, 'ignore', { tid: b.uid, on: false });
      await store.tx((tx) =>
        tx.put('sanctions', a.uid, { mute: { until: NOW + HOUR, reason: 'Muted' } }),
      );
      assert.match((await send()).result.msg, /muted/);
      await store.tx((tx) => tx.del('sanctions', a.uid));
      await store.tx((tx) => tx.put('sanctions', b.uid, { ban: { until: 0, reason: 'Banned' } }));
      assert.equal((await send()).result.ok, false);
      assert.equal((await store.tx((tx) => tx.list('privateMessages'))).length, 0);
      await store.tx((tx) => tx.del('sanctions', b.uid));
      assert.equal((await send()).result.ok, true, 'unblocking restores delivery');
    } finally {
      await store.close();
    }
  });

  test(`[${label}] validation, filtering, send cooldown and hourly cap apply on the server`, async () => {
    const store = make();
    try {
      const a = await join(store, 'Sender'),
        b = await join(store, 'Receiver');
      await email(store, a.uid);
      const send = (text: unknown, now = NOW, tid = b.uid) =>
        act(store, a.uid, 'pmsend', { tid, text }, { now });
      for (const text of ['', '  ', 42, 'x'.repeat(1001)])
        assert.equal((await send(text)).result.ok, false);
      assert.equal((await send('self', NOW, a.uid)).result.ok, false);
      assert.equal((await send('missing', NOW, 'missing')).result.ok, false);
      assert.equal((await send('https://example.com')).result.ok, false);
      assert.equal((await send('shit')).result.ok, true);
      const inbox = await getMessages(store, b.uid);
      assert.ok(!('error' in inbox));
      assert.equal(inbox.messages[0].text, 's***');
      assert.equal((await send('too fast')).result.ok, false);
      for (let i = 1; i < 60; i++)
        assert.equal((await send('Hello', NOW + i * 10_000)).result.ok, true);
      assert.match((await send('Cap', NOW + 600_000)).result.msg, /60 private messages/);
      assert.equal((await send('New window', NOW + HOUR)).result.ok, true);
    } finally {
      await store.close();
    }
  });

  test(`[${label}] private inbox pagination handles equal timestamps and keeps folders separate`, async () => {
    const store = make();
    try {
      await store.tx(async (tx) => {
        for (let i = 0; i < 53; i++)
          await tx.put('privateMessages', 'message' + String(i).padStart(3, '0'), {
            from: 'a',
            to: 'b',
            fn: 'A',
            tn: 'B',
            text: 'Body ' + i,
            ts: NOW,
            read: false,
          });
        await tx.put('privateMessages', 'foreign', {
          from: 'c',
          to: 'd',
          fn: 'C',
          tn: 'D',
          text: 'Secret',
          ts: NOW + 1,
          read: false,
        });
      });
      const first = await getMessages(store, 'b');
      assert.ok(!('error' in first));
      assert.equal(first.messages.length, 50);
      assert.equal(first.unread, 53);
      const second = await getMessages(store, 'b', 'inbox', first.next);
      assert.ok(!('error' in second));
      assert.equal(second.messages.length, 3);
      assert.equal(second.next, '');
      assert.equal(new Set([...first.messages, ...second.messages].map((m) => m.id)).size, 53);
      const sent = await getMessages(store, 'b', 'sent');
      assert.ok(!('error' in sent));
      assert.equal(sent.messages.length, 0);
    } finally {
      await store.close();
    }
  });
}

test('HTTP: verified sender can message an account without email; authentication, verification and private reads are enforced', async () => {
  const store = new MemoryStore();
  const tokens: { uid: string; token: string }[] = [];
  const app = createApp({
    store,
    registerLimiter: new MemoryLimiter(100, 1),
    verificationMailer: {
      async send(_to, uid, token) {
        tokens.push({ uid, token });
      },
    },
  });
  await new Promise<void>((resolve) => app.server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + (app.server.address() as AddressInfo).port;
  const call = async (path: string, cookie = '', body?: unknown) => {
    const response = await browserFetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return {
      status: response.status,
      cookie: response.headers.get('set-cookie')?.split(';')[0] || '',
      cache: response.headers.get('cache-control'),
      json: (await response.json()) as any,
    };
  };
  const account = (username: string) =>
    call('/api/register', '', { username, password: 'a strong password' });
  try {
    assert.equal((await call('/api/messages')).status, 401);
    const a = await account('sender'),
      b = await account('receiver'),
      c = await account('outsider');
    const args = { a: 'pmsend', args: { tid: b.json.uid, text: 'Our private plan' } };
    assert.equal((await call('/api/act', a.cookie, args)).json.result.ok, false);
    await call('/api/settings', a.cookie, {
      a: 'email',
      args: { email: 'sender@example.com', password: 'a strong password' },
    });
    assert.equal((await call('/api/act', a.cookie, args)).json.result.ok, false);
    assert.equal((await call('/api/email/verify', '', tokens[0])).json.result.ok, true);
    assert.equal((await call('/api/act', a.cookie, args)).json.result.ok, true);
    const inbox = await call('/api/messages', b.cookie);
    assert.equal(inbox.cache, 'no-store');
    assert.equal(inbox.json.messages[0].text, 'Our private plan');
    assert.equal(inbox.json.canSend, false);
    assert.deepEqual((await call('/api/me', b.cookie)).json.messaging, {
      canSend: false,
      unread: 1,
    });
    assert.equal((await call('/api/messages?uid=' + b.json.uid, c.cookie)).json.messages.length, 0);
    const id = inbox.json.messages[0].id;
    assert.equal((await call('/api/messages?before=' + id, c.cookie)).status, 400);
    assert.equal(
      (await call('/api/act', c.cookie, { a: 'pmread', args: { id } })).json.result.ok,
      false,
    );
    assert.equal(
      (await call('/api/act', b.cookie, { a: 'pmread', args: { id } })).json.result.ok,
      true,
    );
    assert.equal((await call('/api/me', b.cookie)).json.messaging.unread, 0);
    await call('/api/settings', a.cookie, {
      a: 'email',
      args: { email: '', password: 'a strong password' },
    });
    assert.equal((await call('/api/act', a.cookie, args)).json.result.ok, false);
    assert.equal(
      JSON.stringify((await call('/api/world', c.cookie)).json).includes('Our private plan'),
      false,
    );
  } finally {
    await app.close();
    await store.close();
  }
});

test('client: unverified receivers can read, report and block; verified senders can compose and private text is escaped', async () => {
  const load = (name: string) => import('../../client/' + name + '.js');
  const [client, view, actions, navigation] = await Promise.all([
    load('core/state'),
    load('features/messages/view'),
    load('features/messages/actions'),
    load('app/components/navigation'),
  ]);
  client.setCurrentPlayer({
    uid: 'receiver',
    state: newState('Receiver', NOW),
    messaging: { canSend: false, unread: 1 },
  });
  Object.assign(client.worldState.players, { sender: { name: 'Sender <unsafe>' } });
  const inbox = client.viewState.messages;
  Object.assign(inbox, {
    loading: false,
    loadedKey: 'inbox:',
    loadedAt: Date.now(),
    data: {
      next: 'older',
      messages: [
        {
          id: 'private1',
          from: 'sender',
          to: 'receiver',
          fn: 'Sender <unsafe>',
          tn: 'Receiver',
          text: '<img src=x onerror=alert(1)>\nhello',
          read: false,
          ts: NOW,
        },
      ],
    },
  });
  let html = view.renderMessages();
  assert.match(html, /You can still receive and read messages/);
  assert.match(html, /data-a="pmread"/);
  assert.match(html, /data-a="pmreport"/);
  assert.match(html, /Report message/);
  assert.match(html, /Block player/);
  assert.match(html, /Older messages/);
  assert.match(html, /&lt;img/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /data-a="pmsend"/);
  assert.match(navigation.navHtml(), /Messages<span class="cnt">1/);
  actions.messageActions.pmreport({ id: 'private1' });
  html = view.renderMessages();
  assert.match(html, /id="pm-report-reason"/);
  assert.match(html, /shared with staff for review/);
  assert.match(html, /Submit report/);
  actions.messageActions.pmcancelreport();
  assert.doesNotMatch(view.renderMessages(), /id="pm-report-reason"/);
  // Reporting stays available to a receiver who cannot send private messages.
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const oldFetch = globalThis.fetch;
  let reason = '  ';
  const requests: any[] = [];
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: { getElementById: () => ({ value: reason }) },
  });
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(init!.body as string));
    return new Response(
      JSON.stringify({
        result: { ok: true, msg: 'Report sent to the staff.' },
        state: client.playerState,
      }),
      { status: 200 },
    );
  };
  try {
    actions.messageActions.pmreport({ id: 'private1' });
    assert.equal((await actions.messageActions.pmsubmitreport()).ok, false);
    assert.equal(requests.length, 0, 'empty reasons do not submit');
    reason = 'Unwanted threats';
    assert.equal((await actions.messageActions.pmsubmitreport()).ok, true);
    assert.equal(requests[0].a, 'report');
    assert.deepEqual(requests[0].args, { pmid: 'private1', why: reason });
    assert.match(view.renderMessages(), /Reported to staff/);
    assert.doesNotMatch(view.renderMessages(), /id="pm-report-reason"/);
  } finally {
    globalThis.fetch = oldFetch;
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
  client.messagingState.canSend = true;
  html = view.renderMessages();
  assert.match(html, /id="pm-body"/);
  assert.match(html, /data-a="pmsend"/);
  assert.match(html, /Reply/);
  actions.messageActions.pmcompose({ id: 'sender' });
  assert.equal(client.viewState.currentTab, 'messages');
  assert.equal(inbox.recipient, 'sender');
  assert.match(view.renderMessages(), /id="pm-to"[^>]*value="Sender &lt;unsafe&gt;"/);
  client.playerState.ign = ['sender'];
  html = view.renderMessages();
  assert.match(html, /Unblock/);
  assert.doesNotMatch(html, />Reply</);
});
