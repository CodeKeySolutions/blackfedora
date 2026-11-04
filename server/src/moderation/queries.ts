import type { PlayerState } from '../../../shared/src/index.ts';
import { lvl, skey } from '../../../shared/src/index.ts';
import { filterSettings } from '../filter.ts';
import type { LedgerEntry } from '../game/ledger.ts';
import { publicState } from '../game/players.ts';
import type { IpBan, IpSeen } from '../ips.ts';
import { ipsOf, playersOn } from '../ips.ts';
import type { GoldEntry, Purchase } from '../payments.ts';
import type { Store, Tx } from '../store/types.ts';
import type { AccountDoc, ModLogEntry, Report, Sanctions } from './policy.ts';
import { accountOf, isActive, rank, rolesOf, sanctionsOf, staffRoles, topRole } from './policy.ts';

const DAY_MS = 86400000;

/**
 * Warning signs on store purchases, worked out when staff look. One card used by several accounts, Stripe's risk
 * rating, a brand-new account, an address shared with other players, and chargebacks or refunds on the card or account.
 */
async function purchaseFlags(
  transaction: Tx,
  rows: {
    id: string;
    doc: Purchase;
  }[],
) {
  const all = (await transaction.list<Purchase>('purchases')).filter(
    (r) => r.doc.st !== 'pending' && r.doc.st !== 'expired',
  );
  const byCard = new Map<string, Purchase[]>();
  for (const r of all)
    if (r.doc.card?.fp) byCard.set(r.doc.card.fp, [...(byCard.get(r.doc.card.fp) || []), r.doc]);
  const created = new Map<string, number>();
  const shared = new Map<string, number>();
  const out = [];
  for (const { id, doc: p } of rows) {
    const flags: string[] = [];
    const sameCard = p.card?.fp ? byCard.get(p.card.fp) || [] : [];
    const others = [...new Set(sameCard.map((x) => x.uid).filter((u) => u !== p.uid))];
    if (others.length)
      flags.push(
        'card used by ' +
          others.length +
          ' other ' +
          (others.length === 1 ? 'account' : 'accounts') +
          ': ' +
          [...new Set(sameCard.filter((x) => x.uid !== p.uid).map((x) => x.un))].join(', '),
      );
    if (sameCard.some((x) => x.st === 'disputed' || x.st === 'lost'))
      flags.push('card has a chargeback');
    if (p.risk && p.risk.level !== 'normal' && p.risk.level !== 'not_assessed')
      flags.push(
        'Stripe risk ' +
          p.risk.level +
          (p.risk.score !== undefined ? ' (' + p.risk.score + ')' : ''),
      );
    if (!created.has(p.uid))
      created.set(p.uid, (await transaction.get<PlayerState>('players', p.uid))?.created || 0);
    const age = (p.paid || p.ts) - (created.get(p.uid) || 0);
    if (created.get(p.uid) && age < DAY_MS) flags.push('account under a day old');
    if (!shared.has(p.uid)) {
      const others = new Set<string>();
      for (const seen of await ipsOf(transaction, p.uid))
        for (const o of await playersOn(transaction, seen.ip))
          if (o.uid !== p.uid) others.add(o.uid);
      shared.set(p.uid, others.size);
    }
    if (shared.get(p.uid))
      flags.push(
        'shares an address with ' +
          shared.get(p.uid) +
          ' other ' +
          (shared.get(p.uid) === 1 ? 'player' : 'players'),
      );
    const mine = all.filter((r) => r.doc.uid === p.uid && r.id !== id);
    if (mine.some((r) => r.doc.st === 'disputed' || r.doc.st === 'lost'))
      flags.push('account has another chargeback');
    else if (mine.some((r) => (r.doc.rcents || 0) > 0)) flags.push('account had a refund');
    out.push({ id, ...p, flags });
  }
  return out;
}

