import { runAction, register, getMe, getWorld } from '../src/game/index.ts';
import type { Store } from '../src/store/types.ts';
import type { PlayerState } from '../../shared/src/index.ts';
import { migrate } from '../src/game/ctx.ts';

export const T0 = 1_800_000_000_000;
export const HOUR = 3600_000;

export async function join(store: Store, name: string, now = T0) {
  const r = await register(store, name, now);
  if ('error' in r) throw new Error(r.error);
  return r;
}
export async function act(store: Store, uid: string, a: string, args: Record<string, any> = {}, opts: { now?: number; rnd?: () => number; rid?: string } = {}) {
  const out = await runAction(store, uid, a, args, opts.rid, { now: opts.now ?? T0 + 3 * HOUR, rnd: opts.rnd ?? (() => 0.5) });
  if ('error' in out) throw new Error('action error ' + out.error);
  return out;
}
/** Edit a player's stored state directly (test setup only). */
export async function patch(store: Store, uid: string, fn: (S: PlayerState) => void) {
  await store.tx(async tx => {
    const S = migrate(await tx.get('players', uid));
    fn(S);
    await tx.put('players', uid, S);
  });
}
export async function state(store: Store, uid: string, now = T0 + 3 * HOUR) {
  return (await getMe(store, uid, now, () => 0.5))!;
}
export { getWorld };
