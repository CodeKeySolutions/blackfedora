import type { IncomingMessage } from 'node:http';
import type { Store, Tx } from './store/types.ts';

/** One row per (address, player): when the player was first and last seen there. Collection `ips`, id `ip|uid`. */
export interface IpSeen {
  ip: string;
  uid: string;
  first: number;
  last: number;
  n: number;
}

export interface IpBan {
  reason: string;
  by: string;
  byn: string;
  ts: number;
}

/** The visitor's address. Behind a reverse proxy set TRUST_PROXY=1 so the X-Forwarded-For address is used. */
export function clientIp(req: IncomingMessage, trustProxy = false): string {
  const fwd = trustProxy
    ? String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim()
    : '';
  return (fwd || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '').slice(0, 64);
}

/** Remembers that a player used an address. Writes at most once an hour per address and player. */
export async function recordIp(
  store: Store,
  uid: string,
  ip: string,
  now = Date.now(),
): Promise<void> {
  await store.tx(async (transaction) => {
    const id = ip + '|' + uid;
    const cur = await transaction.get<IpSeen>('ips', id, { lock: true });
    if (cur && now - cur.last < 3600000) return;
    await transaction.put('ips', id, {
      ip,
      uid,
      first: cur?.first ?? now,
      last: now,
      n: (cur?.n ?? 0) + 1,
    } satisfies IpSeen);
  });
}

export async function ipBan(store: Store, ip: string): Promise<IpBan | undefined> {
  return store.tx((transaction) => transaction.get<IpBan>('ipbans', ip));
}

export async function ipsOf(transaction: Tx, uid: string): Promise<IpSeen[]> {
  return (await transaction.list<IpSeen>('ips', { where: { uid } }))
    .map((r) => r.doc)
    .sort((a, b) => b.last - a.last);
}

export async function playersOn(transaction: Tx, ip: string): Promise<IpSeen[]> {
  return (await transaction.list<IpSeen>('ips', { where: { ip } })).map((r) => r.doc);
}
