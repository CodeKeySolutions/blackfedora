import type { Store, Tx } from './store/types.ts';
import { slug } from '../../shared/src/index.ts';
import type { Topic } from '../../shared/src/index.ts';
import { Ctx } from './game/ctx.ts';
import { filterSettings, parseWords } from './filter.ts';
import { addItem, takeKey } from './game/ctx.ts';
import { publicState } from './game/index.ts';
import type { LedgerEntry } from './game/ledger.ts';
import { ipsOf, playersOn } from './ips.ts';
import type { IpBan, IpSeen } from './ips.ts';
import { lvl, money, skey } from '../../shared/src/index.ts';
import type { PlayerState } from '../../shared/src/index.ts';
import { logGold } from './payments.ts';
import type { GoldEntry, Purchase } from './payments.ts';

/** A ban or mute. until = 0 means it never ends. */
export interface Sanction { until: number; reason: string; by: string; byn: string; ts: number }
export interface Sanctions { ban?: Sanction; mute?: Sanction }
export interface ModLogEntry { a: string; by: string; byn: string; tid: string; tn: string; reason: string; detail: string; ts: number }
export interface Report { by: string; byn: string; tid: string; tn: string; mid: string; text: string; why: string; st: 'open' | 'closed'; ts: number; cb?: string; cbn?: string; note?: string; cts?: number }
export type Role = 'superadmin' | 'admin' | 'moderator';
const RANK: Record<Role, number> = { moderator: 1, admin: 2, superadmin: 3 };

