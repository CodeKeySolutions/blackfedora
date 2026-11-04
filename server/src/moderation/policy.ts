import type { Store, Tx } from '../store/types.ts';

/** A ban or mute. until = 0 means it never ends. */
export interface Sanction {
  until: number;
  reason: string;
  by: string;
  byn: string;
  ts: number;
}

export interface Sanctions {
  ban?: Sanction;
  mute?: Sanction;
}

export interface ModLogEntry {
  a: string;
  by: string;
  byn: string;
  tid: string;
  tn: string;
  reason: string;
  detail: string;
  ts: number;
}

export interface Report {
  by: string;
  byn: string;
  tid: string;
  tn: string;
  mid: string;
  text: string;
  why: string;
  st: 'open' | 'closed';
  ts: number;
  cb?: string;
  cbn?: string;
  note?: string;
  cts?: number;
}

export type Role = 'superadmin' | 'admin' | 'moderator';

export const RANK: Record<Role, number> = { moderator: 1, admin: 2, superadmin: 3 };

export const isActive = (s: Sanction | undefined, now = Date.now()): s is Sanction =>
  !!s && (s.until === 0 || s.until > now);

export async function sanctionsOf(transaction: Tx, uid: string): Promise<Sanctions> {
  return (await transaction.get<Sanctions>('sanctions', uid)) || {};
}

export interface AccountDoc {
  uid: string;
  username: string;
  roles?: string[];
}

/** The player's account row, found through accountOwners. Legacy players have none. */
export async function accountOf(
  transaction: Tx,
  uid: string,
  lock = false,
): Promise<{
  key: string;
  account: AccountDoc;
} | null> {
  const owner = await transaction.get<{
    username: string;
  }>('accountOwners', uid);
  const account =
    owner && (await transaction.get<AccountDoc>('accounts', owner.username, { lock }));
  return account ? { key: owner.username, account } : null;
}

/** The ban stopping this player from playing, if there is one. A "banned" entry in accounts.roles is a permanent ban. */
export async function activeBan(
  store: Store,
  uid: string,
  now = Date.now(),
): Promise<Sanction | null> {
  return store.tx(async (transaction) => {
    const s = await sanctionsOf(transaction, uid);
    if (isActive(s.ban, now)) return s.ban;
    const found = await accountOf(transaction, uid);
    if (found?.account.roles?.includes('banned'))
      return { until: 0, reason: 'Banned by an administrator.', by: '', byn: '', ts: 0 };
    return null;
  });
}

/** Staff roles come from the roles list on the player's account (superadmin, admin, moderator). */
export async function rolesOf(transaction: Tx, uid: string): Promise<Role[]> {
  const found = await accountOf(transaction, uid);
  return staffRoles(found?.account.roles);
}

export const staffRoles = (roles: string[] = []) =>
  roles.filter((r): r is Role => Object.hasOwn(RANK, r));

export const rank = (roles: Role[]) => Math.max(0, ...roles.map((r) => RANK[r]));

export const topRole = (roles: Role[]) => roles.sort((x, y) => RANK[y] - RANK[x])[0];

export function banMessage(ban: Sanction): string {
  return (
    'This account has been banned' +
    (ban.until ? ' until ' + new Date(ban.until).toUTCString() : '') +
    '. Reason: ' +
    ban.reason
  );
}
