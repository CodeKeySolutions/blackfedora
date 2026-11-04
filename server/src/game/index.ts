import type { Result, Topic, World } from '../../../shared/src/index.ts';
import { DAY, HOUR } from '../../../shared/src/index.ts';
import type { Store } from '../store/types.ts';
import { ACTIONS } from './actions.ts';
import { GameContext } from './context.ts';
import type { PublicState } from './players.ts';
import { publicState } from './players.ts';

export interface ActionOutcome {
  result: Result;
  state: PublicState;
  topics: Topic[];
  users: string[];
  replay?: boolean;
}

export interface RunOptions {
  now?: number;
  random?: () => number;
}

/** Runs one player action atomically. A retried request id returns the original result instead of running twice. */
export async function runAction(
  store: Store,
  uid: string,
  name: string,
  args: Record<string, any>,
  rid: string | undefined,
  options: RunOptions = {},
): Promise<
  | ActionOutcome
  | {
      error: string;
    }
> {
  const handler = ACTIONS[name];
  if (!handler) return { error: 'unknown_action' };
  return store.tx(async (transaction) => {
    const context = new GameContext(transaction, uid, options.now ?? Date.now(), options.random);
    const player = await context.loadSelf();
    if (!player) return { error: 'no_player' };
    if (rid && player.idem[rid])
      return {
        result: player.idem[rid],
        state: publicState(player),
        topics: [],
        users: [],
        replay: true,
      };
    player.seen = context.now;
    const result = await handler(context, args || {});
    if (rid) {
      player.idem[rid] = result;
      player.idemOrder.push(rid);
      while (player.idemOrder.length > 30) delete player.idem[player.idemOrder.shift()!];
    }
    context.markChanged(uid);
    await context.flush();
    if (Math.random() < 0.02) await prune(context);
    return {
      result,
      state: publicState(player),
      topics: [...context.topics],
      users: [...context.users],
    };
  });
}

/** The player's own state, brought up to date (energy, finished crafts, and so on). */
export async function getMe(
  store: Store,
  uid: string,
  now = Date.now(),
  random?: () => number,
): Promise<PublicState | null> {
  return store.tx(async (transaction) => {
    const context = new GameContext(transaction, uid, now, random);
    const player = await context.loadSelf();
    if (!player) return null;
    player.seen = now;
    context.markChanged(uid);
    await context.flush();
    return publicState(player);
  });
}

const TOPICS: Record<
  Topic,
  [
    string,
    {
      orderBy?: string;
      desc?: boolean;
      limit?: number;
    }?,
  ]
> = {
  players: ['pub'],
  market: ['market'],
  orders: ['orders'],
  bounties: ['bounties'],
  fams: ['families'],
  roster: ['roster'],
  turf: ['turf'],
  feed: ['feed', { orderBy: 'ts', desc: true, limit: 60 }],
  chat: ['chat', { orderBy: 'ts', desc: true, limit: 60 }],
  news: ['news', { orderBy: 'ts', desc: true, limit: 12 }],
  deaths: ['deaths', { orderBy: 'ts', desc: true, limit: 200 }],
  goldmkt: ['goldmkt'],
};

export async function getWorld(store: Store, topics?: Topic[]): Promise<Partial<World>> {
  const want = (topics && topics.length ? topics : (Object.keys(TOPICS) as Topic[])).filter(
    (t) => t in TOPICS,
  );
  return store.tx(async (transaction) => {
    const out: Record<string, unknown> = {};
    for (const t of want) {
      const [coll, opts] = TOPICS[t];
      const rows = await transaction.list(coll, opts);
      out[t] =
        t === 'feed' || t === 'chat' || t === 'news' || t === 'deaths'
          ? rows.map((r) => ({ id: r.id, ...r.doc }))
          : Object.fromEntries(rows.map((r) => [r.id, r.doc]));
    }
    return out as Partial<World>;
  });
}

async function prune(context: GameContext) {
  for (const r of await context.transaction.list<{
    ts: number;
  }>('feed', { orderBy: 'ts', limit: 40 }))
    if (r.doc.ts < context.now - 2 * DAY) await context.transaction.del('feed', r.id);
  for (const r of await context.transaction.list<{
    ts: number;
  }>('deaths', { orderBy: 'ts', limit: 40 }))
    if (r.doc.ts < context.now - 2 * DAY) await context.transaction.del('deaths', r.id);
  for (const r of await context.transaction.list<{
    ts: number;
  }>('chat', { orderBy: 'ts', limit: 40 }))
    if (r.doc.ts < context.now - 6 * HOUR) await context.transaction.del('chat', r.id);
  for (const r of await context.transaction.list<{
    ts: number;
  }>('ledger', { orderBy: 'ts', limit: 40 }))
    if (r.doc.ts < context.now - 60 * DAY) await context.transaction.del('ledger', r.id);
}
