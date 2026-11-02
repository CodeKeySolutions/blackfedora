import { browserFetch as fetch } from './browser-client.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { MemoryStore } from '../src/store/memory.ts';
import { createApp } from '../src/http.ts';
import { MemoryLimiter } from '../src/limits.ts';
import { createPayments, verifyStripeSignature } from '../src/payments.ts';
import { patch } from './helpers.ts';

const WHSEC = 'whsec_test_secret';

/** A pretend Stripe: records Checkout sessions and lets the test mark them paid. */
function fakeStripe() {
  const sessions = new Map<string, any>();
  const calls: { method: string; path: string; form?: URLSearchParams; key?: string }[] = [];
  /** Card fingerprint per payment intent, for the fraud evidence lookup. */
  const cards = new Map<string, string>();
  const impl = (async (url: string | URL, init: RequestInit = {}) => {
    const path = String(url).replace('https://api.stripe.com/v1/', ''), method = init.method || 'GET';
    const headers = init.headers as Record<string, string>;
    const form = init.body ? new URLSearchParams(String(init.body)) : undefined;
    calls.push({ method, path, form, key: headers['idempotency-key'] });
    if (method === 'POST' && path === 'checkout/sessions') {
      // Model accounts where Managed Payments is enabled by default and requires tax codes.
      if (form!.get('managed_payments[enabled]') !== 'false') {
        return new Response(JSON.stringify({ error: { message: 'The product tax code is missing. Product tax code is required for Managed Payments.' } }), { status: 400 });
      }
      const id = 'cs_test_' + (sessions.size + 1);
      const s = {
        id, url: 'https://checkout.stripe.com/c/pay/' + id, client_reference_id: form!.get('client_reference_id'), payment_status: 'unpaid',
        amount_total: Number(form!.get('line_items[0][price_data][unit_amount]')), currency: form!.get('line_items[0][price_data][currency]'),
        payment_intent: null, livemode: false,
        metadata: { purchase: form!.get('metadata[purchase]'), uid: form!.get('metadata[uid]'), pack: form!.get('metadata[pack]') },
      };
      sessions.set(id, s);
      return new Response(JSON.stringify(s), { status: 200 });
    }
    const intent = path.match(/^payment_intents\/([^?]+)/);
    if (method === 'GET' && intent) {
      const fp = cards.get(decodeURIComponent(intent[1])) || 'fp_default';
      return new Response(JSON.stringify({ id: intent[1], latest_charge: {
        id: 'ch_' + intent[1], billing_details: { email: 'payer@example.com' },
        payment_method_details: { card: { fingerprint: fp, brand: 'visa', last4: '4242', country: 'US' } },
        outcome: { risk_level: fp === 'fp_risky' ? 'elevated' : 'normal', risk_score: fp === 'fp_risky' ? 72 : 12 },
      } }), { status: 200 });
    }
    const got = path.match(/^checkout\/sessions\/(.+)$/);
    if (method === 'GET' && got && sessions.has(decodeURIComponent(got[1]))) return new Response(JSON.stringify(sessions.get(decodeURIComponent(got[1]))), { status: 200 });
    return new Response(JSON.stringify({ error: { message: 'not found' } }), { status: 404 });
  }) as typeof globalThis.fetch;
  const pay = (id: string) => Object.assign(sessions.get(id), { payment_status: 'paid', status: 'complete', payment_intent: 'pi_' + id, customer_details: { email: 'joe@example.com' } });
  return { impl, sessions, calls, pay, cards };
}

