// Every rule of the game. Each action runs on the server, inside one store transaction, so cross-player
// effects (a sale, a mugging, a bounty, street tax) apply directly and atomically. No client is trusted.
import {
  REC, RAW, DIST, CRIMES, USE, CD, TR, MAXEN, MAXNE, FEE, MIN, SEC, HOUR, DAY,
  lvl, maxHp, skLvl, gv, guard, qm, count, ln, label, skey, fmtDur, money, clamp, slug, pawnPrice,
  statusOf, crimeBlock, crimeP, turfOwner, cleanArt, STORE_ITEMS, TITLES, GOLD_FEE, GOLD_HOLD, sellableGold, heldGold,
} from '../../../shared/src/index.ts';
import type { PlayerState, Listing, Order, Bounty, Family, Roster, GoldListing } from '../../../shared/src/index.ts';
import { Ctx, ok, no, addItem, takeKey, takeAny } from './ctx.ts';
import { recordTrade } from './ledger.ts';
import { logGold, spendGold } from '../payments.ts';
import { isActive, sanctionsOf } from '../moderation.ts';
import { blockedName, cleanChat, filterSettings } from '../filter.ts';
import type { Result } from '../../../shared/src/index.ts';

type A = Record<string, any>;
export type Action = (c: Ctx, a: A) => Promise<Result>;

const int = (x: unknown) => Math.floor(Number(x) || 0);
const str = (x: unknown, max = 200) => String(x == null ? '' : x).slice(0, max);

function wear(c: Ctx, S: PlayerState, slot: 'weapon' | 'armor' | 'style' | 'tool') {
  const it = S.eq[slot];
  if (!it) return;
  it.u--;
  if (it.u <= 0) { c.note(S, 'Your ' + ln(it.k) + ' fell apart.'); S.eq[slot] = null; }
}

function preflight(c: Ctx, needFree: boolean): Result | null {
  const st = statusOf(c.S, c.now);
  if (st.jail) return no('You are in jail for ' + fmtDur(c.S.jail - c.now) + '.');
  if (needFree && st.hosp) return no('You are in hospital for ' + fmtDur(c.S.hosp - c.now) + '.');
  return null;
}

/** Street tax: outsiders pay 8% to whichever family holds the district (paid straight to its Don); the holders get +10%. */
async function settle(c: Ctx, gross: number, dist: string) {
  const W = await c.world(), o = turfOwner(W, dist, c.now), f = await c.famOf(c.uid);
  let cash = gross, tax = 0;
  if (o) {
    if (f && f === o.fid) cash = Math.round(gross * 1.1);
    else {
      const don = W.fams[o.fid].don;
      const D = don !== c.uid ? await c.player(don) : undefined;
      if (D) {
        tax = Math.round(gross * 0.08); cash = gross - tax;
        D.cash += tax; D.st.earned += tax; c.save(D);
      }
    }
  }
  return { cash, tax };
}

/* ---------------- streets ---------------- */
const hustle: Action = async (c, a) => {
  const S = c.S, e = preflight(c, false); if (e) return e;
  const d = str(a.d, 20), D = DIST[d];
  if (!D) return no('Unknown district.');
  if (S.en < 5) return no('You need 5 energy.');
  S.en -= 5; S.dist = d;
  const total = D.drops.reduce((x, y) => x + y[1], 0), got: Record<string, number> = {};
  const n = 2 + (c.rnd() < 0.5 ? 1 : 0) + Math.floor(lvl(S) / 10);
  for (let i = 0; i < n; i++) {
    let r = c.rnd() * total, pick = D.drops[0][0];
    for (const [k, w] of D.drops) { if (r < w) { pick = k; break; } r -= w; }
    got[pick] = (got[pick] || 0) + 1;
  }
  for (const [k, q] of Object.entries(got)) addItem(S, k, 0, '', '', q, 0);
  const s = await settle(c, c.ri(8, 22) + lvl(S), d);
  S.cash += s.cash; S.st.earned += s.cash; S.xp += 2;
  await c.addTurf(d, 2);
  const txt = Object.entries(got).map(([k, q]) => q + '× ' + ln(k)).join(', ');
  return ok('Worked ' + D.n + ': ' + txt + ' and ' + money(s.cash) + (s.tax ? ' (street tax ' + money(s.tax) + ')' : '') + '.');
};