const MAX_HOURS = 24 * 365;
const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;
const FAM_RE = /^[A-Za-z0-9 '\-]{3,22}$/;
const str = (v: unknown, max: number) => (typeof v === 'string' ? v : '').trim().slice(0, max);

export const isActive = (s: Sanction | undefined, now = Date.now()): s is Sanction => !!s && (s.until === 0 || s.until > now);

export async function sanctionsOf(tx: Tx, uid: string): Promise<Sanctions> {
  return (await tx.get<Sanctions>('sanctions', uid)) || {};
}

interface AccountDoc { uid: string; username: string; roles?: string[] }

/** The player's account row, found through accountOwners. Legacy players have none. */
export async function accountOf(tx: Tx, uid: string, lock = false): Promise<{ key: string; account: AccountDoc } | null> {
  const owner = await tx.get<{ username: string }>('accountOwners', uid);
  const account = owner && await tx.get<AccountDoc>('accounts', owner.username, { lock });
  return account ? { key: owner.username, account } : null;
}

/** The ban stopping this player from playing, if there is one. A "banned" entry in accounts.roles is a permanent ban. */
export async function activeBan(store: Store, uid: string, now = Date.now()): Promise<Sanction | null> {
  return store.tx(async tx => {
    const s = await sanctionsOf(tx, uid);
    if (isActive(s.ban, now)) return s.ban;
    const found = await accountOf(tx, uid);
    if (found?.account.roles?.includes('banned')) return { until: 0, reason: 'Banned by an administrator.', by: '', byn: '', ts: 0 };
    return null;
  });
}

/** Staff roles come from the roles list on the player's account (superadmin, admin, moderator). */
export async function rolesOf(tx: Tx, uid: string): Promise<Role[]> {
  const found = await accountOf(tx, uid);
  return staffRoles(found?.account.roles);
}
const staffRoles = (roles: string[] = []) => roles.filter((r): r is Role => Object.hasOwn(RANK, r));
const rank = (roles: Role[]) => Math.max(0, ...roles.map(r => RANK[r]));
const topRole = (roles: Role[]) => roles.sort((x, y) => RANK[y] - RANK[x])[0];

export function banMessage(ban: Sanction): string {
  return 'This account has been banned' + (ban.until ? ' until ' + new Date(ban.until).toUTCString() : '') + '. Reason: ' + ban.reason;
}

export interface ModOutcome { ok: boolean; msg: string; topics: Topic[]; users: string[]; kick?: string; denied?: boolean }
const fail = (msg: string): ModOutcome => ({ ok: false, msg, topics: [], users: [] });

/** Runs one staff action atomically and writes it to the audit log. */
export async function runModAction(store: Store, uid: string, name: string, args: Record<string, any>, now = Date.now()): Promise<ModOutcome> {
  return store.tx(async tx => {
    const myRoles = await rolesOf(tx, uid), myRank = rank(myRoles);
    if (!myRank) return { ...fail('Staff only.'), denied: true };
    const me = await tx.get<{ name: string }>('pub', uid);
    const reason = str(args.reason, 200);
    if (reason.length < 3) return fail('Give a reason (at least 3 characters).');
    const log = async (a: string, tid: string, tn: string, detail = '') =>
      tx.put('modlog', tx.newId(), { a, by: uid, byn: me?.name || uid, tid, tn, reason, detail, ts: now } satisfies ModLogEntry);

    // Actions that target a player
    const target = async () => {
      const tid = str(args.uid, 60);
      if (!tid) return 'Pick a player.';
      if (tid === uid) return 'You cannot do that to yourself.';
      const T = await tx.get<{ name: string }>('players', tid, { lock: true });
      if (!T) return 'No such player.';
      if (rank(await rolesOf(tx, tid)) >= myRank) return 'You cannot act on staff at or above your level.';
      return { tid, tn: T.name };
    };
    const hours = (min: number) => {
      const h = Number(args.hours);
      return Number.isFinite(h) && h >= min && h <= MAX_HOURS ? h : null;
    };

    switch (name) {
      case 'ban': case 'mute': {
        const t = await target(); if (typeof t === 'string') return fail(t);
        const h = hours(name === 'ban' ? 0 : 0.01);
        if (h === null) return fail(name === 'ban' ? 'Hours must be 0 (permanent) to ' + MAX_HOURS + '.' : 'Mute for 0.01 to ' + MAX_HOURS + ' hours.');
        const s = await sanctionsOf(tx, t.tid);
        s[name] = { until: h === 0 ? 0 : now + Math.round(h * 3600_000), reason, by: uid, byn: me?.name || uid, ts: now };
        await tx.put('sanctions', t.tid, s);
        let ipNote = '';
        if (name === 'ban') {
          for (const r of await tx.list('auth', { where: { uid: t.tid } })) await tx.del('auth', r.id);
          if (args.ips) {
            if (myRank < 2) return fail('Only admins can ban addresses.');
            const ips = await ipsOf(tx, t.tid);
            for (const seen of ips) await tx.put('ipbans', seen.ip, { reason: reason + ' (with ' + t.tn + ')', by: uid, byn: me?.name || uid, ts: now } satisfies IpBan);
            ipNote = ', ' + ips.length + (ips.length === 1 ? ' address' : ' addresses') + ' banned';
          }
        }
        await log(name, t.tid, t.tn, (h === 0 ? 'permanent' : h + 'h') + ipNote);
        return { ok: true, msg: (name === 'ban' ? 'Banned ' : 'Muted ') + t.tn + (h === 0 ? ' permanently.' : ' for ' + h + 'h.'), topics: [], users: [], kick: name === 'ban' ? t.tid : undefined };
      }
      case 'unban': case 'unmute': {
        const t = await target(); if (typeof t === 'string') return fail(t);
        const s = await sanctionsOf(tx, t.tid), key = name === 'unban' ? 'ban' : 'mute';
        if (!isActive(s[key], now)) return fail(t.tn + (key === 'ban' ? ' is not banned.' : ' is not muted.'));
        delete s[key];
        await tx.put('sanctions', t.tid, s);
        await log(name, t.tid, t.tn);
        return { ok: true, msg: (key === 'ban' ? 'Unbanned ' : 'Unmuted ') + t.tn + '.', topics: [], users: [] };
      }
      case 'delchat': {
        const id = str(args.id, 60), m = id ? await tx.get<{ u: string; n: string; x: string }>('chat', id) : undefined;
        if (!m) return fail('That message is already gone.');
        await tx.del('chat', id);
        await log('delchat', m.u, m.n, m.x);
        return { ok: true, msg: 'Message removed.', topics: ['chat'], users: [] };
      }
      case 'rename': {
        const t = await target(); if (typeof t === 'string') return fail(t);
        const n = str(args.name, 16);
        if (!NAME_RE.test(n)) return fail('New alias: 3 to 16 letters, numbers or spaces.');
        const oldKey = slug(t.tn), newKey = slug(n), held = await tx.get<{ o: string }>('names', newKey, { lock: true });
        if (held && held.o !== t.tid) return fail('Somebody already uses that alias.');
        if (oldKey !== newKey) await tx.del('names', oldKey);
        await tx.put('names', newKey, { o: t.tid, n, ts: now });
        const c = new Ctx(tx, t.tid, now), S = (await c.player(t.tid))!;
        S.name = n; c.mark(t.tid);
        for (const [id, r] of Object.entries(await c.roster())) if (r.uid === t.tid) await c.putRoster(id, { ...r, n });
        await c.flush();
        await log('rename', t.tid, n, 'was ' + t.tn);
        return { ok: true, msg: 'Renamed ' + t.tn + ' to ' + n + '.', topics: [...c.topics], users: [t.tid] };
      }
      case 'famrename': {
        const fid = str(args.fid, 60), n = str(args.name, 22);
        const c = new Ctx(tx, uid, now), F = await c.fams(), f = F[fid];
        if (!f) return fail('No such family.');
        if (!FAM_RE.test(n)) return fail('Family name: 3 to 22 letters, numbers or spaces.');
        const oldKey = slug(f.name), newKey = slug(n), held = await tx.get<{ o: string }>('fnames', newKey, { lock: true });
        if (held && held.o !== fid) return fail('That family name is taken.');
        if (oldKey !== newKey) await tx.del('fnames', oldKey);
        await tx.put('fnames', newKey, { o: fid, n, ts: now });
        await c.putFam(fid, { ...f, name: n, motto: args.clearMotto ? '' : f.motto });
        await log('famrename', fid, n, 'was ' + f.name + (args.clearMotto ? ', motto cleared' : ''));
        return { ok: true, msg: 'Renamed ' + f.name + ' to ' + n + '.', topics: [...c.topics], users: [] };
      }
      case 'role': {
        const role = args.role === 'admin' ? 'admin' : args.role === 'newsagent' ? 'newsagent' : 'moderator', on = !!args.on;
        if (myRank <= RANK[role === 'admin' ? 'admin' : 'moderator']) return fail(role === 'admin' ? 'Only a superadmin can change admins.' : 'Only admins can change ' + (role === 'newsagent' ? 'reporters.' : 'moderators.'));
        const tid = str(args.uid, 60);
        if (!tid || tid === uid) return fail('Pick another player.');
        const found = await accountOf(tx, tid, true);
        if (!found) return fail('That player has no account yet.');
        const current = staffRoles(found.account.roles);
        if (rank(current) >= myRank) return fail('You cannot change staff at or above your level.');
        const roles = new Set(found.account.roles || []);
        if (on) roles.add(role); else roles.delete(role);
        await tx.put('accounts', found.key, { ...found.account, roles: [...roles] });
        const T = await tx.get<{ name: string }>('players', tid), tn = T?.name || tid;
        await log((on ? 'add' : 'del') + role, tid, tn);
        return { ok: true, msg: tn + (on ? ' is now ' : ' is no longer ') + (role === 'admin' ? 'an admin.' : role === 'newsagent' ? 'a reporter (newsagent).' : 'a moderator.'), topics: [], users: [tid] };
      }
    }
    if (name === 'resolve') {
      const id = str(args.id, 60), r = id ? await tx.get<Report>('reports', id, { lock: true }) : undefined;
      if (!r || r.st !== 'open') return fail('That report is already closed.');
      await tx.put('reports', id, { ...r, st: 'closed', cb: uid, cbn: me?.name || uid, note: reason, cts: now } satisfies Report);
      await log('resolve', r.tid, r.tn, 'report by ' + r.byn + ': ' + r.why);
      return { ok: true, msg: 'Report closed.', topics: [], users: [] };
    }
    if (name === 'filter') {
      if (myRank < 2) return fail('Only admins can change the word filter.');
      const before = await filterSettings(tx), words = parseWords(args.words), links = args.links !== false;
      await tx.put('settings', 'filter', { words, links });
      const added = words.filter(w => !before.words.includes(w)), removed = before.words.filter(w => !words.includes(w));
      const detail = [added.length ? 'added ' + added.join(' ') : '', removed.length ? 'removed ' + removed.join(' ') : '',
        links !== before.links ? (links ? 'links blocked' : 'links allowed') : ''].filter(Boolean).join('; ') || 'no change';
      await log('filter', '', 'word filter', detail);
      return { ok: true, msg: 'Word filter saved (' + words.length + ' words).', topics: [], users: [] };
    }
    const extra = await toolAction(tx, { uid, myRank, myName: me?.name || uid, reason, log, now }, name, args);
    return extra || fail('Unknown staff action.');
  });
}

interface StaffCtx { uid: string; myRank: number; myName: string; reason: string; now: number; log: (a: string, tid: string, tn: string, detail?: string) => Promise<void> }

/** Takes up to `amount` from a player's cash, then their vault. Returns what was taken. */
function takeCash(S: PlayerState, amount: number): number {
  const fromCash = Math.min(Math.max(0, S.cash), amount), fromBank = Math.min(Math.max(0, S.bank), amount - fromCash);
  S.cash -= fromCash; S.bank -= fromBank;
  return fromCash + fromBank;
}
/** Takes up to n of one exact stack (same item, quality, maker and wear). Returns how many were taken. */
function takeStack(S: PlayerState, key: string, n: number): number {
  const have = S.inv.find(i => skey(i) === key)?.n || 0, take = Math.min(have, n);
  if (take > 0) takeKey(S, key, take);
  return take;
}

/** Art clearing, address bans, cash and item corrections, and undoing trades. */
async function toolAction(tx: Tx, st: StaffCtx, name: string, args: Record<string, any>): Promise<ModOutcome | null> {
  const { uid, myRank, now, log } = st;
  const c = new Ctx(tx, uid, now);
  const target = async () => {
    const tid = str(args.uid, 60);
    if (!tid) return 'Pick a player.';
    if (tid === uid) return 'You cannot do that to yourself.';
    if (rank(await rolesOf(tx, tid)) >= myRank) return 'You cannot act on staff at or above your level.';
    const S = await c.player(tid);
    return S ? { tid, S } : 'No such player.';
  };
  const done = (msg: string, users: string[] = []): ModOutcome => {
    for (const id of users) c.mark(id);
    return { ok: true, msg, topics: [...c.topics], users };
  };
  switch (name) {
    case 'clearart': {
      const t = await target(); if (typeof t === 'string') return fail(t);
      if (!t.S.art) return fail(t.S.name + ' has no portrait.');
      t.S.art = ''; c.note(t.S, 'Staff removed your portrait.'); c.mark(t.tid); await c.flush();
      await log('clearart', t.tid, t.S.name);
      return { ok: true, msg: 'Removed ' + t.S.name + "'s portrait.", topics: [...c.topics], users: [t.tid] };
    }
    case 'clearcrest': {
      const fid = str(args.fid, 60), f = (await c.fams())[fid];
      if (!f) return fail('No such family.');
      if (!f.crest) return fail(f.name + ' has no crest.');
      await c.putFam(fid, { ...f, crest: '' });
      await log('clearcrest', fid, f.name);
      return done('Removed the ' + f.name + ' crest.');
    }
    case 'ipban': case 'ipunban': {
      if (myRank < 2) return fail('Only admins can ban addresses.');
      const ip = str(args.ip, 64);
      if (!ip) return fail('Enter an address.');
      if (name === 'ipunban') {
        if (!(await tx.get('ipbans', ip))) return fail(ip + ' is not banned.');
        await tx.del('ipbans', ip); await log('ipunban', '', ip);
        return done('Lifted the ban on ' + ip + '.');
      }
      const staffThere = [];
      for (const seen of await playersOn(tx, ip)) if (seen.uid !== uid && rank(await rolesOf(tx, seen.uid)) >= myRank) staffThere.push(seen.uid);
      if (staffThere.length) return fail('Staff at or above your level use that address.');
      if ((await playersOn(tx, ip)).some(seen => seen.uid === uid)) return fail('You use that address yourself.');
      await tx.put('ipbans', ip, { reason: st.reason, by: uid, byn: st.myName, ts: now } satisfies IpBan);
      await log('ipban', '', ip);
      return done('Banned ' + ip + '. New sign-ups, logins and play from it are blocked.');
    }
    case 'adjust': {
      const t = await target(); if (typeof t === 'string') return fail(t);
      const delta = Math.trunc(Number(args.cash));
      if (!delta || Math.abs(delta) > 1_000_000_000) return fail('Enter an amount, positive to give or negative to take.');
      if (delta > 0 && myRank < 2) return fail('Only admins can give cash.');
      const moved = delta > 0 ? delta : takeCash(t.S, -delta);
      if (delta > 0) t.S.cash += delta;
      c.note(t.S, 'Staff ' + (delta > 0 ? 'gave you ' : 'took ') + money(moved) + '. Reason: ' + st.reason);
      c.mark(t.tid); await c.flush();
      await log('adjust', t.tid, t.S.name, (delta > 0 ? '+' : '-') + money(moved) + (delta < 0 && moved < -delta ? ' (wanted ' + money(-delta) + ')' : ''));
      return { ok: true, msg: (delta > 0 ? 'Gave ' : 'Took ') + money(moved) + (delta > 0 ? ' to ' : ' from ') + t.S.name + '.', topics: [...c.topics], users: [t.tid] };
    }
    case 'gold': {
      if (myRank < 2) return fail('Only admins can change gold.');
      const t = await target(); if (typeof t === 'string') return fail(t);
      const delta = Math.trunc(Number(args.gold));
      if (!delta || Math.abs(delta) > 1_000_000) return fail('Enter an amount of gold, positive to give or negative to take.');
      t.S.gold = (t.S.gold || 0) + delta;
      c.note(t.S, 'Staff ' + (delta > 0 ? 'gave you ' : 'took ') + Math.abs(delta) + ' gold. Reason: ' + st.reason);
      c.mark(t.tid); await c.flush();
      await logGold(tx, t.tid, delta, t.S.gold, 'Staff (' + st.myName + '): ' + st.reason, now);
      await log('gold', t.tid, t.S.name, (delta > 0 ? '+' : '') + delta + ' gold, balance ' + t.S.gold);
      return { ok: true, msg: (delta > 0 ? 'Gave ' : 'Took ') + Math.abs(delta) + ' gold' + (delta > 0 ? ' to ' : ' from ') + t.S.name + '.', topics: [...c.topics], users: [t.tid] };
    }
    case 'goldfreeze': {
      const t = await target(); if (typeof t === 'string') return fail(t);
      const on = !!args.on;
      if (on === !!t.S.gfz) return fail(t.S.name + (on ? "'s gold is already frozen." : "'s gold is not frozen."));
      if (on) t.S.gfz = { why: st.reason, ts: now, by: st.myName };
      else delete t.S.gfz;
      c.note(t.S, on ? 'Staff paused gold selling and buying on your account. Reason: ' + st.reason : 'Staff lifted the pause on your gold.');
      c.mark(t.tid); await c.flush();
      await log(on ? 'goldfreeze' : 'goldthaw', t.tid, t.S.name);
      return { ok: true, msg: (on ? 'Froze ' : 'Unfroze ') + t.S.name + "'s gold.", topics: [...c.topics], users: [t.tid] };
    }
    case 'takeitem': {
      const t = await target(); if (typeof t === 'string') return fail(t);
      const key = str(args.key, 200), n = Math.trunc(Number(args.n)) || 0, stack = t.S.inv.find(i => skey(i) === key);
      if (!stack) return fail('They no longer hold that item.');
      if (n < 1) return fail('Enter how many to take.');
      const label = stack.k + (stack.q ? ' Q' + stack.q : ''), took = takeStack(t.S, key, n);
      c.note(t.S, 'Staff removed ' + took + '× ' + label + '. Reason: ' + st.reason);
      c.mark(t.tid); await c.flush();
      await log('takeitem', t.tid, t.S.name, took + '× ' + label);
      return { ok: true, msg: 'Took ' + took + '× ' + label + ' from ' + t.S.name + '.', topics: [...c.topics], users: [t.tid] };
    }
    case 'undo': {
      const id = str(args.id, 60), E = id ? await tx.get<LedgerEntry>('ledger', id, { lock: true }) : undefined;
      if (!E) return fail('That trade is no longer in the history.');
      if (E.undone) return fail('That trade was already reversed.');
      const parties = [...new Set(E.moves.flatMap(m => [m.from, m.to]))];
      if (parties.includes(uid)) return fail('You cannot reverse your own trades.');
      for (const p of parties) if (rank(await rolesOf(tx, p)) >= myRank) return fail('That trade involves staff at or above your level.');
      const short: string[] = [];
      for (const m of [...E.moves].reverse()) {
        const giver = await c.player(m.to), back = await c.player(m.from);
        if (m.got || m.paid) {
          const want = m.got || 0, got = giver ? takeCash(giver, want) : 0;
          if (got < want) short.push(m.tn + ' was short ' + money(want - got));
          // The house refunds any fee it kept; the rest is whatever came back.
          const refund = got + Math.max(0, (m.paid || 0) - want);
          if (back) { back.cash += refund; c.note(back, 'Staff reversed a trade: ' + E.x + '. ' + money(refund) + ' returned.'); }
          if (giver) c.note(giver, 'Staff reversed a trade: ' + E.x + '. ' + money(got) + ' taken back.');
        }
        if (m.item) {
          const took = giver ? takeStack(giver, skey(m.item), m.item.n) : 0;
          if (took < m.item.n) short.push(m.tn + ' was missing ' + (m.item.n - took) + '× ' + m.item.k);
          if (back && took) addItem(back, m.item.k, m.item.q, m.item.m, m.item.mn, took, m.item.u);
          if (giver) c.note(giver, 'Staff reversed a trade: ' + E.x + '. ' + took + '× ' + m.item.k + ' taken back.');
          if (back && took) c.note(back, 'Staff reversed a trade: ' + E.x + '. ' + took + '× ' + m.item.k + ' returned.');
        }
        if (m.gold) {
          const took = giver ? Math.min(Math.max(0, giver.gold || 0), m.gold) : 0;
          if (took < m.gold) short.push(m.tn + ' was missing ' + (m.gold - took) + ' gold');
          if (giver && took) {
            giver.gold = (giver.gold || 0) - took;
            c.note(giver, 'Staff reversed a trade: ' + E.x + '. ' + took + ' gold taken back.');
            await logGold(tx, m.to, -took, giver.gold, 'Trade reversed by staff: ' + E.x, now, id);
          }
          if (back && took) {
            back.gold = (back.gold || 0) + took;
            c.note(back, 'Staff reversed a trade: ' + E.x + '. ' + took + ' gold returned.');
            await logGold(tx, m.from, took, back.gold, 'Trade reversed by staff: ' + E.x, now, id);
          }
        }
        if (giver) c.mark(m.to);
        if (back) c.mark(m.from);
      }
      const note = short.length ? 'partly: ' + short.join('; ') : 'fully';
      await tx.put('ledger', id, { ...E, undone: { by: uid, byn: st.myName, ts: now, note } });
      await c.flush();
      await log('undo', parties[0] || '', E.x, note);
      return { ok: true, msg: 'Trade reversed ' + note + '.', topics: [...c.topics], users: parties };
    }
  }
  return null;
}

const DAY_MS = 86_400_000;
/**
 * Warning signs on store purchases, worked out when staff look. One card used by several accounts, Stripe's risk
 * rating, a brand-new account, an address shared with other players, and chargebacks or refunds on the card or account.
 */
async function purchaseFlags(tx: Tx, rows: { id: string; doc: Purchase }[]) {
  const all = (await tx.list<Purchase>('purchases')).filter(r => r.doc.st !== 'pending' && r.doc.st !== 'expired');
  const byCard = new Map<string, Purchase[]>();
  for (const r of all) if (r.doc.card?.fp) byCard.set(r.doc.card.fp, [...(byCard.get(r.doc.card.fp) || []), r.doc]);
  const created = new Map<string, number>(), shared = new Map<string, number>();
  const out = [];
  for (const { id, doc: p } of rows) {
    const flags: string[] = [];
    const sameCard = p.card?.fp ? byCard.get(p.card.fp) || [] : [];
    const others = [...new Set(sameCard.map(x => x.uid).filter(u => u !== p.uid))];
    if (others.length) flags.push('card used by ' + others.length + ' other ' + (others.length === 1 ? 'account' : 'accounts') + ': ' + [...new Set(sameCard.filter(x => x.uid !== p.uid).map(x => x.un))].join(', '));
    if (sameCard.some(x => x.st === 'disputed' || x.st === 'lost')) flags.push('card has a chargeback');
    if (p.risk && p.risk.level !== 'normal' && p.risk.level !== 'not_assessed') flags.push('Stripe risk ' + p.risk.level + (p.risk.score !== undefined ? ' (' + p.risk.score + ')' : ''));
    if (!created.has(p.uid)) created.set(p.uid, (await tx.get<PlayerState>('players', p.uid))?.created || 0);
    const age = (p.paid || p.ts) - (created.get(p.uid) || 0);
    if (created.get(p.uid) && age < DAY_MS) flags.push('account under a day old');
    if (!shared.has(p.uid)) {
      const others = new Set<string>();
      for (const seen of await ipsOf(tx, p.uid)) for (const o of await playersOn(tx, seen.ip)) if (o.uid !== p.uid) others.add(o.uid);
      shared.set(p.uid, others.size);
    }
    if (shared.get(p.uid)) flags.push('shares an address with ' + shared.get(p.uid) + ' other ' + (shared.get(p.uid) === 1 ? 'player' : 'players'));
    const mine = all.filter(r => r.doc.uid === p.uid && r.id !== id);
    if (mine.some(r => r.doc.st === 'disputed' || r.doc.st === 'lost')) flags.push('account has another chargeback');
    else if (mine.some(r => (r.doc.rcents || 0) > 0)) flags.push('account had a refund');
    out.push({ id, ...p, flags });
  }
  return out;
}

/** The staff Payments panel: every purchase with its warning signs, and totals. Emails and addresses are for admins only. */
async function paymentsReport(tx: Tx, admin: boolean) {
  const rows = (await tx.list<Purchase>('purchases', { orderBy: 'ts', desc: true, limit: 1000 }))
    .filter(r => r.doc.st !== 'pending' && r.doc.st !== 'expired');
  const list = (await purchaseFlags(tx, rows.slice(0, 200))).map(p => admin ? p : { ...p, email: undefined, ip: undefined });
  const totals: Record<string, { count: number; cents: number; refunded: number; disputes: number; lost: number; gold: number }> = {};
  for (const { doc: p } of rows) {
    const key = p.mode + ' ' + p.cur, t = totals[key] ||= { count: 0, cents: 0, refunded: 0, disputes: 0, lost: 0, gold: 0 };
    t.count++; t.cents += p.cents; t.refunded += p.rcents || 0; t.gold += p.gold - (p.rgold || 0);
    if (p.disp) t.disputes++;
    if (p.st === 'lost') t.lost++;
  }
  return { purchases: list, totals };
}

/** Everything staff need to judge one player: their state, trade history, addresses and record. */
export async function inspectPlayer(store: Store, staffUid: string, tid: string) {
  return store.tx(async tx => {
    const myRank = rank(await rolesOf(tx, staffUid));
    if (!myRank) return null;
    const raw = await tx.get<PlayerState>('players', tid);
    if (!raw) return { error: 'No such player.' };
    const S = publicState(raw), pub = await tx.get<{ name: string; fam: string; ft: string; nw: number }>('pub', tid);
    const found = await accountOf(tx, tid);
    const acc = found?.account as (AccountDoc & { createdDate?: string; lastLogin?: string; email?: string }) | undefined;
    const names = Object.fromEntries((await tx.list<{ name: string }>('pub')).map(r => [r.id, r.doc.name]));
    const ledgerRows = [...await tx.list<LedgerEntry>('ledger', { where: { a: tid } }), ...await tx.list<LedgerEntry>('ledger', { where: { b: tid } })];
    const ledger = [...new Map(ledgerRows.map(r => [r.id, { id: r.id, ...r.doc }])).values()].sort((a, b) => b.ts - a.ts).slice(0, 150);
    // Other players seen on the same addresses. Moderators see who; only admins see the addresses.
    const ips = await ipsOf(tx, tid), shared = new Map<string, { uid: string; name: string; ips: number }>();
    const addresses = [];
    for (const seen of ips) {
      const others = (await playersOn(tx, seen.ip)).filter(o => o.uid !== tid);
      for (const o of others) {
        const cur = shared.get(o.uid) || { uid: o.uid, name: names[o.uid] || o.uid, ips: 0 };
        cur.ips++; shared.set(o.uid, cur);
      }
      addresses.push({ ip: myRank >= 2 ? seen.ip : '', first: seen.first, last: seen.last, others: others.length, banned: !!(await tx.get('ipbans', seen.ip)) });
    }
    return {
      uid: tid, name: S.name, level: lvl(raw), family: pub?.ft || '', netWorth: pub?.nw || 0,
      cash: S.cash, bank: S.bank, gold: S.gold || 0, perks: S.perks || [], xp: S.xp, created: S.created, seen: S.seen, jail: S.jail, hosp: S.hosp, hasPortrait: !!S.art,
      inv: S.inv.map(i => ({ ...i, key: skey(i) })), eq: S.eq, log: S.log.slice(0, 15),
      account: acc ? { username: acc.username, roles: acc.roles || [], created: acc.createdDate, lastLogin: acc.lastLogin } : null,
      sanctions: await sanctionsOf(tx, tid),
      ledger,
      shared: [...shared.values()].sort((a, b) => b.ips - a.ips),
      addresses: myRank >= 2 ? addresses : addresses.map(({ ip: _ip, ...rest }) => rest),
      goldFrozen: raw.gfz || null,
      purchases: (await purchaseFlags(tx, (await tx.list<Purchase>('purchases', { where: { uid: tid } })).sort((a, b) => b.doc.ts - a.doc.ts).slice(0, 50)))
        .map(p => myRank >= 2 ? p : { ...p, email: undefined, ip: undefined }),
      goldLog: (await tx.list<GoldEntry>('gold', { where: { uid: tid } })).map(r => r.doc).sort((a, b) => b.ts - a.ts).slice(0, 50),
      reports: (await tx.list<Report>('reports', { where: { tid } })).map(r => ({ id: r.id, ...r.doc })).sort((a, b) => b.ts - a.ts).slice(0, 30),
      history: (await tx.list<ModLogEntry>('modlog', { where: { tid } })).map(r => r.doc).sort((a, b) => b.ts - a.ts).slice(0, 30),
    };
  });
}

/** What the staff screen shows: active sanctions, staff list and the latest audit entries. */
export async function modOverview(store: Store, uid: string, now = Date.now()) {
  return store.tx(async tx => {
    const roles = await rolesOf(tx, uid);
    if (!rank(roles)) return null;
    const names = Object.fromEntries((await tx.list<{ name: string }>('pub')).map(r => [r.id, r.doc.name]));
    const sanctions = (await tx.list<Sanctions>('sanctions'))
      .flatMap(r => (['ban', 'mute'] as const).filter(k => isActive(r.doc[k], now)).map(k => ({ uid: r.id, name: names[r.id] || r.id, kind: k, ...r.doc[k]! })));
    const staff = (await tx.list<AccountDoc>('accounts'))
      .map(r => ({ uid: r.doc.uid, roles: staffRoles(r.doc.roles) }))
      .filter(r => r.roles.length)
      .map(r => ({ uid: r.uid, name: names[r.uid] || r.uid, role: topRole(r.roles) }));
    const log = (await tx.list<ModLogEntry>('modlog', { orderBy: 'ts', desc: true, limit: 100 })).map(r => ({ id: r.id, ...r.doc }));
    const reports = (await tx.list<Report>('reports', { where: { st: 'open' }, orderBy: 'ts', desc: true, limit: 100 })).map(r => ({ id: r.id, ...r.doc }));
    const byIp = new Map<string, IpSeen[]>();
    for (const r of await tx.list<IpSeen>('ips')) byIp.set(r.doc.ip, [...(byIp.get(r.doc.ip) || []), r.doc]);
    const admin = rank(roles) >= 2;
    const sharedIps = [...byIp.entries()].filter(([, rows]) => rows.length > 1)
      .map(([ip, rows]) => ({ ip: admin ? ip : '', last: Math.max(...rows.map(x => x.last)), players: rows.map(x => ({ uid: x.uid, name: names[x.uid] || x.uid })) }))
      .sort((a, b) => b.last - a.last).slice(0, 50);
    const ipbans = admin ? (await tx.list<IpBan>('ipbans')).map(r => ({ ip: r.id, ...r.doc })).sort((a, b) => b.ts - a.ts) : [];
    return { roles, sanctions, staff, log, reports, filter: await filterSettings(tx), sharedIps, ipbans, payments: await paymentsReport(tx, admin) };
  });
}
