import type { PlayerState, Topic } from '../../../shared/src/index.ts';
import { money, skey, slug } from '../../../shared/src/index.ts';
import { filterSettings, parseWords } from '../filter.ts';
import { addItem, GameContext, takeKey } from '../game/context.ts';
import type { LedgerEntry } from '../game/ledger.ts';
import type { IpBan } from '../ips.ts';
import { ipsOf, playersOn } from '../ips.ts';
import { logGold } from '../payments.ts';
import type { Store, Tx } from '../store/types.ts';
import type { ModLogEntry, Report } from './policy.ts';
import { accountOf, isActive, RANK, rank, rolesOf, sanctionsOf, staffRoles } from './policy.ts';

const MAX_HOURS = 24 * 365;

const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;

const FAM_RE = /^[A-Za-z0-9 '\-]{3,22}$/;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v : '').trim().slice(0, max);

export interface ModOutcome {
  ok: boolean;
  msg: string;
  topics: Topic[];
  users: string[];
  kick?: string;
  denied?: boolean;
}

const fail = (msg: string): ModOutcome => ({ ok: false, msg, topics: [], users: [] });

/** Runs one staff action atomically and writes it to the audit log. */
export async function runModAction(
  store: Store,
  uid: string,
  name: string,
  args: Record<string, any>,
  now = Date.now(),
): Promise<ModOutcome> {
  return store.tx(async (transaction) => {
    const myRoles = await rolesOf(transaction, uid);
    const myRank = rank(myRoles);
    if (!myRank) return { ...fail('Staff only.'), denied: true };
    const me = await transaction.get<{
      name: string;
    }>('pub', uid);
    const reason = str(args.reason, 200);
    if (reason.length < 3) return fail('Give a reason (at least 3 characters).');
    const log = async (a: string, tid: string, tn: string, detail = '') =>
      transaction.put('modlog', transaction.newId(), {
        a,
        by: uid,
        byn: me?.name || uid,
        tid,
        tn,
        reason,
        detail,
        ts: now,
      } satisfies ModLogEntry);
    // Actions that target a player
    const target = async () => {
      const tid = str(args.uid, 60);
      if (!tid) return 'Pick a player.';
      if (tid === uid) return 'You cannot do that to yourself.';
      const T = await transaction.get<{
        name: string;
      }>('players', tid, { lock: true });
      if (!T) return 'No such player.';
      if (rank(await rolesOf(transaction, tid)) >= myRank)
        return 'You cannot act on staff at or above your level.';
      return { tid, tn: T.name };
    };
    const hours = (min: number) => {
      const h = Number(args.hours);
      return Number.isFinite(h) && h >= min && h <= MAX_HOURS ? h : null;
    };
    switch (name) {
      case 'ban':
      case 'mute': {
        // A failure result commits the transaction, so check permissions before writing.
        if (name === 'ban' && args.ips && myRank < RANK.admin) {
          return fail('Only admins can ban addresses.');
        }
        const t = await target();
        if (typeof t === 'string') return fail(t);
        const h = hours(name === 'ban' ? 0 : 0.01);
        if (h === null)
          return fail(
            name === 'ban'
              ? 'Hours must be 0 (permanent) to ' + MAX_HOURS + '.'
              : 'Mute for 0.01 to ' + MAX_HOURS + ' hours.',
          );
        const s = await sanctionsOf(transaction, t.tid);
        s[name] = {
          until: h === 0 ? 0 : now + Math.round(h * 3600000),
          reason,
          by: uid,
          byn: me?.name || uid,
          ts: now,
        };
        await transaction.put('sanctions', t.tid, s);
        let ipNote = '';
        if (name === 'ban') {
          for (const r of await transaction.list('auth', { where: { uid: t.tid } }))
            await transaction.del('auth', r.id);
          if (args.ips) {
            const ips = await ipsOf(transaction, t.tid);
            for (const seen of ips)
              await transaction.put('ipbans', seen.ip, {
                reason: reason + ' (with ' + t.tn + ')',
                by: uid,
                byn: me?.name || uid,
                ts: now,
              } satisfies IpBan);
            ipNote = ', ' + ips.length + (ips.length === 1 ? ' address' : ' addresses') + ' banned';
          }
        }
        await log(name, t.tid, t.tn, (h === 0 ? 'permanent' : h + 'h') + ipNote);
        return {
          ok: true,
          msg:
            (name === 'ban' ? 'Banned ' : 'Muted ') +
            t.tn +
            (h === 0 ? ' permanently.' : ' for ' + h + 'h.'),
          topics: [],
          users: [],
          kick: name === 'ban' ? t.tid : undefined,
        };
      }
      case 'unban':
      case 'unmute': {
        const t = await target();
        if (typeof t === 'string') return fail(t);
        const s = await sanctionsOf(transaction, t.tid);
        const key = name === 'unban' ? 'ban' : 'mute';
        if (!isActive(s[key], now))
          return fail(t.tn + (key === 'ban' ? ' is not banned.' : ' is not muted.'));
        delete s[key];
        await transaction.put('sanctions', t.tid, s);
        await log(name, t.tid, t.tn);
        return {
          ok: true,
          msg: (key === 'ban' ? 'Unbanned ' : 'Unmuted ') + t.tn + '.',
          topics: [],
          users: [],
        };
      }
      case 'delchat': {
        const id = str(args.id, 60);
        const m = id
          ? await transaction.get<{
              u: string;
              n: string;
              x: string;
            }>('chat', id)
          : undefined;
        if (!m) return fail('That message is already gone.');
        await transaction.del('chat', id);
        await log('delchat', m.u, m.n, m.x);
        return { ok: true, msg: 'Message removed.', topics: ['chat'], users: [] };
      }
      case 'rename': {
        const t = await target();
        if (typeof t === 'string') return fail(t);
        const n = str(args.name, 16);
        if (!NAME_RE.test(n)) return fail('New alias: 3 to 16 letters, numbers or spaces.');
        const oldKey = slug(t.tn);
        const newKey = slug(n);
        const held = await transaction.get<{
          o: string;
        }>('names', newKey, { lock: true });
        if (held && held.o !== t.tid) return fail('Somebody already uses that alias.');
        if (oldKey !== newKey) await transaction.del('names', oldKey);
        await transaction.put('names', newKey, { o: t.tid, n, ts: now });
        const context = new GameContext(transaction, t.tid, now);
        const player = (await context.loadPlayer(t.tid))!;
        player.name = n;
        context.markChanged(t.tid);
        for (const [id, r] of Object.entries(await context.roster()))
          if (r.uid === t.tid) await context.putRoster(id, { ...r, n });
        await context.flush();
        await log('rename', t.tid, n, 'was ' + t.tn);
        return {
          ok: true,
          msg: 'Renamed ' + t.tn + ' to ' + n + '.',
          topics: [...context.topics],
          users: [t.tid],
        };
      }
      case 'famrename': {
        const fid = str(args.fid, 60);
        const n = str(args.name, 22);
        const context = new GameContext(transaction, uid, now);
        const F = await context.families();
        const f = F[fid];
        if (!f) return fail('No such family.');
        if (!FAM_RE.test(n)) return fail('Family name: 3 to 22 letters, numbers or spaces.');
        const oldKey = slug(f.name);
        const newKey = slug(n);
        const held = await transaction.get<{
          o: string;
        }>('fnames', newKey, { lock: true });
        if (held && held.o !== fid) return fail('That family name is taken.');
        if (oldKey !== newKey) await transaction.del('fnames', oldKey);
        await transaction.put('fnames', newKey, { o: fid, n, ts: now });
        await context.putFam(fid, { ...f, name: n, motto: args.clearMotto ? '' : f.motto });
        await log(
          'famrename',
          fid,
          n,
          'was ' + f.name + (args.clearMotto ? ', motto cleared' : ''),
        );
        return {
          ok: true,
          msg: 'Renamed ' + f.name + ' to ' + n + '.',
          topics: [...context.topics],
          users: [],
        };
      }
      case 'role': {
        const role =
          args.role === 'admin' ? 'admin' : args.role === 'newsagent' ? 'newsagent' : 'moderator';
        const on = !!args.on;
        if (myRank <= RANK[role === 'admin' ? 'admin' : 'moderator'])
          return fail(
            role === 'admin'
              ? 'Only a superadmin can change admins.'
              : 'Only admins can change ' + (role === 'newsagent' ? 'reporters.' : 'moderators.'),
          );
        const tid = str(args.uid, 60);
        if (!tid || tid === uid) return fail('Pick another player.');
        const found = await accountOf(transaction, tid, true);
        if (!found) return fail('That player has no account yet.');
        const current = staffRoles(found.account.roles);
        if (rank(current) >= myRank) return fail('You cannot change staff at or above your level.');
        const roles = new Set(found.account.roles || []);
        if (on) roles.add(role);
        else roles.delete(role);
        await transaction.put('accounts', found.key, { ...found.account, roles: [...roles] });
        const T = await transaction.get<{
          name: string;
        }>('players', tid);
        const tn = T?.name || tid;
        await log((on ? 'add' : 'del') + role, tid, tn);
        return {
          ok: true,
          msg:
            tn +
            (on ? ' is now ' : ' is no longer ') +
            (role === 'admin'
              ? 'an admin.'
              : role === 'newsagent'
                ? 'a reporter (newsagent).'
                : 'a moderator.'),
          topics: [],
          users: [tid],
        };
      }
    }
    if (name === 'resolve') {
      const id = str(args.id, 60);
      const r = id ? await transaction.get<Report>('reports', id, { lock: true }) : undefined;
      if (!r || r.st !== 'open') return fail('That report is already closed.');
      await transaction.put('reports', id, {
        ...r,
        st: 'closed',
        cb: uid,
        cbn: me?.name || uid,
        note: reason,
        cts: now,
      } satisfies Report);
      await log('resolve', r.tid, r.tn, 'report by ' + r.byn + ': ' + r.why);
      return { ok: true, msg: 'Report closed.', topics: [], users: [] };
    }
    if (name === 'filter') {
      if (myRank < 2) return fail('Only admins can change the word filter.');
      const before = await filterSettings(transaction);
      const words = parseWords(args.words);
      const links = args.links !== false;
      await transaction.put('settings', 'filter', { words, links });
      const added = words.filter((w) => !before.words.includes(w));
      const removed = before.words.filter((w) => !words.includes(w));
      const detail =
        [
          added.length ? 'added ' + added.join(' ') : '',
          removed.length ? 'removed ' + removed.join(' ') : '',
          links !== before.links ? (links ? 'links blocked' : 'links allowed') : '',
        ]
          .filter(Boolean)
          .join('; ') || 'no change';
      await log('filter', '', 'word filter', detail);
      return {
        ok: true,
        msg: 'Word filter saved (' + words.length + ' words).',
        topics: [],
        users: [],
      };
    }
    const extra = await toolAction(
      transaction,
      { uid, myRank, myName: me?.name || uid, reason, log, now },
      name,
      args,
    );
    return extra || fail('Unknown staff action.');
  });
}

interface StaffGameContext {
  uid: string;
  myRank: number;
  myName: string;
  reason: string;
  now: number;
  log: (a: string, tid: string, tn: string, detail?: string) => Promise<void>;
}

/** Takes up to `amount` from a player's cash, then their vault. Returns what was taken. */
function takeCash(player: PlayerState, amount: number): number {
  const fromCash = Math.min(Math.max(0, player.cash), amount);
  const fromBank = Math.min(Math.max(0, player.bank), amount - fromCash);
  player.cash -= fromCash;
  player.bank -= fromBank;
  return fromCash + fromBank;
}

/** Takes up to n of one exact stack (same item, quality, maker and wear). Returns how many were taken. */
function takeStack(player: PlayerState, key: string, n: number): number {
  const have = player.inv.find((i) => skey(i) === key)?.n || 0;
  const take = Math.min(have, n);
  if (take > 0) takeKey(player, key, take);
  return take;
}

/** Art clearing, address bans, cash and item corrections, and undoing trades. */
async function toolAction(
  transaction: Tx,
  st: StaffGameContext,
  name: string,
  args: Record<string, any>,
): Promise<ModOutcome | null> {
  const { uid, myRank, now, log } = st;
  const context = new GameContext(transaction, uid, now);
  const target = async () => {
    const tid = str(args.uid, 60);
    if (!tid) return 'Pick a player.';
    if (tid === uid) return 'You cannot do that to yourself.';
    if (rank(await rolesOf(transaction, tid)) >= myRank)
      return 'You cannot act on staff at or above your level.';
    const player = await context.loadPlayer(tid);
    return player ? { tid, S: player } : 'No such player.';
  };
  const done = (msg: string, users: string[] = []): ModOutcome => {
    for (const id of users) context.markChanged(id);
    return { ok: true, msg, topics: [...context.topics], users };
  };
  switch (name) {
    case 'clearart': {
      const t = await target();
      if (typeof t === 'string') return fail(t);
      if (!t.S.art) return fail(t.S.name + ' has no portrait.');
      t.S.art = '';
      context.note(t.S, 'Staff removed your portrait.');
      context.markChanged(t.tid);
      await context.flush();
      await log('clearart', t.tid, t.S.name);
      return {
        ok: true,
        msg: 'Removed ' + t.S.name + "'s portrait.",
        topics: [...context.topics],
        users: [t.tid],
      };
    }
    case 'clearcrest': {
      const fid = str(args.fid, 60);
      const f = (await context.families())[fid];
      if (!f) return fail('No such family.');
      if (!f.crest) return fail(f.name + ' has no crest.');
      await context.putFam(fid, { ...f, crest: '' });
      await log('clearcrest', fid, f.name);
      return done('Removed the ' + f.name + ' crest.');
    }
    case 'ipban':
    case 'ipunban': {
      if (myRank < 2) return fail('Only admins can ban addresses.');
      const ip = str(args.ip, 64);
      if (!ip) return fail('Enter an address.');
      if (name === 'ipunban') {
        if (!(await transaction.get('ipbans', ip))) return fail(ip + ' is not banned.');
        await transaction.del('ipbans', ip);
        await log('ipunban', '', ip);
        return done('Lifted the ban on ' + ip + '.');
      }
      const staffThere = [];
      for (const seen of await playersOn(transaction, ip))
        if (seen.uid !== uid && rank(await rolesOf(transaction, seen.uid)) >= myRank)
          staffThere.push(seen.uid);
      if (staffThere.length) return fail('Staff at or above your level use that address.');
      if ((await playersOn(transaction, ip)).some((seen) => seen.uid === uid))
        return fail('You use that address yourself.');
      await transaction.put('ipbans', ip, {
        reason: st.reason,
        by: uid,
        byn: st.myName,
        ts: now,
      } satisfies IpBan);
      await log('ipban', '', ip);
      return done('Banned ' + ip + '. New sign-ups, logins and play from it are blocked.');
    }
    case 'adjust': {
      const t = await target();
      if (typeof t === 'string') return fail(t);
      const delta = Math.trunc(Number(args.cash));
      if (!delta || Math.abs(delta) > 1000000000)
        return fail('Enter an amount, positive to give or negative to take.');
      if (delta > 0 && myRank < 2) return fail('Only admins can give cash.');
      const moved = delta > 0 ? delta : takeCash(t.S, -delta);
      if (delta > 0) t.S.cash += delta;
      context.note(
        t.S,
        'Staff ' + (delta > 0 ? 'gave you ' : 'took ') + money(moved) + '. Reason: ' + st.reason,
      );
      context.markChanged(t.tid);
      await context.flush();
      await log(
        'adjust',
        t.tid,
        t.S.name,
        (delta > 0 ? '+' : '-') +
          money(moved) +
          (delta < 0 && moved < -delta ? ' (wanted ' + money(-delta) + ')' : ''),
      );
      return {
        ok: true,
        msg:
          (delta > 0 ? 'Gave ' : 'Took ') +
          money(moved) +
          (delta > 0 ? ' to ' : ' from ') +
          t.S.name +
          '.',
        topics: [...context.topics],
        users: [t.tid],
      };
    }
    case 'gold': {
      if (myRank < 2) return fail('Only admins can change gold.');
      const t = await target();
      if (typeof t === 'string') return fail(t);
      const delta = Math.trunc(Number(args.gold));
      if (!delta || Math.abs(delta) > 1000000)
        return fail('Enter an amount of gold, positive to give or negative to take.');
      t.S.gold = (t.S.gold || 0) + delta;
      context.note(
        t.S,
        'Staff ' +
          (delta > 0 ? 'gave you ' : 'took ') +
          Math.abs(delta) +
          ' gold. Reason: ' +
          st.reason,
      );
      context.markChanged(t.tid);
      await context.flush();
      await logGold(
        transaction,
        t.tid,
        delta,
        t.S.gold,
        'Staff (' + st.myName + '): ' + st.reason,
        now,
      );
      await log(
        'gold',
        t.tid,
        t.S.name,
        (delta > 0 ? '+' : '') + delta + ' gold, balance ' + t.S.gold,
      );
      return {
        ok: true,
        msg:
          (delta > 0 ? 'Gave ' : 'Took ') +
          Math.abs(delta) +
          ' gold' +
          (delta > 0 ? ' to ' : ' from ') +
          t.S.name +
          '.',
        topics: [...context.topics],
        users: [t.tid],
      };
    }
    case 'goldfreeze': {
      const t = await target();
      if (typeof t === 'string') return fail(t);
      const on = !!args.on;
      if (on === !!t.S.gfz)
        return fail(t.S.name + (on ? "'s gold is already frozen." : "'s gold is not frozen."));
      if (on) t.S.gfz = { why: st.reason, ts: now, by: st.myName };
      else delete t.S.gfz;
      context.note(
        t.S,
        on
          ? 'Staff paused gold selling and buying on your account. Reason: ' + st.reason
          : 'Staff lifted the pause on your gold.',
      );
      context.markChanged(t.tid);
      await context.flush();
      await log(on ? 'goldfreeze' : 'goldthaw', t.tid, t.S.name);
      return {
        ok: true,
        msg: (on ? 'Froze ' : 'Unfroze ') + t.S.name + "'s gold.",
        topics: [...context.topics],
        users: [t.tid],
      };
    }
    case 'takeitem': {
      const t = await target();
      if (typeof t === 'string') return fail(t);
      const key = str(args.key, 200);
      const n = Math.trunc(Number(args.n)) || 0;
      const stack = t.S.inv.find((i) => skey(i) === key);
      if (!stack) return fail('They no longer hold that item.');
      if (n < 1) return fail('Enter how many to take.');
      const label = stack.k + (stack.q ? ' Q' + stack.q : '');
      const took = takeStack(t.S, key, n);
      context.note(t.S, 'Staff removed ' + took + '× ' + label + '. Reason: ' + st.reason);
      context.markChanged(t.tid);
      await context.flush();
      await log('takeitem', t.tid, t.S.name, took + '× ' + label);
      return {
        ok: true,
        msg: 'Took ' + took + '× ' + label + ' from ' + t.S.name + '.',
        topics: [...context.topics],
        users: [t.tid],
      };
    }
    case 'undo': {
      const id = str(args.id, 60);
      const E = id ? await transaction.get<LedgerEntry>('ledger', id, { lock: true }) : undefined;
      if (!E) return fail('That trade is no longer in the history.');
      if (E.undone) return fail('That trade was already reversed.');
      const parties = [...new Set(E.moves.flatMap((m) => [m.from, m.to]))];
      if (parties.includes(uid)) return fail('You cannot reverse your own trades.');
      for (const p of parties)
        if (rank(await rolesOf(transaction, p)) >= myRank)
          return fail('That trade involves staff at or above your level.');
      const short: string[] = [];
      for (const m of [...E.moves].reverse()) {
        const giver = await context.loadPlayer(m.to);
        const back = await context.loadPlayer(m.from);
        if (m.got || m.paid) {
          const want = m.got || 0;
          const got = giver ? takeCash(giver, want) : 0;
          if (got < want) short.push(m.tn + ' was short ' + money(want - got));
          // The house refunds any fee it kept; the rest is whatever came back.
          const refund = got + Math.max(0, (m.paid || 0) - want);
          if (back) {
            back.cash += refund;
            context.note(
              back,
              'Staff reversed a trade: ' + E.x + '. ' + money(refund) + ' returned.',
            );
          }
          if (giver)
            context.note(
              giver,
              'Staff reversed a trade: ' + E.x + '. ' + money(got) + ' taken back.',
            );
        }
        if (m.item) {
          const took = giver ? takeStack(giver, skey(m.item), m.item.n) : 0;
          if (took < m.item.n)
            short.push(m.tn + ' was missing ' + (m.item.n - took) + '× ' + m.item.k);
          if (back && took) addItem(back, m.item.k, m.item.q, m.item.m, m.item.mn, took, m.item.u);
          if (giver)
            context.note(
              giver,
              'Staff reversed a trade: ' + E.x + '. ' + took + '× ' + m.item.k + ' taken back.',
            );
          if (back && took)
            context.note(
              back,
              'Staff reversed a trade: ' + E.x + '. ' + took + '× ' + m.item.k + ' returned.',
            );
        }
        if (m.gold) {
          const took = giver ? Math.min(Math.max(0, giver.gold || 0), m.gold) : 0;
          if (took < m.gold) short.push(m.tn + ' was missing ' + (m.gold - took) + ' gold');
          if (giver && took) {
            giver.gold = (giver.gold || 0) - took;
            context.note(
              giver,
              'Staff reversed a trade: ' + E.x + '. ' + took + ' gold taken back.',
            );
            await logGold(
              transaction,
              m.to,
              -took,
              giver.gold,
              'Trade reversed by staff: ' + E.x,
              now,
              id,
            );
          }
          if (back && took) {
            back.gold = (back.gold || 0) + took;
            context.note(back, 'Staff reversed a trade: ' + E.x + '. ' + took + ' gold returned.');
            await logGold(
              transaction,
              m.from,
              took,
              back.gold,
              'Trade reversed by staff: ' + E.x,
              now,
              id,
            );
          }
        }
        if (giver) context.markChanged(m.to);
        if (back) context.markChanged(m.from);
      }
      const note = short.length ? 'partly: ' + short.join('; ') : 'fully';
      await transaction.put('ledger', id, {
        ...E,
        undone: { by: uid, byn: st.myName, ts: now, note },
      });
      await context.flush();
      await log('undo', parties[0] || '', E.x, note);
      return {
        ok: true,
        msg: 'Trade reversed ' + note + '.',
        topics: [...context.topics],
        users: parties,
      };
    }
  }
  return null;
}
