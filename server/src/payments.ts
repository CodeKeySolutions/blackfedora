import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { GoldListing, PlayerState } from '../../shared/src/index.ts';
import { GOLD_HOLD, GOLD_PACKS, STORE_ITEMS, TITLES } from '../../shared/src/index.ts';
import { GameContext } from './game/context.ts';
import type { ModLogEntry } from './moderation.ts';
import type { Store, Tx } from './store/types.ts';

// The store: players buy gold (the premium currency) with real money through Stripe Checkout, then spend it
// on cosmetics and conveniences (the `shop` action). Nothing is charged unless STRIPE_SECRET_KEY is set,
// and a test key (sk_test_...) never moves real money.
//
// A purchase is credited exactly once, whichever arrives first: Stripe's webhook, or the player's browser
// coming back from Checkout (which asks Stripe directly). Both paths run creditSession(), which is idempotent.
// Every purchase, refund and gold movement is written down: `purchases`, `gold` (one row per change) and
// the staff audit log (`modlog`), so staff can see it in the Mod tab and the player inspector.
export interface PaymentsConfig {
  /** sk_test_... or sk_live_... Empty turns buying off (the store still shows, and spending gold works). */
  secretKey: string;
  /** whsec_... from the Stripe dashboard (or `stripe listen`). Without it webhooks are refused. */
  webhookSecret: string;
  /** Where Checkout sends the player back, e.g. https://BlackFedora.example. Falls back to the request's host. */
  publicUrl: string;
  currency: string;
}

export interface Purchase {
  uid: string;
  un: string;
  pack: string;
  gold: number;
  cents: number;
  cur: string;
  st: 'pending' | 'paid' | 'refunded' | 'expired' | 'disputed' | 'lost';
  /** Stripe Checkout session and payment intent ids. */
  sid: string;
  pi?: string;
  mode: 'test' | 'live';
  ts: number;
  paid?: number;
  /** Gold taken back after refunds, and the amount refunded so far (cents). */
  rgold?: number;
  rcents?: number;
  email?: string;
  /** Fraud evidence: the address the player started checkout from, the card used and Stripe's risk assessment. */
  ip?: string;
  card?: {
    fp: string;
    brand: string;
    last4: string;
    country: string;
  };
  risk?: {
    level: string;
    score?: number;
  };
  /** A chargeback on this purchase (status: Stripe's dispute status, e.g. needs_response, won, lost). */
  disp?: {
    id: string;
    st: string;
    reason: string;
    ts: number;
  };
}

/** One change to a player's gold. d is the change, bal the balance after it. */
export interface GoldEntry {
  uid: string;
  d: number;
  bal: number;
  why: string;
  ts: number;
  ref?: string;
}

const STRIPE = 'https://api.stripe.com/v1/';

const PENDING_LIMIT = 5;

export async function logGold(
  transaction: Tx,
  uid: string,
  d: number,
  bal: number,
  why: string,
  now: number,
  ref?: string,
) {
  await transaction.put('gold', transaction.newId(), {
    uid,
    d,
    bal,
    why,
    ts: now,
    ...(ref ? { ref } : {}),
  } satisfies GoldEntry);
}

/**
 * Lowers the held (not yet sellable) gold by up to `amount`, dropping finished holds.
 * With `ref`, only that purchase's hold is lowered (refunds); otherwise the soonest-ending holds go first.
 */
export function releaseHold(player: PlayerState, amount: number, now: number, ref?: string) {
  let left = amount;
  const holds = (player.gh || []).filter((h) => h.until > now).sort((a, b) => a.until - b.until);
  for (const h of holds) {
    if (left <= 0) break;
    if (ref && h.ref !== ref) continue;
    const t = Math.min(h.g, left);
    h.g -= t;
    left -= t;
  }
  player.gh = holds.filter((h) => h.g > 0);
}