async function boot(secretKey = 'sk_test_123') {
  const store = new MemoryStore(), stripe = fakeStripe();
  const payments = createPayments({ secretKey, webhookSecret: WHSEC, publicUrl: 'https://game.example', currency: 'usd' }, stripe.impl);
  const app = createApp({ store, payments, registerLimiter: new MemoryLimiter(100, 1), loginLimiter: new MemoryLimiter(100, 1), actionLimiter: new MemoryLimiter(1000, 100) });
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
  /** Sends a webhook the way Stripe does: from a server (no browser headers), signed with the endpoint secret. */
  const webhook = async (event: unknown, secret = WHSEC) => {
    const raw = JSON.stringify(event), t = Math.floor(Date.now() / 1000);
    const sig = 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + raw).digest('hex');
    const res = await globalThis.fetch(base + '/api/stripe/webhook', { method: 'POST', headers: { 'content-type': 'application/json; charset=utf-8', 'stripe-signature': sig, 'user-agent': 'Stripe/1.0 (+https://stripe.com/docs/webhooks)' }, body: raw });
    return res.status;
  };
  const act = async (cookie: string, a: string, args: Record<string, unknown> = {}) => (await call('/api/act', cookie, { a, args })).json;
  const me = async (cookie: string) => (await call('/api/me', cookie)).json.state;
  return { store, stripe, call, account, webhook, act, me, close: async () => { app.close(); await store.close(); } };
}

test('store: checkout, webhook credit happens once, and the audit log records it', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    const overview = (await s.call('/api/store', joe.cookie)).json;
    assert.equal(overview.enabled, true);
    assert.equal(overview.mode, 'test');
    assert.equal(overview.gold, 0);
    assert.equal((await s.call('/api/config')).json.store, 'test');

    const bad = await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'nope' } });
    assert.equal(bad.json.result.ok, false);
    const out = await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'case' } });
    assert.equal(out.json.result.ok, true);
    assert.match(out.json.url, /^https:\/\/checkout\.stripe\.com\//);
    const sent = s.stripe.calls[0].form!;
    assert.equal(sent.get('line_items[0][price_data][unit_amount]'), '999');
    assert.equal(sent.get('metadata[uid]'), joe.uid);
    assert.match(sent.get('success_url')!, /^https:\/\/game\.example\/\?store=paid&purchase=/);
    assert.ok(s.stripe.calls[0].key, 'checkout uses an idempotency key');

    // Unsigned or wrongly signed webhooks are refused and credit nothing
    const session = s.stripe.pay('cs_test_1');
    const event = { type: 'checkout.session.completed', data: { object: session } };
    assert.equal(await s.webhook(event, 'whsec_wrong'), 400);
    assert.equal((await s.me(joe.cookie)).gold ?? 0, 0);

    assert.equal(await s.webhook(event), 200);
    assert.equal(await s.webhook(event), 200, 'Stripe retries are acknowledged');
    assert.equal((await s.me(joe.cookie)).gold, 550);
    // The return page asking again does not double-credit either
    const purchaseId = session.client_reference_id;
    const confirm = await s.call('/api/store', joe.cookie, { a: 'confirm', args: { id: purchaseId } });
    assert.equal(confirm.json.result.ok, true);
    assert.equal((await s.me(joe.cookie)).gold, 550);
    assert.equal(confirm.json.store.purchases.length, 1);

    const log = await s.store.tx(tx => tx.list('modlog'));
    assert.equal(log.length, 1);
    assert.equal(log[0].doc.a, 'purchase');
    assert.match(log[0].doc.detail, /550 gold for \$9\.99/);
    assert.match(log[0].doc.reason, /test mode/);
    const gold = await s.store.tx(tx => tx.list('gold'));
    assert.deepEqual(gold.map(r => [r.doc.d, r.doc.bal]), [[550, 550]]);

    // Someone else cannot confirm Joe's purchase
    const ann = await s.account('Ann');
    assert.equal((await s.call('/api/store', ann.cookie, { a: 'confirm', args: { id: purchaseId } })).json.result.ok, false);
  } finally { await s.close(); }
});