/** The staff Payments panel: every purchase with its warning signs, and totals. Emails and addresses are for admins only. */
async function paymentsReport(transaction: Tx, admin: boolean) {
  const rows = (
    await transaction.list<Purchase>('purchases', { orderBy: 'ts', desc: true, limit: 1000 })
  ).filter((r) => r.doc.st !== 'pending' && r.doc.st !== 'expired');
  const list = (await purchaseFlags(transaction, rows.slice(0, 200))).map((p) =>
    admin ? p : { ...p, email: undefined, ip: undefined },
  );
  const totals: Record<
    string,
    {
      count: number;
      cents: number;
      refunded: number;
      disputes: number;
      lost: number;
      gold: number;
    }
  > = {};
  for (const { doc: p } of rows) {
    const key = p.mode + ' ' + p.cur;
    const t = (totals[key] ||= { count: 0, cents: 0, refunded: 0, disputes: 0, lost: 0, gold: 0 });
    t.count++;
    t.cents += p.cents;
    t.refunded += p.rcents || 0;
    t.gold += p.gold - (p.rgold || 0);
    if (p.disp) t.disputes++;
    if (p.st === 'lost') t.lost++;
  }
  return { purchases: list, totals };
}

/** Everything staff need to judge one player: their state, trade history, addresses and record. */
export async function inspectPlayer(store: Store, staffUid: string, tid: string) {
  return store.tx(async (transaction) => {
    const myRank = rank(await rolesOf(transaction, staffUid));
    if (!myRank) return null;
    const raw = await transaction.get<PlayerState>('players', tid);
    if (!raw) return { error: 'No such player.' };
    const player = publicState(raw);
    const pub = await transaction.get<{
      name: string;
      fam: string;
      ft: string;
      nw: number;
    }>('pub', tid);
    const found = await accountOf(transaction, tid);
    const acc = found?.account as
      | (AccountDoc & {
          createdDate?: string;
          lastLogin?: string;
          email?: string;
        })
      | undefined;
    const names = Object.fromEntries(
      (
        await transaction.list<{
          name: string;
        }>('pub')
      ).map((r) => [r.id, r.doc.name]),
    );
    const ledgerRows = [
      ...(await transaction.list<LedgerEntry>('ledger', { where: { a: tid } })),
      ...(await transaction.list<LedgerEntry>('ledger', { where: { b: tid } })),
    ];
    const ledger = [...new Map(ledgerRows.map((r) => [r.id, { id: r.id, ...r.doc }])).values()]
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 150);
    const ips = await ipsOf(transaction, tid);
    const shared = new Map<
      string,
      {
        uid: string;
        name: string;
        ips: number;
      }
    >();
    const addresses = [];
    for (const seen of ips) {
      const others = (await playersOn(transaction, seen.ip)).filter((o) => o.uid !== tid);
      for (const o of others) {
        const cur = shared.get(o.uid) || { uid: o.uid, name: names[o.uid] || o.uid, ips: 0 };
        cur.ips++;
        shared.set(o.uid, cur);
      }
      addresses.push({
        ip: myRank >= 2 ? seen.ip : '',
        first: seen.first,
        last: seen.last,
        others: others.length,
        banned: !!(await transaction.get('ipbans', seen.ip)),
      });
    }
    return {
      uid: tid,
      name: player.name,
      level: lvl(raw),
      family: pub?.ft || '',
      netWorth: pub?.nw || 0,
      cash: player.cash,
      bank: player.bank,
      gold: player.gold || 0,
      perks: player.perks || [],
      xp: player.xp,
      created: player.created,
      seen: player.seen,
      jail: player.jail,
      hosp: player.hosp,
      hasPortrait: !!player.art,
      inv: player.inv.map((i) => ({ ...i, key: skey(i) })),
      eq: player.eq,
      log: player.log.slice(0, 15),
      account: acc
        ? {
            username: acc.username,
            roles: acc.roles || [],
            created: acc.createdDate,
            lastLogin: acc.lastLogin,
          }
        : null,
      sanctions: await sanctionsOf(transaction, tid),
      ledger,
      shared: [...shared.values()].sort((a, b) => b.ips - a.ips),
      addresses: myRank >= 2 ? addresses : addresses.map(({ ip: _ip, ...rest }) => rest),
      goldFrozen: raw.gfz || null,
      purchases: (
        await purchaseFlags(
          transaction,
          (await transaction.list<Purchase>('purchases', { where: { uid: tid } }))
            .sort((a, b) => b.doc.ts - a.doc.ts)
            .slice(0, 50),
        )
      ).map((p) => (myRank >= 2 ? p : { ...p, email: undefined, ip: undefined })),
      goldLog: (await transaction.list<GoldEntry>('gold', { where: { uid: tid } }))
        .map((r) => r.doc)
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 50),
      reports: (await transaction.list<Report>('reports', { where: { tid } }))
        .map((r) => ({ id: r.id, ...r.doc }))
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 30),
      history: (await transaction.list<ModLogEntry>('modlog', { where: { tid } }))
        .map((r) => r.doc)
        .sort((a, b) => b.ts - a.ts)
        .slice(0, 30),
    };
  });
}

