import type { PlayerState, Result } from '../../../../shared/src/index.ts';
import { fmtDur, ln, statusOf } from '../../../../shared/src/index.ts';
import { GameContext, no } from '../context.ts';

export const integer = (x: unknown) => Math.floor(Number(x) || 0);

export const stringArg = (x: unknown, max = 200) => String(x == null ? '' : x).slice(0, max);

export function wearEquipment(
  context: GameContext,
  player: PlayerState,
  slot: 'weapon' | 'armor' | 'style' | 'tool',
) {
  const it = player.eq[slot];
  if (!it) return;
  it.u--;
  if (it.u <= 0) {
    context.note(player, 'Your ' + ln(it.k) + ' fell apart.');
    player.eq[slot] = null;
  }
}

export function checkAvailability(context: GameContext, needFree: boolean): Result | null {
  const st = statusOf(context.state, context.now);
  if (st.jail) return no('You are in jail for ' + fmtDur(context.state.jail - context.now) + '.');
  if (needFree && st.hosp)
    return no('You are in hospital for ' + fmtDur(context.state.hosp - context.now) + '.');
  return null;
}
