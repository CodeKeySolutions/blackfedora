import type { CombatApproach, PlayerState } from "./types.ts";
import { guard, gv, lvl } from "./calc.ts";

export const COMBAT_APPROACHES: Record<
  CombatApproach,
  { n: string; beats: CombatApproach; tx: string }
> = {
  assault: {
    n: "Assault",
    beats: "ambush",
    tx: "Weapon focused. Counters ambush.",
  },
  ambush: {
    n: "Ambush",
    beats: "intimidation",
    tx: "Uses tools to find an opening. Counters intimidation.",
  },
  intimidation: {
    n: "Intimidation",
    beats: "assault",
    tx: "Uses charm to unnerve an opponent. Counters assault.",
  },
};
export const isApproach = (value: unknown): value is CombatApproach =>
  typeof value === "string" && Object.hasOwn(COMBAT_APPROACHES, value);

export function combatStrength(
  player: PlayerState,
  approach: CombatApproach,
  defending = false,
): number {
  const base = 25 + 5 * lvl(player);
  const equipment = defending ? guard(player) : gv(player, "weapon", "pow");
  const support =
    approach === "ambush"
      ? gv(player, "tool", "pick")
      : gv(player, "style", "chm");
  return (
    base +
    equipment * (approach === "assault" ? 1 : 0.8) +
    support * (approach === "assault" ? 0.5 : 1.2)
  );
}

export function combatMatchup(
  attacker: PlayerState,
  defender: PlayerState,
  approach: CombatApproach,
) {
  const stance = isApproach(defender.stance) ? defender.stance : "assault";
  const counter =
    COMBAT_APPROACHES[approach].beats === stance
      ? 1
      : COMBAT_APPROACHES[stance].beats === approach
        ? -1
        : 0;
  return {
    stance,
    counter,
    attack: combatStrength(attacker, approach) * (counter === 1 ? 1.15 : 1),
    defence:
      combatStrength(defender, stance, true) * (counter === -1 ? 1.15 : 1),
  };
}