test('store: the return page credits a paid session when no webhook arrived', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    const out = await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'pouch' } });
    const purchaseId = s.stripe.calls[0].form!.get('client_reference_id');
    assert.ok(out.json.url);
    // Not paid yet
    let r = await s.call('/api/store', joe.cookie, { a: 'confirm', args: { id: purchaseId } });
    assert.equal(r.json.result.ok, false);
    assert.equal((await s.me(joe.cookie)).gold ?? 0, 0);
    s.stripe.pay('cs_test_1');
    r = await s.call('/api/store', joe.cookie, { a: 'confirm', args: { id: purchaseId } });
    assert.equal(r.json.result.ok, true);
    assert.equal((await s.me(joe.cookie)).gold, 100);
    // The late webhook changes nothing
    assert.equal(await s.webhook({ type: 'checkout.session.completed', data: { object: s.stripe.sessions.get('cs_test_1') } }), 200);
    assert.equal((await s.me(joe.cookie)).gold, 100);
  } finally { await s.close(); }
});

test('store: refunds take the gold back and are logged', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe');
    await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'vault' } });
    const session = s.stripe.pay('cs_test_1');
    await s.webhook({ type: 'checkout.session.completed', data: { object: session } });
    assert.equal((await s.me(joe.cookie)).gold, 1200);
    assert.ok((await s.act(joe.cookie, 'shop', { id: 'gild' })).result.ok);
    assert.equal((await s.me(joe.cookie)).gold, 800);
    // Half refunded, then the rest
    await s.webhook({ type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: session.payment_intent, amount: 1999, amount_refunded: 1000 } } });
    assert.equal((await s.me(joe.cookie)).gold, 800 - 601);
    await s.webhook({ type: 'charge.refunded', data: { object: { id: 'ch_1', payment_intent: session.payment_intent, amount: 1999, amount_refunded: 1999 } } });
    assert.equal((await s.me(joe.cookie)).gold, -400, 'spent gold leaves a negative balance');
    assert.equal((await s.act(joe.cookie, 'shop', { id: 'lawyer' })).result.ok, false);
    const p = (await s.store.tx(tx => tx.list('purchases')))[0].doc;
    assert.equal(p.st, 'refunded');
    const kinds = (await s.store.tx(tx => tx.list('modlog'))).map(r => r.doc.a).sort();
    assert.deepEqual(kinds, ['purchase', 'refund', 'refund']);
  } finally { await s.close(); }
});

test('store: spending gold on cosmetics and conveniences', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe'), ann = await s.account('Ann');
    assert.equal((await s.act(joe.cookie, 'shop', { id: 'gild' })).result.ok, false, 'no gold yet');
    await patch(s.store, joe.uid, S => { S.gold = 2000; S.jail = Date.now() + 3600_000; });

    assert.ok((await s.act(joe.cookie, 'shop', { id: 'gild' })).result.ok);
    assert.equal((await s.act(joe.cookie, 'shop', { id: 'gild' })).result.ok, false, 'cosmetics are bought once');
    assert.ok((await s.act(joe.cookie, 'shop', { id: 't_owl' })).result.ok);
    assert.ok((await s.act(joe.cookie, 'shop', { id: 't_silk' })).result.ok);
    assert.ok((await s.act(joe.cookie, 'title', { id: 'owl' })).result.ok);
    assert.equal((await s.act(joe.cookie, 'title', { id: 'ghost' })).result.ok, false, 'only owned titles');
    let pub = (await s.call('/api/world?topics=players', ann.cookie)).json.players[joe.uid];
    assert.equal(pub.gild, true);
    assert.equal(pub.ttl, 'owl');

    assert.ok((await s.act(joe.cookie, 'shop', { id: 'lawyer' })).result.ok);
    assert.equal((await s.me(joe.cookie)).jail, 0);
    assert.equal((await s.act(joe.cookie, 'shop', { id: 'doctor' })).result.ok, false, 'not in hospital');

    assert.equal((await s.act(joe.cookie, 'shop', { id: 'papers', name: 'Ann' })).result.ok, false, 'alias taken');
    assert.ok((await s.act(joe.cookie, 'shop', { id: 'papers', name: 'Lucky Joe' })).result.ok);
    pub = (await s.call('/api/world?topics=players', ann.cookie)).json.players[joe.uid];
    assert.equal(pub.name, 'Lucky Joe');
    assert.equal((await s.me(joe.cookie)).gold, 2000 - 400 - 150 - 150 - 30 - 250);
    assert.equal((await s.store.tx(tx => tx.list('gold'))).length, 5);
    // Gold cannot be handed to another player
    assert.equal((await s.act(joe.cookie, 'send', { id: ann.uid, gold: 100 })).result.ok, false);
  } finally { await s.close(); }
});

