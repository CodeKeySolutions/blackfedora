import { createHash, randomBytes } from 'node:crypto';
import { DAY, HOUR } from '../../../shared/src/index.ts';
import type { PlayerState, Result, Topic, World } from '../../../shared/src/index.ts';
import type { Tx, Store } from '../store/types.ts';
import { Ctx, giveStarter, newState } from './ctx.ts';
import { ACTIONS } from './actions.ts';
import { blockedName, filterSettings } from '../filter.ts';

export type PublicState = Omit<PlayerState, 'idem' | 'idemOrder'>;
export const publicState = (S: PlayerState): PublicState => {
  const { idem: _i, idemOrder: _o, ...rest } = S;
  return rest;
};

export interface ActionOutcome {
  result: Result;
  state: PublicState;
  topics: Topic[];
  users: string[];
  replay?: boolean;
}
export interface RunOpts { now?: number; rnd?: () => number }

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

/** Runs one player action atomically. A retried request id returns the original result instead of running twice. */
export async function runAction(store: Store, uid: string, name: string, args: Record<string, any>, rid: string | undefined, opts: RunOpts = {}): Promise<ActionOutcome | { error: string }> {
  const fn = ACTIONS[name];
  if (!fn) return { error: 'unknown_action' };
  return store.tx(async tx => {
    const c = new Ctx(tx, uid, opts.now ?? Date.now(), opts.rnd);
    const S = await c.me();
    if (!S) return { error: 'no_player' };
    if (rid && S.idem[rid]) return { result: S.idem[rid], state: publicState(S), topics: [], users: [], replay: true };
    S.seen = c.now;
    const result = await fn(c, args || {});
    if (rid) {
      S.idem[rid] = result; S.idemOrder.push(rid);
      while (S.idemOrder.length > 30) delete S.idem[S.idemOrder.shift()!];
    }
    c.mark(uid);
    await c.flush();
    if (Math.random() < 0.02) await prune(c);
    return { result, state: publicState(S), topics: [...c.topics], users: [...c.users] };
  });
}

/** The player's own state, brought up to date (energy, finished crafts, and so on). */
export async function getMe(store: Store, uid: string, now = Date.now(), rnd?: () => number): Promise<PublicState | null> {
  return store.tx(async tx => {
    const c = new Ctx(tx, uid, now, rnd);
    const S = await c.me();
    if (!S) return null;
    S.seen = now; c.mark(uid);
    await c.flush();
    return publicState(S);
  });
}

const TOPICS: Record<Topic, [string, { orderBy?: string; desc?: boolean; limit?: number }?]> = {
  players: ['pub'], market: ['market'], orders: ['orders'], bounties: ['bounties'], fams: ['families'], roster: ['roster'], turf: ['turf'],
  feed: ['feed', { orderBy: 'ts', desc: true, limit: 60 }], chat: ['chat', { orderBy: 'ts', desc: true, limit: 60 }], news: ['news', { orderBy: 'ts', desc: true, limit: 12 }], deaths: ['deaths', { orderBy: 'ts', desc: true, limit: 200 }],
  goldmkt: ['goldmkt'],
};
export async function getWorld(store: Store, topics?: Topic[]): Promise<Partial<World>> {
  const want = (topics && topics.length ? topics : (Object.keys(TOPICS) as Topic[])).filter(t => t in TOPICS);
  return store.tx(async tx => {
    const out: Record<string, unknown> = {};
    for (const t of want) {
      const [coll, opts] = TOPICS[t];
      const rows = await tx.list(coll, opts);
      out[t] = (t === 'feed' || t === 'chat' || t === 'news' || t === 'deaths') ? rows.map(r => ({ id: r.id, ...r.doc })) : Object.fromEntries(rows.map(r => [r.id, r.doc]));
    }
    return out as Partial<World>;
  });
}

const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;
/** Creates player state inside the caller's transaction. */
export async function createPlayer(tx: Tx, name: string, now = Date.now()): Promise<{ uid: string } | { error: string }> {
  name = String(name || '').trim();
  if (!NAME_RE.test(name)) return { error: 'Pick an alias of 3 to 16 letters, numbers or spaces.' };
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (blockedName(name, await filterSettings(tx))) return { error: 'Pick a different alias.' };
  if (await tx.get('names', key, { lock: true })) return { error: 'Somebody already uses that alias.' };
  const uid = 'p_' + tx.newId();
  await tx.put('names', key, { o: uid, n: name, ts: now });
  const c = new Ctx(tx, uid, now), S = newState(name, now);
  giveStarter(S, now);
  c.adopt(uid, S);
  await c.flush();
  return { uid };
}

/** Legacy token accounts: retained for existing players and game test fixtures, never exposed by registration HTTP. */
export async function register(store: Store, name: string, now = Date.now()): Promise<{ uid: string; token: string } | { error: string }> {
  return store.tx(async tx => {
    const r = await createPlayer(tx, name, now);
    if ('error' in r) return r;
    const token = randomBytes(24).toString('hex');
    await tx.put('auth', sha(token), { uid: r.uid });
    return { uid: r.uid, token };
  });
}

export async function authUid(store: Store, token: string | undefined | null): Promise<string | null> {
  if (!token || token.length < 20 || token.length > 200) return null;
  return store.tx(async tx => {
    const session = await tx.get<{ uid: string; expires?: number }>('auth', sha(token));
    if (!session || (session.expires !== undefined && session.expires <= Date.now())) return null;
    return session.uid;
  });
}

async function prune(c: Ctx) {
  for (const r of await c.tx.list<{ ts: number }>('feed', { orderBy: 'ts', limit: 40 })) if (r.doc.ts < c.now - 2 * DAY) await c.tx.del('feed', r.id);
  for (const r of await c.tx.list<{ ts: number }>('deaths', { orderBy: 'ts', limit: 40 })) if (r.doc.ts < c.now - 2 * DAY) await c.tx.del('deaths', r.id);
  for (const r of await c.tx.list<{ ts: number }>('chat', { orderBy: 'ts', limit: 40 })) if (r.doc.ts < c.now - 6 * HOUR) await c.tx.del('chat', r.id);
  for (const r of await c.tx.list<{ ts: number }>('ledger', { orderBy: 'ts', limit: 40 })) if (r.doc.ts < c.now - 60 * DAY) await c.tx.del('ledger', r.id);
}