/** Takes gold from a player loaded in the caller's transaction (the caller saves S). Store spending uses held gold first. */
export async function spendGold(
  transaction: Tx,
  uid: string,
  player: PlayerState,
  amount: number,
  why: string,
  now: number,
) {
  player.gold = (player.gold || 0) - amount;
  releaseHold(player, amount, now);
  await logGold(transaction, uid, -amount, player.gold, why, now);
}

const audit = (
  transaction: Tx,
  a: string,
  tid: string,
  tn: string,
  reason: string,
  detail: string,
  now: number,
) =>
  transaction.put('modlog', transaction.newId(), {
    a,
    by: '',
    byn: 'Stripe',
    tid,
    tn,
    reason,
    detail,
    ts: now,
  } satisfies ModLogEntry);

export const priceText = (cents: number, cur: string) =>
  (cur.toLowerCase() === 'usd' ? '$' : '') +
  (cents / 100).toFixed(2) +
  (cur.toLowerCase() === 'usd' ? '' : ' ' + cur.toUpperCase());

/**
 * Checks a Stripe-Signature header ("t=...,v1=...") against the raw request body.
 * Rejects signatures older than `tolerance` seconds so a captured webhook cannot be replayed later.
 */
export function verifyStripeSignature(
  raw: Buffer | string,
  header: string | undefined,
  secret: string,
  now = Date.now(),
  tolerance = 300,
): boolean {
  if (!header || !secret) return false;
  const parts = header.split(',').map((p) => p.trim().split('='));
  const t = Number(parts.find(([k]) => k === 't')?.[1]);
  const sigs = parts.filter(([k]) => k === 'v1').map(([, v]) => v || '');
  if (!Number.isFinite(t) || !sigs.length || Math.abs(now / 1000 - t) > tolerance) return false;
  const want = Buffer.from(
    createHmac('sha256', secret)
      .update(t + '.')
      .update(raw)
      .digest('hex'),
  );
  return sigs.some((s) => {
    const got = Buffer.from(s);
    return got.length === want.length && timingSafeEqual(got, want);
  });
}

/** The parts of a Checkout session this file reads. */
interface Session {
  id: string;
  client_reference_id?: string | null;
  payment_status?: string;
  status?: string;
  amount_total?: number;
  currency?: string;
  payment_intent?: string | null;
  livemode?: boolean;
  metadata?: Record<string, string>;
  customer_details?: {
    email?: string | null;
  } | null;
}

interface Charge {
  id: string;
  payment_intent?: string | null;
  amount?: number;
  amount_refunded?: number;
  metadata?: Record<string, string>;
}

export type Payments = ReturnType<typeof createPayments>;