test('store: without a Stripe key the store shows but buying is off; admins can grant gold', async () => {
  const s = await boot('');
  try {
    const joe = await s.account('Joe'), boss = await s.account('Boss');
    assert.equal((await s.call('/api/store', joe.cookie)).json.enabled, false);
    assert.equal((await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'pouch' } })).json.result.ok, false);
    assert.equal(s.stripe.calls.length, 0);
    await s.store.tx(async tx => { const a = await tx.get('accounts', 'boss'); await tx.put('accounts', 'boss', { ...a, roles: ['admin'] }); });
    const r = (await s.call('/api/mod', boss.cookie, { a: 'gold', args: { uid: joe.uid, gold: 250, reason: 'contest prize' } })).json.result;
    assert.ok(r.ok, r.msg);
    assert.equal((await s.me(joe.cookie)).gold, 250);
    const inspected = (await s.call('/api/mod/player?uid=' + joe.uid, boss.cookie)).json;
    assert.equal(inspected.gold, 250);
    assert.equal(inspected.goldLog[0].d, 250);
  } finally { await s.close(); }
});

test('store: webhook signatures expire and must match the body', () => {
  const raw = '{"a":1}', t = 1_800_000_000;
  const sig = 't=' + t + ',v1=' + createHmac('sha256', WHSEC).update(t + '.' + raw).digest('hex');
  assert.equal(verifyStripeSignature(raw, sig, WHSEC, t * 1000), true);
  assert.equal(verifyStripeSignature(raw + ' ', sig, WHSEC, t * 1000), false);
  assert.equal(verifyStripeSignature(raw, sig, WHSEC, (t + 301) * 1000), false);
  assert.equal(verifyStripeSignature(raw, sig, '', t * 1000), false);
  assert.equal(verifyStripeSignature(raw, undefined, WHSEC, t * 1000), false);
});

