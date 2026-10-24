import type { Item } from '../../../shared/src/index.ts';
import type { Ctx } from './ctx.ts';

/**
 * Trade history: every time cash or goods move between two players, one entry is written to the `ledger`
 * collection. Staff read it in the player inspector and can reverse an entry (see moderation.ts).
 */
export interface Move {
  from: string; fn: string; to: string; tn: string;
  /** Cash that left `from` and cash that reached `to` (they differ when a fee was taken). */
  paid?: number; got?: number;
  item?: Item;
  /** Gold that moved from `from` to `to` (gold market sales). */
  gold?: number;
}
export interface LedgerEntry {
  k: 'buy' | 'fill' | 'send' | 'mug' | 'bounty' | 'undo' | 'gold';
  x: string;
  moves: Move[];
  /** Both sides' ids, so the inspector can list a player's entries with a simple where. */
  a: string; b: string;
  ts: number;
  undone?: { by: string; byn: string; ts: number; note: string };
}

export async function recordTrade(c: Ctx, k: LedgerEntry['k'], x: string, moves: Move[]): Promise<string> {
  const id = c.tx.newId(), parties = [...new Set(moves.flatMap(m => [m.from, m.to]))];
  await c.tx.put('ledger', id, { k, x, moves, a: parties[0] || '', b: parties[1] || parties[0] || '', ts: c.now } satisfies LedgerEntry);
  return id;
}