export function createPayments(cfg: PaymentsConfig, fetchImpl: typeof fetch = fetch) {
  const mode: 'test' | 'live' =
    cfg.secretKey.startsWith('sk_live_') || cfg.secretKey.startsWith('rk_live_') ? 'live' : 'test';
  const currency = (cfg.currency || 'usd').toLowerCase();
  const enabled = !!cfg.secretKey;
  async function stripe<T>(
    method: 'GET' | 'POST',
    path: string,
    form?: Record<string, string>,
    idempotencyKey?: string,
  ): Promise<T> {
    const res = await fetchImpl(STRIPE + path, {
      method,
      headers: {
        authorization: 'Bearer ' + cfg.secretKey,
        ...(form ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      body: form ? new URLSearchParams(form).toString() : undefined,
    });
    const body = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new Error('stripe ' + res.status + ': ' + (body?.error?.message || 'error'));
    return body as T;
  }
  /** Card fingerprint, country and Stripe Radar's risk for a payment. Best effort: a failure only loses the evidence. */
  async function evidence(pi: string | null | undefined): Promise<
    Pick<Purchase, 'card' | 'risk'> & {
      email?: string;
    }
  > {
    if (!pi || !enabled) return {};
    try {
      const intent = await stripe<any>(
        'GET',
        'payment_intents/' + encodeURIComponent(pi) + '?expand[]=latest_charge',
      );
      const ch =
        intent.latest_charge && typeof intent.latest_charge === 'object'
          ? intent.latest_charge
          : null;
      const card = ch?.payment_method_details?.card;
      const out = ch?.outcome;
      return {
        ...(card
          ? {
              card: {
                fp: String(card.fingerprint || ''),
                brand: String(card.brand || ''),
                last4: String(card.last4 || ''),
                country: String(card.country || ''),
              },
            }
          : {}),
        ...(out?.risk_level
          ? {
              risk: {
                level: String(out.risk_level),
                ...(typeof out.risk_score === 'number' ? { score: out.risk_score } : {}),
              },
            }
          : {}),
        ...(ch?.billing_details?.email ? { email: String(ch.billing_details.email) } : {}),
      };
    } catch (e) {
      console.warn('stripe evidence failed', (e as Error).message);
      return {};
    }
  }
  /** Starts a Checkout session for one gold pack and returns the page to send the player to. */
  async function checkout(
    store: Store,
    uid: string,
    packId: string,
    origin: string,
    ip = '',
    now = Date.now(),
  ): Promise<
    | {
        url: string;
      }
    | {
        error: string;
      }
  > {
    if (!enabled) return { error: 'Buying gold is not switched on yet.' };
    const frozen = await store.tx(
      async (transaction) => (await transaction.get<PlayerState>('players', uid))?.gfz,
    );
    if (frozen)
      return { error: 'Buying gold is paused on your account while staff review a payment.' };
    const pack = Object.hasOwn(GOLD_PACKS, packId) ? GOLD_PACKS[packId] : undefined;
    if (!pack) return { error: 'Pick a gold pack.' };
    const who = await store.tx(async (transaction) => {
      const pub = await transaction.get<{
        name: string;
      }>('pub', uid);
      const recent = (
        await transaction.list<Purchase>('purchases', { where: { uid, st: 'pending' } })
      ).filter((r) => r.doc.ts > now - 3600000);
      return { name: pub?.name || uid, pending: recent.length };
    });
    if (who.pending >= PENDING_LIMIT)
      return { error: 'You have several unfinished checkouts. Finish one or wait an hour.' };
    const id = randomUUID();
    const base = (cfg.publicUrl || origin).replace(/\/+$/, '');
    let session: {
      id: string;
      url: string;
    };
    try {

       fetch('https://ads-api.reddit.com/api/v3/pixels/p2_19zhgaghc6g80/conversion_events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.REDDIT_PIXEL_TOKEN}`,
      },
      body: JSON.stringify({
        data: {
          events: [
            {
              event_at: Date.now(),
              action_source: 'website',
              type: {
                tracking_type: 'CUSTOM',
                custom_event_name: 'store_checkout',

                
              },
            },
          ],
        },
      }),
    }).catch((err) => console.error('Failed to send Reddit pixel event:', err));
      session = await stripe(
        'POST',
        'checkout/sessions',
        {
          mode: 'payment',
          // Keep standard Checkout even when the account defaults to Managed Payments.
          'managed_payments[enabled]': 'false',
          'line_items[0][quantity]': '1',
          'line_items[0][price_data][currency]': currency,
          'line_items[0][price_data][unit_amount]': String(pack.cents),
          'line_items[0][price_data][product_data][name]': pack.n + ' (' + pack.gold + ' gold)',
          'line_items[0][price_data][product_data][description]':
            'BlackFedora premium currency for cosmetics and conveniences.',
          client_reference_id: id,
          'metadata[purchase]': id,
          'metadata[uid]': uid,
          'metadata[pack]': packId,
          'payment_intent_data[metadata][purchase]': id,
          success_url: base + '/?store=paid&purchase=' + id,
          cancel_url: base + '/?store=cancelled',
        },
        id,
      );
    } catch (e) {
      console.warn('stripe checkout failed', (e as Error).message);
      return { error: 'The payment desk did not answer. Try again in a moment.' };
    }
    await store.tx((transaction) =>
      transaction.put('purchases', id, {
        uid,
        un: who.name,
        pack: packId,
        gold: pack.gold,
        cents: pack.cents,
        cur: currency,
        st: 'pending',
        sid: session.id,
        mode,
        ts: now,
        ...(ip ? { ip } : {}),
      } satisfies Purchase),
    );
    return { url: session.url };
  }
  /**
   * Credits a paid Checkout session once. Safe to call any number of times, from the webhook or the return page.
   * If the purchase row is missing (the server stopped between Stripe and the database), it is rebuilt from the
   * session's metadata, which only Stripe or our own server could have written.
   */
  async function creditSession(
    store: Store,
    s: Session,
    now = Date.now(),
  ): Promise<{
    credited: boolean;
    uid?: string;
  }> {
    if (s.payment_status !== 'paid') return { credited: false };
    const id = s.client_reference_id || s.metadata?.purchase;
    const uid = s.metadata?.uid;
    const packId = s.metadata?.pack || '';
    if (!id || !uid) return { credited: false };
    const already = await store.tx((transaction) => transaction.get<Purchase>('purchases', id));
    if (already && already.st !== 'pending' && already.st !== 'expired')
      return { credited: false, uid: already.uid };
    const ev = await evidence(s.payment_intent);
    return store.tx(async (transaction) => {
      let p = await transaction.get<Purchase>('purchases', id, { lock: true });
      if (p && p.st !== 'pending' && p.st !== 'expired') return { credited: false, uid: p.uid };
      const context = new GameContext(transaction, uid, now);
      const player = await context.loadPlayer(uid);
      if (!player) {
        console.warn('stripe: paid session for missing player', uid, s.id);
        return { credited: false };
      }
      if (!p) {
        const pack = GOLD_PACKS[packId];
        if (!pack) {
          console.warn('stripe: paid session with unknown pack', packId, s.id);
          return { credited: false };
        }
        p = {
          uid,
          un: player.name,
          pack: packId,
          gold: pack.gold,
          cents: s.amount_total ?? pack.cents,
          cur: s.currency || currency,
          st: 'pending',
          sid: s.id,
          mode,
          ts: now,
        };
      }
      const paidCents = s.amount_total ?? p.cents;
      const packName = GOLD_PACKS[p.pack]?.n || p.pack;
      p = {
        ...p,
        st: 'paid',
        paid: now,
        sid: s.id,
        pi: s.payment_intent || p.pi,
        cents: paidCents,
        cur: s.currency || p.cur,
        mode: s.livemode === undefined ? p.mode : s.livemode ? 'live' : 'test',
        ...ev,
        ...(s.customer_details?.email ? { email: s.customer_details.email } : {}),
      };
      await transaction.put('purchases', id, p);
      player.gold = (player.gold || 0) + p.gold;
      player.gh = [
        ...(player.gh || []).filter((h) => h.until > now),
        { g: p.gold, until: now + GOLD_HOLD, ref: id },
      ];
      context.note(
        player,
        'The store credited ' +
          p.gold +
          ' gold (' +
          packName +
          '). Thank you for supporting Marrow Bay.',
      );
      context.markChanged(uid);
      await context.flush();
      await logGold(
        transaction,
        uid,
        p.gold,
        player.gold,
        'Bought ' + packName + ' for ' + priceText(p.cents, p.cur),
        now,
        id,
      );
      await audit(
        transaction,
        'purchase',
        uid,
        player.name,
        'Stripe checkout' + (p.mode === 'test' ? ' (test mode)' : ''),
        packName +
          ': ' +
          p.gold +
          ' gold for ' +
          priceText(p.cents, p.cur) +
          (p.card
            ? ', ' +
              p.card.brand +
              ' ' +
              p.card.last4 +
              (p.card.country ? ' (' + p.card.country + ')' : '')
            : '') +
          (p.risk
            ? ', Stripe risk ' +
              p.risk.level +
              (p.risk.score !== undefined ? ' ' + p.risk.score : '')
            : ''),
        now,
      );
      return { credited: true, uid };
    });
  }
  /** The player's browser came back from Checkout: ask Stripe whether it was paid and credit it if so. */
  async function confirm(
    store: Store,
    uid: string,
    purchaseId: string,
    now = Date.now(),
  ): Promise<{
    ok: boolean;
    msg: string;
    credited: boolean;
  }> {
    const p = await store.tx((transaction) => transaction.get<Purchase>('purchases', purchaseId));
    if (!p || p.uid !== uid) return { ok: false, msg: 'No such purchase.', credited: false };
    if (p.st === 'paid' || p.st === 'refunded')
      return { ok: true, msg: p.gold + ' gold is in your account.', credited: false };
    if (!enabled) return { ok: false, msg: 'Buying gold is not switched on.', credited: false };
    let s: Session;
    try {
      s = await stripe<Session>('GET', 'checkout/sessions/' + encodeURIComponent(p.sid));
    } catch (e) {
      console.warn('stripe confirm failed', (e as Error).message);
      return {
        ok: false,
        msg: 'Could not reach the payment desk. Your gold arrives as soon as Stripe confirms.',
        credited: false,
      };
    }
    if (s.payment_status !== 'paid')
      return {
        ok: false,
        msg: 'Stripe has not confirmed the payment yet. Your gold arrives as soon as it does.',
        credited: false,
      };
    const r = await creditSession(store, s, now);

     fetch('https://ads-api.reddit.com/api/v3/pixels/p2_19zhgaghc6g80/conversion_events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.REDDIT_PIXEL_TOKEN}`,
      },
      body: JSON.stringify({
        data: {
          events: [
            {
              event_at: Date.now(),
              action_source: 'website',
              type: {
                tracking_type: 'CUSTOM',
                custom_event_name: 'store_checkout_completed',
                gold: p.gold,
                paid: p.cents / 100,

              },
            },
          ],
        },
      }),
    }).catch((err) => console.error('Failed to send Reddit pixel event:', err));

    return { ok: true, msg: p.gold + ' gold is in your account.', credited: r.credited };
  }
  /** Takes back gold for a refunded charge (proportional for partial refunds). Gold can go below zero. */
  async function refundCharge(
    store: Store,
    ch: Charge,
    now = Date.now(),
  ): Promise<{
    uid?: string;
  }> {
    return store.tx(async (transaction) => {
      let row = ch.metadata?.purchase
        ? {
            id: ch.metadata.purchase,
            doc: await transaction.get<Purchase>('purchases', ch.metadata.purchase, { lock: true }),
          }
        : undefined;
      if (!row?.doc && ch.payment_intent) {
        const hit = (
          await transaction.list<Purchase>('purchases', { where: { pi: ch.payment_intent } })
        )[0];
        if (hit)
          row = {
            id: hit.id,
            doc: await transaction.get<Purchase>('purchases', hit.id, { lock: true }),
          };
      }
      const p = row?.doc;
      if (!row || !p || !['paid', 'refunded', 'disputed'].includes(p.st)) return {};
      const refunded = ch.amount_refunded ?? 0;
      const total = ch.amount || p.cents;
      const owed = Math.min(p.gold, Math.ceil((p.gold * refunded) / total));
      const take = owed - (p.rgold || 0);
      if (take <= 0) return {};
      const context = new GameContext(transaction, p.uid, now);
      const player = await context.loadPlayer(p.uid);
      if (player) {
        player.gold = (player.gold || 0) - take;
        releaseHold(player, take, now, row.id);
        context.note(player, 'A store payment was refunded, so ' + take + ' gold was taken back.');
        context.markChanged(p.uid);
        await context.flush();
        await logGold(
          transaction,
          p.uid,
          -take,
          player.gold,
          'Refund of ' + priceText(refunded, p.cur) + ' on ' + (GOLD_PACKS[p.pack]?.n || p.pack),
          now,
          row.id,
        );
      }
      await transaction.put('purchases', row.id, {
        ...p,
        st: owed >= p.gold ? 'refunded' : p.st === 'disputed' ? 'disputed' : 'paid',
        rgold: owed,
        rcents: refunded,
      });
      await audit(
        transaction,
        'refund',
        p.uid,
        player?.name || p.un,
        'Stripe refund' + (p.mode === 'test' ? ' (test mode)' : ''),
        priceText(refunded, p.cur) +
          ' refunded, ' +
          take +
          ' gold taken back' +
          (player && (player.gold || 0) < 0 ? ' (balance now ' + player.gold + ')' : ''),
        now,
      );
      return { uid: p.uid };
    });
  }
  /**
   * A chargeback. While it is open the player cannot sell gold or buy more, and their gold market listings are pulled.
   * If the bank sides with the cardholder (lost), the gold from that purchase is taken back, like a full refund.
   */
  async function dispute(
    store: Store,
    type: string,
    d: any,
    now: number,
  ): Promise<{
    uid?: string;
  }> {
    return store.tx(async (transaction) => {
      const hit = d.payment_intent
        ? (await transaction.list<Purchase>('purchases', { where: { pi: d.payment_intent } }))[0]
        : undefined;
      const amount = priceText(d.amount || 0, d.currency || currency);
      const why = d.reason ? ', reason: ' + d.reason : '';
      if (!hit) {
        if (type === 'charge.dispute.created')
          await audit(
            transaction,
            'dispute',
            '',
            'unknown player',
            'Stripe dispute (chargeback) opened',
            amount + why + ' (no matching purchase)',
            now,
          );
        return {};
      }
      const id = hit.id;
      const p = (await transaction.get<Purchase>('purchases', id, { lock: true }))!;
      const st = String(d.status || '');
      const context = new GameContext(transaction, p.uid, now);
      const player = await context.loadPlayer(p.uid);
      const next: Purchase = {
        ...p,
        disp: { id: String(d.id || ''), st, reason: String(d.reason || ''), ts: p.disp?.ts || now },
      };
      if (
        type === 'charge.dispute.created' ||
        (type === 'charge.dispute.updated' &&
          p.st === 'paid' &&
          !['won', 'lost', 'warning_closed'].includes(st))
      ) {
        next.st = 'disputed';
        if (player) {
          player.gfz = { why: 'Chargeback on a store payment', ts: now, auto: true };
          let back = 0;
          for (const r of await transaction.list<GoldListing>('goldmkt', {
            where: { sid: p.uid },
          })) {
            back += r.doc.n;
            await transaction.del('goldmkt', r.id);
            context.invalidate('goldmkt');
          }
          if (back) {
            player.gold = (player.gold || 0) + back;
            await logGold(
              transaction,
              p.uid,
              back,
              player.gold,
              'Gold market listings pulled: chargeback opened',
              now,
              id,
            );
          }
          context.note(
            player,
            'Your bank opened a dispute on a store payment. Selling gold and buying gold in the store are paused until it is settled.',
          );
          context.markChanged(p.uid);
        }
        if (type === 'charge.dispute.created')
          await audit(
            transaction,
            'dispute',
            p.uid,
            player?.name || p.un,
            'Stripe dispute (chargeback) opened',
            amount +
              why +
              '. Gold selling frozen' +
              (p.card ? ', card ' + p.card.brand + ' ' + p.card.last4 : ''),
            now,
          );
      }
      if (type === 'charge.dispute.closed') {
        const lost = st === 'lost';
        const take = lost ? Math.max(0, p.gold - (p.rgold || 0)) : 0;
        next.st = lost ? 'lost' : (p.rgold || 0) >= p.gold ? 'refunded' : 'paid';
        if (player && take) {
          player.gold = (player.gold || 0) - take;
          releaseHold(player, take, now, id);
          await logGold(
            transaction,
            p.uid,
            -take,
            player.gold,
            'Chargeback lost on ' + (GOLD_PACKS[p.pack]?.n || p.pack),
            now,
            id,
          );
          context.note(
            player,
            'A disputed store payment was charged back, so ' + take + ' gold was taken back.',
          );
        }
        if (lost) next.rgold = p.gold;
        await transaction.put('purchases', id, next);
        // Lift an automatic freeze once no other dispute on this player is open.
        const open = (
          await transaction.list<Purchase>('purchases', { where: { uid: p.uid, st: 'disputed' } })
        ).filter((r) => r.id !== id);
        if (player && player.gfz?.auto && !open.length) {
          delete player.gfz;
          context.note(player, 'The payment dispute is settled. Gold selling is open again.');
        }
        if (player) context.markChanged(p.uid);
        await context.flush();
        await audit(
          transaction,
          lost ? 'disputelost' : 'disputewon',
          p.uid,
          player?.name || p.un,
          'Stripe dispute closed: ' + st,
          amount +
            (take
              ? ', ' +
                take +
                ' gold taken back' +
                (player && (player.gold || 0) < 0 ? ' (balance now ' + player.gold + ')' : '')
              : ''),
          now,
        );
        return { uid: p.uid };
      }
      await transaction.put('purchases', id, next);
      await context.flush();
      return { uid: p.uid };
    });
  }
  /** Handles one verified webhook event. Returns the player whose state changed, if any. */
  async function handleEvent(
    store: Store,
    event: {
      type?: string;
      data?: {
        object?: any;
      };
    },
    now = Date.now(),
  ): Promise<{
    uid?: string;
  }> {
    const obj = event.data?.object;
    if (!obj) return {};
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        return creditSession(store, obj, now);
      case 'checkout.session.expired': {
        const id = obj.client_reference_id || obj.metadata?.purchase;
        if (id)
          await store.tx(async (transaction) => {
            const p = await transaction.get<Purchase>('purchases', id, { lock: true });
            if (p?.st === 'pending')
              await transaction.put('purchases', id, { ...p, st: 'expired' });
          });
        return {};
      }
      case 'charge.refunded':
        return refundCharge(store, obj, now);
      case 'charge.dispute.created':
      case 'charge.dispute.updated':
      case 'charge.dispute.closed':
        return dispute(store, event.type, obj, now);
    }
    return {};
  }
  /** What the Store screen shows. */
  async function overview(store: Store, uid: string) {
    return store.tx(async (transaction) => {
      const player = await transaction.get<PlayerState>('players', uid);
      const purchases = (await transaction.list<Purchase>('purchases', { where: { uid } }))
        .filter((r) => r.doc.st !== 'pending' && r.doc.st !== 'expired')
        .map((r) => ({
          id: r.id,
          pack: r.doc.pack,
          gold: r.doc.gold,
          price: priceText(r.doc.cents, r.doc.cur),
          st: r.doc.st,
          ts: r.doc.paid || r.doc.ts,
        }))
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 20);
        fetch('https://ads-api.reddit.com/api/v3/pixels/p2_19zhgaghc6g80/conversion_events', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.REDDIT_PIXEL_TOKEN}`,
      },
      body: JSON.stringify({
        data: {
          events: [
            {
              event_at: Date.now(),
              action_source: 'website',
              type: {
                tracking_type: 'CUSTOM',
                custom_event_name: 'store_overview',
              },
            },
          ],
        },
      }),
    }).catch((err) => console.error('Failed to send Reddit pixel event:', err));
      return {
        enabled,
        mode,
        currency,
        packs: Object.entries(GOLD_PACKS).map(([id, p]) => ({
          id,
          ...p,
          price: priceText(p.cents, currency),
        })),
        items: STORE_ITEMS,
        titles: TITLES,
        gold: player?.gold || 0,
        perks: player?.perks || [],
        title: player?.title || '',
        purchases,
      };
    });
  }
  return {
    enabled,
    mode,
    checkout,
    confirm,
    creditSession,
    handleEvent,
    overview,
    verify: (raw: Buffer, sig: string | undefined, now?: number) =>
      verifyStripeSignature(raw, sig, cfg.webhookSecret, now),
  };
}