test('gold market: bought gold is held 14 days, sales pay the seller minus 10%, and staff can reverse them', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe'), ann = await s.account('Ann'), boss = await s.account('Boss');
    await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'case' } });
    await s.webhook({ type: 'checkout.session.completed', data: { object: s.stripe.pay('cs_test_1') } });
    assert.equal((await s.me(joe.cookie)).gold, 550);

    // Freshly bought gold cannot be listed
    let r = (await s.act(joe.cookie, 'glist', { n: 100, price: 1000 })).result;
    assert.equal(r.ok, false);
    assert.match(r.msg, /14 days/);
    // Store spending uses the held gold first, so only the hold shrinks
    assert.ok((await s.act(joe.cookie, 'shop', { id: 't_owl' })).result.ok);
    assert.equal((await s.act(joe.cookie, 'glist', { n: 1, price: 1000 })).result.ok, false);

    // Two weeks later the rest can be sold
    await patch(s.store, joe.uid, S => { for (const h of S.gh || []) h.until = Date.now() - 1; });
    assert.ok((await s.act(joe.cookie, 'glist', { n: 400, price: 1000 })).result.ok);
    assert.equal((await s.me(joe.cookie)).gold, 0, 'listed gold is held by the market');
    assert.equal((await s.act(joe.cookie, 'glist', { n: 1, price: 1000 })).result.ok, false);
    const listings = (await s.call('/api/world?topics=goldmkt', ann.cookie)).json.goldmkt;
    const [id] = Object.keys(listings);
    assert.equal(listings[id].n, 400);

    assert.equal((await s.act(joe.cookie, 'gbuy', { id, n: 10 })).result.ok, false, 'not your own');
    assert.equal((await s.act(ann.cookie, 'gbuy', { id, n: 10 })).result.ok, false, 'Ann has $400 cash');
    await patch(s.store, ann.uid, S => { S.cash = 200_000; });
    assert.ok((await s.act(ann.cookie, 'gbuy', { id, n: 100 })).result.ok);
    const annState = await s.me(ann.cookie), joeState = await s.me(joe.cookie);
    assert.equal(annState.gold, 100);
    assert.equal(annState.cash, 100_000);
    assert.equal(joeState.cash, 400 + 90_000, 'seller gets the price minus 10%');
    assert.equal((await s.call('/api/world?topics=goldmkt', ann.cookie)).json.goldmkt[id].n, 300);

    // Gold bought from players can be resold at once
    assert.ok((await s.act(ann.cookie, 'glist', { n: 50, price: 2000 })).result.ok);
    // Pulling a listing returns the gold
    assert.ok((await s.act(joe.cookie, 'gunlist', { id })).result.ok);
    assert.equal((await s.me(joe.cookie)).gold, 300);

    // Staff reverse the sale from the trade history
    await s.store.tx(async tx => { const a = await tx.get('accounts', 'boss'); await tx.put('accounts', 'boss', { ...a, roles: ['admin'] }); });
    const trade = (await s.call('/api/mod/player?uid=' + ann.uid, boss.cookie)).json.ledger.find((e: any) => e.k === 'gold');
    assert.ok(trade, 'the sale is in the trade history');
    assert.equal(trade.moves[1].gold, 100);
    const undo = (await s.call('/api/mod', boss.cookie, { a: 'undo', args: { id: trade.id, reason: 'stolen card' } })).json.result;
    assert.ok(undo.ok, undo.msg);
    assert.match(undo.msg, /partly/, 'Ann still has 50 of the gold listed');
    assert.equal((await s.me(ann.cookie)).gold, 0);
    assert.equal((await s.me(ann.cookie)).cash, 200_000 - 100_000 + 100_000);
    assert.equal((await s.me(joe.cookie)).gold, 350);
    assert.equal((await s.me(joe.cookie)).cash, 400);
  } finally { await s.close(); }
});