const crime: Action = async (c, a) => {
  const S = c.S, cr = CRIMES.find(x => x.id === a.id);
  if (!cr) return no('Unknown job.');
  const e = preflight(c, true); if (e) return e;
  const d = DIST[a.d] ? String(a.d) : S.dist;
  const b = crimeBlock(S, cr); if (b) return no('Requires: ' + b + '.');
  if (S.ne < cr.ne) return no('You need ' + cr.ne + ' nerve.');
  const W = await c.world(), fid = await c.famOf(c.uid), p = crimeP(S, W, fid, cr, d, c.now);
  S.ne -= cr.ne;
  let goods = 0;
  if (cr.need) for (const [k, q] of Object.entries(cr.need)) (takeAny(S, k, q) || []).forEach(x => { goods += x.n * REC[k].v * qm(x.q) * (cr.mult || 1); });
  S.heat = Math.min(100, S.heat + cr.heat); S.st.crimes++; S.dist = d;
  wear(c, S, 'style'); if (cr.gear && cr.gear.weapon) wear(c, S, 'weapon'); if (cr.tool) wear(c, S, 'tool');
  if (c.rnd() < p) {
    const gross = Math.round((c.ri(cr.cash[0], cr.cash[1]) + goods) * (1 + 0.01 * (lvl(S) - 1))), s = await settle(c, gross, d);
    S.cash += s.cash; S.st.earned += s.cash; S.xp += cr.xp;
    await c.addTurf(d, cr.ne * 1.2);
    if (s.cash >= 1000) await c.feed('heist', S.name + ' pulled off "' + cr.n + '" in ' + DIST[d].n + ' for ' + money(s.cash) + '.');
    return ok('Success: ' + cr.n + '. You clear ' + money(s.cash) + (s.tax ? ' after ' + money(s.tax) + ' street tax' : '') + '.');
  }
  await c.addTurf(d, cr.ne * 0.4); S.xp += Math.ceil(cr.xp / 4);
  if (c.rnd() < 0.55 + S.heat / 250) {
    const m = Math.round(c.ri(cr.jail[0], cr.jail[1]) * (1 + S.heat / 100));
    S.jail = c.now + m * MIN;
    if (cr.ne >= 6) await c.feed('jail', S.name + ' was pinched on "' + cr.n + '" and got ' + m + ' minutes.');
    return no('Busted. ' + m + ' minutes in the cells.');
  }
  const dmg = c.ri(10, 30);
  S.hp -= dmg;
  let m = 'Botched it and took ' + dmg + ' in damage.';
  if (S.hp <= 0) { S.hp = Math.round(maxHp(S) * 0.2); S.hosp = c.now + c.ri(8, 16) * MIN; m = 'Botched it and ended up in hospital for ' + fmtDur(S.hosp - c.now) + '.'; await c.death(S, 'job', { x: cr.n }); }
  return no(m);
};

/* ---------------- workshop & stash ---------------- */
const craft: Action = async (c, a) => {
  const S = c.S, n = clamp(int(a.n) || 1, 1, 10), r = REC[a.r];
  if (!r) return no('Unknown recipe.');
  if (skLvl(S, r.t) < r.lvl) return no('Needs ' + TR[r.t] + ' level ' + r.lvl + '.');
  if (S.q.length >= 3) return no('Your bench is full. Three jobs at a time.');
  const en = r.en * n;
  if (S.en < en) return no('Needs ' + en + ' energy.');
  for (const [k, q] of Object.entries(r.in)) if (count(S, k) < q * n) return no('Missing ' + q * n + '× ' + ln(k) + '.');
  const inQ: number[] = [];
  for (const [k, q] of Object.entries(r.in)) {
    const t = takeAny(S, k, q * n)!;
    if (REC[k]) t.forEach(x => { for (let i = 0; i < x.n; i++) inQ.push(x.q); });
  }
  const bonus = inQ.length ? (inQ.reduce((x, y) => x + y, 0) / inQ.length - 50) * 0.25 : 0;
  S.en -= en;
  S.q.push({ r: a.r, n, done: c.now + r.sec * n * (n > 1 ? 0.85 : 1) * SEC, b: bonus });
  return ok('Started ' + n + '× ' + r.n + '.');
};

const equip: Action = async (c, a) => {
  const S = c.S, s = S.inv.find(x => skey(x) === a.key), r = s && REC[s.k];
  if (!r || !r.slot) return no('That cannot be equipped.');
  const old = S.eq[r.slot], it = takeKey(S, a.key, 1)!;
  S.eq[r.slot] = { k: it.k, q: it.q, m: it.m, mn: it.mn, u: it.u };
  if (old) addItem(S, old.k, old.q, old.m, old.mn, 1, old.u);
  return ok('Equipped ' + label(it) + '.');
};
const unequip: Action = async (c, a) => {
  const S = c.S, slot = a.slot as 'weapon', it = S.eq[slot];
  if (!it) return no('Nothing there.');
  addItem(S, it.k, it.q, it.m, it.mn, 1, it.u); S.eq[slot] = null;
  return ok('Put it back in your stash.');
};
const use: Action = async (c, a) => {
  const S = c.S, now = c.now, s = S.inv.find(x => skey(x) === a.key);
  if (!s) return no('Item not found.');
  const u = USE[s.k];
  if (!u) return no('That is not something you can use.');
  if (u.cd && (S.cd[u.cd] || 0) > now) return no('Wait ' + fmtDur(S.cd[u.cd] - now) + ' before another.');
  if (u.jail && S.jail <= now) return no('You are not in jail.');
  if (u.hosp && S.hosp <= now) return no('You are not in hospital.');
  const m = qm(s.q), parts: string[] = [];
  takeKey(S, a.key, 1);
  if (u.cd) S.cd[u.cd] = now + CD[u.cd] * SEC;
  if (u.en) { const g = Math.round(u.en * m); S.en = Math.min(MAXEN * 2, S.en + g); parts.push('+' + g + ' energy'); }
  if (u.ne) { const g = Math.round(u.ne * m); S.ne = Math.min(MAXNE * 2, S.ne + g); parts.push('+' + g + ' nerve'); }
  if (u.hp) { const g = Math.round(u.hp * m); S.hp = Math.min(maxHp(S), S.hp + g); parts.push('+' + g + ' life'); }
  if (u.hosp) { S.hosp = Math.max(now, S.hosp - Math.round(u.hosp * m) * MIN); parts.push('hospital time cut'); }
  if (u.jail) { S.jail = 0; parts.push('walked out of jail'); }
  if (u.heat) { const g = Math.round(u.heat * m); S.heat = Math.max(0, S.heat - g); parts.push('-' + g + ' heat'); }
  return ok('Used ' + label(s) + ': ' + parts.join(', ') + '.');
};
const pawn: Action = async (c, a) => {
  const S = c.S, n = int(a.n), s = S.inv.find(x => skey(x) === a.key);
  if (!s || !(n > 0) || s.n < n) return no('You do not hold that many.');
  const p = pawnPrice(s) * n;
  takeKey(S, a.key, n); S.cash += p;
  return ok('The pawnbroker pays ' + money(p) + '.');
};

