import type { PlayerState } from '../../../shared/src/index.ts';
import { blockedName, filterSettings } from '../filter.ts';
import type { Tx } from '../store/types.ts';
import { GameContext, giveStarter, newState } from './context.ts';

export type PublicState = Omit<PlayerState, 'idem' | 'idemOrder'>;

export const publicState = (player: PlayerState): PublicState => {
  const { idem: _i, idemOrder: _o, ...rest } = player;
  return rest;
};

const NAME_RE = /^[A-Za-z0-9 _'\-]{3,16}$/;

/** Creates player state inside the caller's transaction. */
export async function createPlayer(
  transaction: Tx,
  name: string,
  now = Date.now(),
): Promise<
  | {
      uid: string;
    }
  | {
      error: string;
    }
> {
  name = String(name || '').trim();
  if (!NAME_RE.test(name)) return { error: 'Pick an alias of 3 to 16 letters, numbers or spaces.' };
  const key = name.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (blockedName(name, await filterSettings(transaction)))
    return { error: 'Pick a different alias.' };
  if (await transaction.get('names', key, { lock: true }))
    return { error: 'Somebody already uses that alias.' };
  const uid = 'p_' + transaction.newId();
  await transaction.put('names', key, { o: uid, n: name, ts: now });
  const context = new GameContext(transaction, uid, now);
  const player = newState(name, now);
  giveStarter(player, now);
  context.adopt(uid, player);
  await context.flush();
  return { uid };
}