test('fraud tracking: card, risk and flags are recorded; chargebacks freeze gold and a lost one takes it back', async () => {
  const s = await boot();
  try {
    const joe = await s.account('Joe'), ann = await s.account('Ann'), mod = await s.account('Moe'), boss = await s.account('Boss');
    await s.store.tx(async tx => {
      for (const [u, roles] of [['moe', ['moderator']], ['boss', ['admin']]] as const) { const a = await tx.get('accounts', u); await tx.put('accounts', u, { ...a, roles }); }
    });
    // Joe and Ann pay with the same card; Ann's payment looks risky to Stripe
    await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'vault' } });
    s.stripe.cards.set('pi_cs_test_1', 'fp_shared');
    await s.webhook({ type: 'checkout.session.completed', data: { object: s.stripe.pay('cs_test_1') } });
    await s.call('/api/store', ann.cookie, { a: 'checkout', args: { pack: 'pouch' } });
    s.stripe.cards.set('pi_cs_test_2', 'fp_shared');
    await s.webhook({ type: 'checkout.session.completed', data: { object: s.stripe.pay('cs_test_2') } });

    const p = (await s.store.tx(tx => tx.list('purchases'))).map(r => r.doc).find(d => d.uid === joe.uid)!;
    assert.deepEqual(p.card, { fp: 'fp_shared', brand: 'visa', last4: '4242', country: 'US' });
    assert.equal(p.risk.level, 'normal');
    assert.equal(p.ip, '127.0.0.1');
    assert.match((await s.store.tx(tx => tx.list('modlog'))).find(r => r.doc.a === 'purchase')!.doc.detail, /visa 4242 \(US\), Stripe risk normal/);

    const report = (await s.call('/api/mod', boss.cookie)).json.payments;
    assert.equal(report.purchases.length, 2);
    const joeRow = report.purchases.find((r: any) => r.uid === joe.uid);
    assert.ok(joeRow.flags.some((f: string) => /card used by 1 other account: Ann/.test(f)), joeRow.flags.join('; '));
    assert.ok(joeRow.flags.includes('account under a day old'));
    assert.equal(joeRow.email, 'joe@example.com', 'admins see emails');
    assert.equal(report.totals['test usd'].count, 2);
    assert.equal(report.totals['test usd'].cents, 1999 + 199);
    const modRow = (await s.call('/api/mod', mod.cookie)).json.payments.purchases.find((r: any) => r.uid === joe.uid);
    assert.equal(modRow.email, undefined, 'moderators do not see emails');
    assert.equal(modRow.ip, undefined);

    // Joe lists gold, then his bank opens a chargeback
    await patch(s.store, joe.uid, S => { S.gh = []; });
    assert.ok((await s.act(joe.cookie, 'glist', { n: 500, price: 100 })).result.ok);
    const disputeObj = { id: 'dp_1', payment_intent: 'pi_cs_test_1', amount: 1999, currency: 'usd', reason: 'fraudulent', status: 'needs_response' };
    assert.equal(await s.webhook({ type: 'charge.dispute.created', data: { object: disputeObj } }), 200);
    let me = await s.me(joe.cookie);
    assert.ok(me.gfz, 'gold frozen');
    assert.equal(me.gold, 1200, 'listings pulled back');
    assert.deepEqual((await s.call('/api/world?topics=goldmkt', ann.cookie)).json.goldmkt, {});
    assert.equal((await s.act(joe.cookie, 'glist', { n: 1, price: 100 })).result.ok, false);
    assert.equal((await s.call('/api/store', joe.cookie, { a: 'checkout', args: { pack: 'pouch' } })).json.result.ok, false);
    const annFlags = (await s.call('/api/mod', boss.cookie)).json.payments.purchases.find((r: any) => r.uid === ann.uid).flags;
    assert.ok(annFlags.includes('card has a chargeback'), annFlags.join('; '));

    // The bank sides with the cardholder: the gold goes and the freeze lifts
    assert.equal(await s.webhook({ type: 'charge.dispute.closed', data: { object: { ...disputeObj, status: 'lost' } } }), 200);
    me = await s.me(joe.cookie);
    assert.equal(me.gold, 0);
    assert.equal(me.gfz, undefined);
    const after = (await s.store.tx(tx => tx.list('purchases'))).map(r => r.doc).find(d => d.uid === joe.uid)!;
    assert.equal(after.st, 'lost');
    const kinds = (await s.store.tx(tx => tx.list('modlog'))).map(r => r.doc.a);
    assert.ok(kinds.includes('dispute') && kinds.includes('disputelost'));

    // Staff can freeze and unfreeze by hand
    assert.ok((await s.call('/api/mod', mod.cookie, { a: 'goldfreeze', args: { uid: ann.uid, on: true, reason: 'checking card' } })).json.result.ok);
    assert.equal((await s.act(ann.cookie, 'glist', { n: 1, price: 100 })).result.ok, false);
    const inspected = (await s.call('/api/mod/player?uid=' + ann.uid, mod.cookie)).json;
    assert.equal(inspected.goldFrozen.why, 'checking card');
    assert.ok(inspected.purchases[0].flags.length);
    assert.ok((await s.call('/api/mod', mod.cookie, { a: 'goldfreeze', args: { uid: ann.uid, on: false, reason: 'card is fine' } })).json.result.ok);
    assert.equal((await s.me(ann.cookie)).gfz, undefined);
  } finally { await s.close(); }
});