/* ---------------- market ---------------- */
const MAX_LISTINGS = 25, MAX_ORDERS = 10;

const list: Action = async (c, a) => {
  const S = c.S, n = int(a.n), price = int(a.price);
  if (!(n > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  const s = S.inv.find(x => skey(x) === a.key);
  if (!s || s.n < n) return no('You do not hold that many.');
  const mine = await c.tx.list('market', { where: { sid: c.uid } });
  if (mine.length >= MAX_LISTINGS) return no('You can only keep ' + MAX_LISTINGS + ' listings open.');
  const it = takeKey(S, a.key, n)!;
  const doc: Listing = { sid: c.uid, sn: S.name, k: it.k, q: it.q, m: it.m, mn: it.mn, u: it.u, n, p: price, ts: c.now };
  await c.tx.put('market', c.tx.newId(), doc); c.touch('market');
  return ok('Listed ' + n + '× ' + label(it) + ' at ' + money(price) + ' each.');
};
const buy: Action = async (c, a) => {
  const S = c.S, qty = int(a.qty);
  if (!(qty > 0)) return no('Enter a quantity.');
  const L = await c.tx.get<Listing>('market', str(a.id, 40), { lock: true });
  if (!L || !(L.n > 0)) return no('That listing is gone.');
  if (L.sid === c.uid) return no('That is your own listing.');
  if (L.n < qty) return no('Only ' + L.n + ' left.');
  const total = L.p * qty;
  if (S.cash < total) return no('You cannot afford that.');
  const seller = await c.player(L.sid);
  const fee = Math.floor(total * FEE), net = total - fee;
  if (seller) {
    seller.cash += net; seller.st.sold += qty; seller.st.earned += net;
    c.note(seller, 'Sold ' + qty + '× ' + label(L) + ' to ' + S.name + ': +' + money(net) + ' (cut ' + money(fee) + ').'); c.save(seller);
  }
  if (L.n - qty > 0) await c.tx.put('market', a.id, { ...L, n: L.n - qty }); else await c.tx.del('market', a.id);
  c.touch('market');
  S.cash -= total; addItem(S, L.k, L.q, L.m, L.mn, qty, L.u);
  await recordTrade(c, 'buy', S.name + ' bought ' + qty + '× ' + label(L) + ' from ' + L.sn + ' for ' + money(total), [
    { from: c.uid, fn: S.name, to: L.sid, tn: L.sn, paid: total, got: seller ? net : 0 },
    { from: L.sid, fn: L.sn, to: c.uid, tn: S.name, item: { k: L.k, q: L.q, m: L.m, mn: L.mn, u: L.u, n: qty } },
  ]);
  await c.feed('sale', S.name + ' bought ' + qty + '× ' + label(L) + (L.m ? ' (made by ' + L.mn + ')' : '') + ' from ' + L.sn + ' for ' + money(total) + '.');
  return ok('Bought ' + qty + '× ' + label(L) + ' for ' + money(total) + '.');
};
const unlist: Action = async (c, a) => {
  const L = await c.tx.get<Listing>('market', str(a.id, 40), { lock: true });
  if (!L) return no('Already sold.');
  if (L.sid !== c.uid) return no('Not your listing.');
  await c.tx.del('market', a.id); c.touch('market');
  addItem(c.S, L.k, L.q, L.m, L.mn, L.n, L.u);
  return ok('Pulled the listing. Items are back in your stash.');
};
const order: Action = async (c, a) => {
  const S = c.S, k = str(a.k, 20), n = int(a.n), price = int(a.price), minQ = clamp(int(a.minQ), 0, 99);
  if (!(RAW[k] || REC[k])) return no('Pick an item.');
  if (!(n > 0) || !(price > 0)) return no('Enter a quantity and a price.');
  if (price > 10000000) return no('That price is not serious.');
  if ((await c.tx.list('orders', { where: { rid: c.uid } })).length >= MAX_ORDERS) return no('You can keep ' + MAX_ORDERS + ' requests open.');
  const total = n * price;
  if (S.cash < total) return no('You need ' + money(total) + ' to escrow.');
  S.cash -= total;
  const doc: Order = { rid: c.uid, rn: S.name, k, mq: RAW[k] ? 0 : minQ, n, p: price, ts: c.now };
  await c.tx.put('orders', c.tx.newId(), doc); c.touch('orders');
  await c.feed('order', S.name + ' wants ' + n + '× ' + ln(k) + (doc.mq ? ' Q' + doc.mq + '+' : '') + ' at ' + money(price) + ' each.');
  return ok('Request posted. ' + money(total) + ' held in escrow.');
};
const fill: Action = async (c, a) => {
  const S = c.S;
  let n = int(a.n);
  const id = str(a.id, 40), O = await c.tx.get<Order>('orders', id, { lock: true });
  if (!O || !(O.n > 0)) return no('That request is gone.');
  if (O.rid === c.uid) return no('That is your own request.');
  if (!(n > 0)) return no('Enter a quantity.');
  n = Math.min(n, O.n);
  const taken = takeAny(S, O.k, n, O.mq || 0);
  if (!taken) return no('You need ' + n + '× ' + ln(O.k) + (O.mq ? ' of Q' + O.mq + ' or better' : '') + '.');
  const buyer = await c.player(O.rid);
  if (buyer) {
    taken.forEach(t => addItem(buyer, t.k, t.q, t.m, t.mn, t.n, t.u));
    c.note(buyer, 'Delivered by ' + S.name + ': ' + n + '× ' + ln(O.k) + '.'); c.save(buyer);
  } else taken.forEach(t => addItem(S, t.k, t.q, t.m, t.mn, t.n, t.u));
  if (O.n - n > 0) await c.tx.put('orders', id, { ...O, n: O.n - n }); else await c.tx.del('orders', id);
  c.touch('orders');
  const pay = O.p * n, fee = Math.floor(pay * 0.03);
  S.cash += pay - fee; S.st.sold += n; S.st.earned += pay - fee;
  await recordTrade(c, 'fill', S.name + ' delivered ' + n + '× ' + ln(O.k) + ' to ' + O.rn + ' for ' + money(pay), [
    { from: O.rid, fn: O.rn, to: c.uid, tn: S.name, paid: pay, got: pay - fee },
    ...(buyer ? taken.map(t => ({ from: c.uid, fn: S.name, to: O.rid, tn: O.rn, item: t })) : []),
  ]);
  await c.feed('order', S.name + ' delivered ' + n + '× ' + ln(O.k) + ' to ' + O.rn + ' for ' + money(pay) + '.');
  return ok('Delivered ' + n + '× ' + ln(O.k) + ' for ' + money(pay - fee) + ' (3% cut).');
};
const uncancel: Action = async (c, a) => {
  const id = str(a.id, 40), O = await c.tx.get<Order>('orders', id, { lock: true });
  if (!O || !(O.n > 0)) return no('Already filled.');
  if (O.rid !== c.uid) return no('Not your request.');
  await c.tx.del('orders', id); c.touch('orders');
  c.S.cash += O.n * O.p;
  return ok('Request cancelled. ' + money(O.n * O.p) + ' refunded.');
};
const send: Action = async (c, a) => {
  const S = c.S, n = int(a.n), to = str(a.to, 40);
  if (to === c.uid) return no('Pick another player.');
  const T = await c.player(to);
  if (!T) return no('Pick another player.');
  const s = S.inv.find(x => skey(x) === a.key);
  if (!s || !(n > 0) || s.n < n) return no('You do not hold that many.');
  const it = takeKey(S, a.key, n)!;
  addItem(T, it.k, it.q, it.m, it.mn, it.n, it.u);
  c.note(T, S.name + ' sent you ' + n + '× ' + ln(it.k) + (it.q ? ' Q' + it.q : '') + '.'); c.save(T);
  await recordTrade(c, 'send', S.name + ' sent ' + n + '× ' + label(it) + ' to ' + T.name, [{ from: c.uid, fn: S.name, to, tn: T.name, item: it }]);
  return ok('Sent ' + n + '× ' + label(it) + ' to ' + T.name + '.');
};

/* ---------------- pvp ---------------- */
async function claimBounties(c: Ctx, tid: string): Promise<number> {
  let tot = 0;
  for (const r of await c.tx.list<Bounty>('bounties', { where: { tid } })) {
    if (r.doc.pid === c.uid || !(r.doc.amt > 0)) continue;
    await c.tx.del('bounties', r.id); tot += r.doc.amt;
    await recordTrade(c, 'bounty', c.S.name + ' collected ' + r.doc.pn + "'s " + money(r.doc.amt) + ' bounty on ' + r.doc.tn,
      [{ from: r.doc.pid, fn: r.doc.pn, to: c.uid, tn: c.S.name, paid: r.doc.amt, got: r.doc.amt }]);
  }
  if (tot) {
    c.touch('bounties'); c.S.cash += tot; c.S.st.earned += tot;
    await c.feed('bounty', c.S.name + ' collected a ' + money(tot) + ' bounty.');
  }
  return tot;
}
const mug: Action = async (c, a) => {
  const S = c.S, tid = str(a.tid, 40), now = c.now, e = preflight(c, true); if (e) return e;
  if (tid === c.uid) return no('Pick another player.');
  const T = await c.player(tid);
  if (!T) return no('Pick another player.');
  if (S.en < 10) return no('You need 10 energy.');
  if (now - T.created < 2 * HOUR) return no(T.name + ' just arrived. New faces are left alone for two hours.');
  const mf = await c.famOf(c.uid);
  if (mf && (await c.famOf(tid)) === mf) return no('You do not mug your own family.');
  if (S.lastHit[tid] && now - S.lastHit[tid] < 30 * MIN) return no('You already worked ' + T.name + ' over recently.');
  if (T.hosp > now) return no(T.name + ' is laid up in hospital for another ' + fmtDur(T.hosp - now) + '.');
  if (T.jail > now) return no(T.name + ' is in jail.');
  S.en -= 10;
  const A = (25 + 5 * lvl(S) + gv(S, 'weapon', 'pow') + 0.5 * gv(S, 'style', 'chm')) * (0.75 + 0.5 * c.rnd());
  const D = (25 + 5 * lvl(T) + guard(T)) * (0.75 + 0.5 * c.rnd());
  const w = S.eq.weapon, wl = w ? ln(w.k) + ' Q' + w.q + (w.m && w.m !== c.uid ? ' made by ' + w.mn : '') : 'bare fists';
  wear(c, S, 'weapon'); S.lastHit[tid] = now;
  const win = A > D;
  let extra = '';
  if (win) {
    const exposed = Math.max(0, T.cash), loot = exposed < 20 ? 0 : Math.min(Math.floor(exposed * (0.15 + 0.15 * c.rnd())), 300 + 400 * lvl(S));
    S.cash += loot; S.st.earned += loot; S.st.wins++; S.xp += 12; S.heat = Math.min(100, S.heat + 12);
    T.cash -= loot; T.st.mugged++; T.hosp = Math.max(T.hosp, now + c.ri(8, 20) * 60 * SEC); T.hp = Math.min(T.hp, Math.round(maxHp(T) * 0.25));
    wear(c, T, 'armor'); c.note(T, S.name + ' mugged you for ' + money(loot) + ' with ' + wl + '.'); c.save(T);
    const b = await claimBounties(c, tid); if (b) extra = ' Plus a ' + money(b) + ' bounty.';
    if (loot) await recordTrade(c, 'mug', S.name + ' mugged ' + T.name + ' for ' + money(loot), [{ from: tid, fn: T.name, to: c.uid, tn: S.name, paid: loot, got: loot }]);
    await c.feed('mug', S.name + ' mugged ' + T.name + ' for ' + money(loot) + ' using ' + wl + '.');
    await c.death(T, 'mug', { by: S, w: w ? ln(w.k) : 'bare fists' });
    return ok('You roughed up ' + T.name + ' and took ' + money(loot) + '.' + extra);
  }
  S.hosp = Math.max(S.hosp, now + c.ri(6, 14) * MIN); S.hp = Math.min(S.hp, Math.round(maxHp(S) * 0.3)); S.xp += 3;
  T.xp += 5; c.note(T, S.name + ' tried to mug you and got the worst of it.'); c.save(T);
  await c.feed('mug', S.name + ' tried to mug ' + T.name + ' and was beaten back.');
  await c.death(S, 'fight', { by: T });
  return no(T.name + ' got the better of you. You are hospitalised for ' + fmtDur(S.hosp - now) + '.');
};
const bounty: Action = async (c, a) => {
  const S = c.S, tid = str(a.tid, 40), amt = int(a.amt), T = await c.player(tid);
  if (!T || tid === c.uid) return no('Pick another player.');
  if (!(amt >= 500)) return no('Minimum bounty is $500.');
  if (amt > 100000000) return no('That bounty is not serious.');
  const cost = Math.ceil(amt * 1.1);
  if (S.cash < cost) return no('You need ' + money(cost) + ' (includes a 10% broker fee).');
  S.cash -= cost;
  await c.tx.put('bounties', c.tx.newId(), { tid, tn: T.name, pid: c.uid, pn: S.name, amt, ts: c.now } satisfies Bounty); c.touch('bounties');
  await c.feed('bounty', S.name + ' put ' + money(amt) + ' on ' + T.name + "'s head.");
  return ok('Bounty posted on ' + T.name + '.');
};
const uncbounty: Action = async (c, a) => {
  const id = str(a.id, 40), b = await c.tx.get<Bounty>('bounties', id, { lock: true });
  if (!b || !(b.amt > 0)) return no('Already claimed.');
  if (b.pid !== c.uid) return no('Not your bounty.');
  await c.tx.del('bounties', id); c.touch('bounties');
  c.S.cash += b.amt;
  return ok('Bounty withdrawn. ' + money(b.amt) + ' back (broker fee kept).');
};

/* ---------------- families ---------------- */
async function claimName(c: Ctx, coll: string, name: string, owner: string): Promise<boolean> {
  const key = slug(name), cur = await c.tx.get<{ o: string }>(coll, key, { lock: true });
  if (cur && cur.o && cur.o !== owner) return false;
  await c.tx.put(coll, key, { o: owner, n: name, ts: c.now });
  return true;
}
const fnew: Action = async (c, a) => {
  const S = c.S, name = str(a.name, 40).trim(), tag = str(a.tag, 10).trim().toUpperCase();
  if (await c.famOf(c.uid)) return no('Leave your current family first.');
  if (lvl(S) < 3) return no('Reach level 3 first.');
  if (S.cash < 5000) return no('Founding a family costs $5,000.');
  if (!/^[A-Za-z0-9 '\-]{3,22}$/.test(name)) return no('Name: 3 to 22 letters, numbers or spaces.');
  if (!/^[A-Z0-9]{2,4}$/.test(tag)) return no('Tag: 2 to 4 letters or numbers.');
  if (Object.values(await c.fams()).some(f => f.tag === tag)) return no('That tag is taken.');
  if (blockedName(name + ' ' + tag, await filterSettings(c.tx))) return no('Pick a different family name or tag.');
  const fid = c.tx.newId();
  if (!(await claimName(c, 'fnames', name, fid))) return no('That family name is taken.');
  await c.putFam(fid, { name, tag, don: c.uid, dn: S.name, ts: c.now, motto: '', crest: '' });
  await c.putRoster(fid + '_' + c.uid, { fid, uid: c.uid, st: 'm', role: 'don', ts: c.now, n: S.name });
  S.cash -= 5000;
  await c.feed('family', S.name + ' founded the ' + name + ' [' + tag + '] family.');
  return ok('The ' + name + ' family is open for business.');
};
const fapply: Action = async (c, a) => {
  const fid = str(a.id, 40), f = (await c.fams())[fid];
  if (await c.famOf(c.uid)) return no('You already belong to a family.');
  if (!f) return no('No such family.');
  await c.putRoster(fid + '_' + c.uid, { fid, uid: c.uid, st: 'p', role: 'sol', ts: c.now, n: c.S.name });
  return ok('Application sent to ' + f.dn + '.');
};
const fok: Action = async (c, a) => {
  const rid = str(a.id, 80), R = await c.roster(), r = R[rid], f = r && (await c.fams())[r.fid];
  if (!f || f.don !== c.uid) return no('Only the Don decides.');
  if (await c.famOf(r.uid)) { await c.delRoster(rid); return no(r.n + ' already joined another family.'); }
  await c.putRoster(rid, { ...r, st: 'm', ts: c.now });
  await c.feed('family', r.n + ' was made a member of ' + f.name + '.');
  return ok(r.n + ' is in.');
};
const fkick: Action = async (c, a) => {
  const rid = str(a.id, 80), r = (await c.roster())[rid], f = r && (await c.fams())[r.fid];
  if (!r || !f) return no('Gone already.');
  if (f.don !== c.uid && r.uid !== c.uid) return no('Only the Don can do that.');
  if (r.role === 'don') return no('Hand the family over first.');
  await c.delRoster(rid);
  return ok(r.uid === c.uid ? 'You left the family.' : r.n + ' is out.');
};
const fhand: Action = async (c, a) => {
  const R = await c.roster(), rid = str(a.id, 80), r = R[rid], f = r && (await c.fams())[r.fid];
  if (!f || f.don !== c.uid || r.st !== 'm' || r.uid === c.uid) return no('Pick a member.');
  await c.putFam(r.fid, { ...f, don: r.uid, dn: r.n });
  await c.putRoster(r.fid + '_' + c.uid, { ...R[r.fid + '_' + c.uid], role: 'cap' });
  await c.putRoster(rid, { ...r, role: 'don' });
  await c.feed('family', c.S.name + ' handed ' + f.name + ' to ' + r.n + '.');
  return ok(r.n + ' is the new Don.');
};
const fdis: Action = async (c) => {
  const fid = await c.famOf(c.uid), f = (await c.fams())[fid];
  if (!f || f.don !== c.uid) return no('Only the Don can close the books.');
  const R = await c.roster();
  if (Object.values(R).filter(r => r.fid === fid && r.st === 'm').length > 1) return no('Remove the other members first.');
  for (const [id, r] of Object.entries(R)) if (r.fid === fid) await c.delRoster(id);
  await c.delFam(fid); await c.tx.del('fnames', slug(f.name));
  return ok('Family disbanded.');
};
const fmotto: Action = async (c, a) => {
  const fid = await c.famOf(c.uid), f = (await c.fams())[fid];
  if (!f || f.don !== c.uid) return no('Only the Don sets the motto.');
  const motto = str(a.text, 80);
  if (blockedName(motto, await filterSettings(c.tx))) return no('Pick different words for the motto.');
  await c.putFam(fid, { ...f, motto });
  return ok('Motto updated.');
};

/* ---------------- art ---------------- */
const artuse: Action = async (c, a) => {
  const inner = cleanArt(a.inner);
  if (!inner) return no('That drawing could not be used.');
  if (a.kind === 'portrait') { c.S.art = inner; return ok('Portrait updated.'); }
  const fid = await c.famOf(c.uid), f = (await c.fams())[fid];
  if (!f || f.don !== c.uid) return no('Only the Don sets the crest.');
  await c.putFam(fid, { ...f, crest: inner });
  return ok('Crest updated.');
};
const artclear: Action = async (c, a) => {
  if (a.kind === 'portrait') { c.S.art = ''; return ok('Portrait removed.'); }
  const fid = await c.famOf(c.uid), f = (await c.fams())[fid];
  if (!f || f.don !== c.uid) return no('Only the Don sets the crest.');
  await c.putFam(fid, { ...f, crest: '' });
  return ok('Crest removed.');
};

/* ---------------- services ---------------- */
const dep: Action = async (c, a) => {
  const S = c.S, x = int(a.a);
  if (!(x > 0) || x > S.cash) return no('Not that much cash on you.');
  const fee = Math.ceil(x * 0.02);
  S.cash -= x; S.bank += x - fee;
  return ok('Deposited ' + money(x - fee) + ' (handling ' + money(fee) + ').');
};
const wd: Action = async (c, a) => {
  const S = c.S, x = int(a.a);
  if (!(x > 0) || x > S.bank) return no('Not that much in the vault.');
  S.bank -= x; S.cash += x;
  return ok('Withdrew ' + money(x) + '. It is exposed to thieves now.');
};
const hospCost = (S: PlayerState, now: number) => Math.ceil((S.hosp - now) / MIN) * (6 + lvl(S) * 2);
const bailCost = (S: PlayerState, now: number) => Math.ceil((S.jail - now) / MIN) * (10 + lvl(S) * 3);
const clinic: Action = async (c) => {
  const S = c.S;
  if (S.hosp <= c.now) return no('You are not in hospital.');
  const cost = hospCost(S, c.now);
  if (S.cash < cost) return no('The clinic wants ' + money(cost) + '.');
  S.cash -= cost; S.hosp = 0; S.hp = Math.max(S.hp, Math.round(maxHp(S) * 0.5));
  return ok('Discharged for ' + money(cost) + '.');
};
const bail: Action = async (c) => {
  const S = c.S;
  if (S.jail <= c.now) return no('You are not in jail.');
  const cost = bailCost(S, c.now);
  if (S.cash < cost) return no('Bail is ' + money(cost) + '.');
  S.cash -= cost; S.jail = 0;
  return ok('Bail paid: ' + money(cost) + '.');
};
const chat: Action = async (c, a) => {
  const raw = str(a.text, 200).trim();
  if (!raw) return no('Say something.');
  if ((c.S.cd.chat || 0) > c.now) return no('Slow down.');
  const mute = (await sanctionsOf(c.tx, c.uid)).mute;
  if (isActive(mute, c.now)) return no('You are muted' + (mute.until ? ' until ' + new Date(mute.until).toUTCString() : '') + '. Reason: ' + mute.reason);
  c.S.cd.chat = c.now + 2000;
  const cleaned = cleanChat(raw, await filterSettings(c.tx));
  if ('error' in cleaned) return no(cleaned.error);
  const fid = await c.famOf(c.uid), f = fid ? (await c.fams())[fid] : undefined;
  await c.tx.put('chat', c.tx.newId(), { u: c.uid, n: c.S.name, t: f ? f.tag : '', x: cleaned.text, ts: c.now }); c.touch('chat');
  return ok('');
};

/* ---------------- reports and ignore ---------------- */
/** Flags a player, or one of their street-talk messages, for the staff. */
const report: Action = async (c, a) => {
  const why = str(a.why, 200).trim(), mid = str(a.mid, 60);
  let tid = str(a.tid, 60), text = '';
  if (mid) {
    const m = await c.tx.get<{ u: string; x: string }>('chat', mid);
    if (!m) return no('That message is already gone.');
    tid = m.u; text = m.x;
  }
  if (!tid || tid === c.uid) return no('Pick someone else to report.');
  const T = await c.tx.get<{ name: string }>('pub', tid);
  if (!T) return no('No such player.');
  if (why.length < 3) return no('Say briefly what happened.');
  if ((c.S.cd.report || 0) > c.now) return no('You just sent a report. Give the staff a moment.');
  const mine = await c.tx.list<{ tid: string; mid: string }>('reports', { where: { by: c.uid, st: 'open' } });
  if (mine.some(r => r.doc.tid === tid && r.doc.mid === mid)) return no('You already reported that. The staff will look at it.');
  if (mine.length >= 10) return no('You have 10 open reports. Wait for the staff to work through them.');
  c.S.cd.report = c.now + 20_000;
  await c.tx.put('reports', c.tx.newId(), { by: c.uid, byn: c.S.name, tid, tn: T.name, mid, text, why, st: 'open', ts: c.now });
  return ok('Report sent to the staff. Thanks.');
};
/** Hides (or shows again) a player's street talk for this player only. */
const ignore: Action = async (c, a) => {
  const tid = str(a.tid, 60), on = !!a.on, S = c.S, list = S.ign || [];
  if (!tid || tid === c.uid) return no('Pick someone else.');
  const T = await c.tx.get<{ name: string }>('pub', tid);
  if (!T) return no('No such player.');
  if (on && !list.includes(tid)) {
    if (list.length >= 200) return no('Your ignore list is full.');
    S.ign = [...list, tid];
  }
  if (!on) S.ign = list.filter(id => id !== tid);
  return ok(on ? 'You will no longer see street talk from ' + T.name + '.' : 'You can see ' + T.name + "'s street talk again.");
};

/* ---------------- store (gold) ---------------- */
const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;
/** Spends gold on one store item. Gold only buys looks and conveniences (see STORE_ITEMS). */
const shop: Action = async (c, a) => {
  const S = c.S, id = str(a.id, 40), item = Object.hasOwn(STORE_ITEMS, id) ? STORE_ITEMS[id] : undefined;
  if (!item) return no('The store does not sell that.');
  if ((S.gold || 0) < item.gold) return no('That costs ' + item.gold + ' gold. You have ' + (S.gold || 0) + '.');
  if (item.kind === 'cosmetic' && (S.perks || []).includes(id)) return no('You already own ' + item.n + '.');
  let msg = '';
  if (id === 'lawyer') {
    if (S.jail <= c.now) return no('You are not in jail.');
    S.jail = 0; msg = 'Your mouthpiece talks you out of the cells.';
  } else if (id === 'doctor') {
    if (S.hosp <= c.now) return no('You are not in hospital.');
    S.hosp = 0; S.hp = Math.max(S.hp, Math.round(maxHp(S) * 0.5)); msg = 'The doctor signs you out.';
  } else if (id === 'papers') {
    const n = str(a.name, 16).trim(), oldKey = slug(S.name), newKey = slug(n);
    if (!NAME_RE.test(n)) return no('New alias: 3 to 16 letters, numbers or spaces.');
    if (n === S.name) return no('That is already your name.');
    if (blockedName(n, await filterSettings(c.tx))) return no('Pick a different alias.');
    const held = await c.tx.get<{ o: string }>('names', newKey, { lock: true });
    if (held && held.o !== c.uid) return no('Somebody already uses that alias.');
    if (oldKey !== newKey) await c.tx.del('names', oldKey);
    await c.tx.put('names', newKey, { o: c.uid, n, ts: c.now });
    for (const [rid, r] of Object.entries(await c.roster())) if (r.uid === c.uid) await c.putRoster(rid, { ...r, n });
    msg = 'New papers: you are ' + n + ' now (was ' + S.name + ').';
    S.name = n;
  } else {
    S.perks = [...(S.perks || []), id];
    if (id.startsWith('t_')) S.title = id.slice(2);
    msg = id === 'gild' ? 'Your name is gilded.' : 'You are known as ' + TITLES[id.slice(2)] + ' now.';
  }
  await spendGold(c.tx, c.uid, S, item.gold, item.n + (id === 'papers' ? ' (' + S.name + ')' : ''), c.now);
  return ok(msg + ' (' + item.gold + ' gold spent.)');
};
/** Shows one of the player's owned titles under their name, or none. */
const title: Action = async (c, a) => {
  const S = c.S, k = str(a.id, 40);
  if (!k) { S.title = ''; return ok('Title hidden.'); }
  if (!Object.hasOwn(TITLES, k) || !(S.perks || []).includes('t_' + k)) return no('You do not own that title.');
  S.title = k;
  return ok('You are known as ' + TITLES[k] + '.');
};

/* ---------------- gold market ---------------- */
// Players sell gold to each other for cash. Gold bought with money is held for GOLD_HOLD first, so a stolen card
// cannot be turned into cash before the dispute arrives. Every sale goes into the trade history (staff can reverse it).
const MAX_GOLD_LISTINGS = 10;
const gold = (n: number) => n.toLocaleString('en-US') + ' gold';

const glist: Action = async (c, a) => {
  const S = c.S, n = int(a.n), price = int(a.price);
  if (!(n > 0) || !(price > 0)) return no('Enter how much gold and a price per gold.');
  if (S.gfz) return no('Gold selling is paused on your account while staff review a payment.');
  if (price > 10000000) return no('That price is not serious.');
  const free = sellableGold(S, c.now);
  if (n > free) {
    const held = Math.min(S.gold || 0, heldGold(S, c.now));
    return no((free ? 'You can sell up to ' + gold(free) + ' right now.' : 'You have no gold you can sell yet.') +
      (held > 0 ? ' Bought gold can be sold ' + Math.round(GOLD_HOLD / DAY) + ' days after the purchase.' : ''));
  }
  if ((await c.tx.list('goldmkt', { where: { sid: c.uid } })).length >= MAX_GOLD_LISTINGS) return no('You can keep ' + MAX_GOLD_LISTINGS + ' gold listings open.');
  S.gold = (S.gold || 0) - n;
  const id = c.tx.newId();
  await c.tx.put('goldmkt', id, { sid: c.uid, sn: S.name, n, p: price, ts: c.now } satisfies GoldListing); c.touch('goldmkt');
  await logGold(c.tx, c.uid, -n, S.gold, 'Listed on the gold market at ' + money(price) + ' each', c.now, id);
  return ok('Listed ' + gold(n) + ' at ' + money(price) + ' each.');
};
const gbuy: Action = async (c, a) => {
  const S = c.S, n = int(a.n), id = str(a.id, 40);
  if (!(n > 0)) return no('Enter how much gold.');
  const L = await c.tx.get<GoldListing>('goldmkt', id, { lock: true });
  if (!L || !(L.n > 0)) return no('That gold is gone.');
  if (L.sid === c.uid) return no('That is your own listing.');
  if (L.n < n) return no('Only ' + gold(L.n) + ' left.');
  const total = L.p * n;
  if (S.cash < total) return no('You cannot afford that.');
  const seller = await c.player(L.sid), fee = Math.floor(total * GOLD_FEE), net = total - fee;
  if (seller) {
    seller.cash += net; seller.st.earned += net;
    c.note(seller, 'Sold ' + gold(n) + ' to ' + S.name + ': +' + money(net) + ' (house cut ' + money(fee) + ').'); c.save(seller);
  }
  if (L.n - n > 0) await c.tx.put('goldmkt', id, { ...L, n: L.n - n }); else await c.tx.del('goldmkt', id);
  c.touch('goldmkt');
  S.cash -= total; S.gold = (S.gold || 0) + n;
  const x = S.name + ' bought ' + gold(n) + ' from ' + L.sn + ' for ' + money(total);
  const tid = await recordTrade(c, 'gold', x, [
    { from: c.uid, fn: S.name, to: L.sid, tn: L.sn, paid: total, got: seller ? net : 0 },
    { from: L.sid, fn: L.sn, to: c.uid, tn: S.name, gold: n },
  ]);
  await logGold(c.tx, c.uid, n, S.gold, 'Bought from ' + L.sn + ' for ' + money(total), c.now, tid);
  return ok('Bought ' + gold(n) + ' for ' + money(total) + '.');
};
const gunlist: Action = async (c, a) => {
  const id = str(a.id, 40), L = await c.tx.get<GoldListing>('goldmkt', id, { lock: true });
  if (!L) return no('Already sold.');
  if (L.sid !== c.uid) return no('Not your listing.');
  await c.tx.del('goldmkt', id); c.touch('goldmkt');
  c.S.gold = (c.S.gold || 0) + L.n;
  await logGold(c.tx, c.uid, L.n, c.S.gold, 'Pulled a gold market listing', c.now, id);
  return ok('Pulled the listing. ' + gold(L.n) + ' is back with you.');
};

export const ACTIONS: Record<string, Action> = {
  hustle, crime, craft, equip, unequip, use, pawn, list, buy, unlist, order, fill, uncancel, send, mug, bounty, uncbounty,
  fnew, fapply, fok, fkick, fhand, fdis, fmotto, artuse, artclear, dep, wd, clinic, bail, chat, report, ignore, shop, title, glist, gbuy, gunlist,
};
export const COSTS = { hospCost, bailCost };
export { DAY, TR };
