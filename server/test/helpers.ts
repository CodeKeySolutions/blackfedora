import { randomBytes } from 'node:crypto';
import { tokenHash } from '../src/auth.ts';
import { createPlayer } from '../src/game/players.ts';
import { runAction, getMe, getWorld } from '../src/game/index.ts';
import type { Store } from '../src/store/types.ts';
import type { PlayerState } from '../../shared/src/index.ts';
import { migrate } from '../src/game/context.ts';

export const T0 = 1_800_000_000_000;
export const HOUR = 3600_000;

export async function join(store: Store, name: string, now = T0) {
  const r = await createLegacyPlayer(store, name, now);
  if ('error' in r) throw new Error(r.error);
  return r;
}
export async function act(
  store: Store,
  uid: string,
  a: string,
  args: Record<string, any> = {},
  opts: { now?: number; random?: () => number; rid?: string } = {},
) {
  const out = await runAction(store, uid, a, args, opts.rid, {
    now: opts.now ?? T0 + 3 * HOUR,
    random: opts.random ?? (() => 0.5),
  });
  if ('error' in out) throw new Error('action error ' + out.error);
  return out;
}
/** Edit a player's stored state directly (test setup only). */
export async function patch(store: Store, uid: string, fn: (S: PlayerState) => void) {
  await store.tx(async (tx) => {
    const S = migrate(await tx.get('players', uid));
    fn(S);
    await tx.put('players', uid, S);
  });
}
export async function state(store: Store, uid: string, now = T0 + 3 * HOUR) {
  return (await getMe(store, uid, now, () => 0.5))!;
}
export { getWorld };

/** Legacy token accounts: retained for existing players and game test fixtures, never exposed by registration HTTP. */
export async function createLegacyPlayer(
  store: Store,
  name: string,
  now = Date.now(),
): Promise<
  | {
      uid: string;
      token: string;
    }
  | {
      error: string;
    }
> {
  return store.tx(async (transaction) => {
    const r = await createPlayer(transaction, name, now);
    if ('error' in r) return r;
    const token = randomBytes(24).toString('hex');
    await transaction.put('auth', tokenHash(token), { uid: r.uid });
    return { uid: r.uid, token };
  });
}