/** What the staff screen shows: active sanctions, staff list and the latest audit entries. */
export async function modOverview(store: Store, uid: string, now = Date.now()) {
  return store.tx(async (transaction) => {
    const roles = await rolesOf(transaction, uid);
    if (!rank(roles)) return null;
    const names = Object.fromEntries(
      (
        await transaction.list<{
          name: string;
        }>('pub')
      ).map((r) => [r.id, r.doc.name]),
    );
    const sanctions = (await transaction.list<Sanctions>('sanctions')).flatMap((r) =>
      (['ban', 'mute'] as const)
        .filter((k) => isActive(r.doc[k], now))
        .map((k) => ({ uid: r.id, name: names[r.id] || r.id, kind: k, ...r.doc[k]! })),
    );
    const staff = (await transaction.list<AccountDoc>('accounts'))
      .map((r) => ({ uid: r.doc.uid, roles: staffRoles(r.doc.roles) }))
      .filter((r) => r.roles.length)
      .map((r) => ({ uid: r.uid, name: names[r.uid] || r.uid, role: topRole(r.roles) }));
    const log = (
      await transaction.list<ModLogEntry>('modlog', { orderBy: 'ts', desc: true, limit: 100 })
    ).map((r) => ({ id: r.id, ...r.doc }));
    const reports = (
      await transaction.list<Report>('reports', {
        where: { st: 'open' },
        orderBy: 'ts',
        desc: true,
        limit: 100,
      })
    ).map((r) => ({ id: r.id, ...r.doc }));
    const byIp = new Map<string, IpSeen[]>();
    for (const r of await transaction.list<IpSeen>('ips'))
      byIp.set(r.doc.ip, [...(byIp.get(r.doc.ip) || []), r.doc]);
    const admin = rank(roles) >= 2;
    const sharedIps = [...byIp.entries()]
      .filter(([, rows]) => rows.length > 1)
      .map(([ip, rows]) => ({
        ip: admin ? ip : '',
        last: Math.max(...rows.map((x) => x.last)),
        players: rows.map((x) => ({ uid: x.uid, name: names[x.uid] || x.uid })),
      }))
      .sort((a, b) => b.last - a.last)
      .slice(0, 50);
    const ipbans = admin
      ? (await transaction.list<IpBan>('ipbans'))
          .map((r) => ({ ip: r.id, ...r.doc }))
          .sort((a, b) => b.ts - a.ts)
      : [];
    return {
      roles,
      sanctions,
      staff,
      log,
      reports,
      filter: await filterSettings(transaction),
      sharedIps,
      ipbans,
      payments: await paymentsReport(transaction, admin),
    };
  });
}
