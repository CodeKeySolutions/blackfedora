import type { OperationRole, TurfDoc, World } from "./types.ts";
import { DIST, HOUR, HALF } from "./data.ts";

export const OPERATION_ROLES: Record<OperationRole, string> = {
  muscle: "Muscle",
  supplies: "Supplies",
  intel: "Intelligence",
};
export const OPERATION_INTERVAL = 8 * HOUR;
export const OPERATION_DURATION = HOUR;
export const OPERATION_LIFETIME = 48 * HOUR;
export const OPERATION_ENERGY = 10;
export const OPERATION_MAX_ACTIONS = 4;

/** UTC schedule is deterministic across server restarts; the district rotates every eight hours. */
export function operationWindow(now: number) {
  const index = Math.floor(now / OPERATION_INTERVAL);
  const start = index * OPERATION_INTERVAL;
  const districts = Object.keys(DIST);
  return {
    start,
    end: start + OPERATION_DURATION,
    next: start + OPERATION_INTERVAL,
    d: districts[index % districts.length],
    active: now < start + OPERATION_DURATION,
  };
}

/** Each family fields its best three contributors. Different roles multiply the crew's score. */
export function operationScores(
  turf: Record<string, TurfDoc>,
  start: number,
  district: string,
): Record<string, number> {
  const crews: Record<string, TurfDoc[]> = {};
  for (const doc of Object.values(turf)) {
    if (doc.d !== district || doc.operation?.start !== start) continue;
    (crews[doc.fid] ||= []).push(doc);
  }
  return Object.fromEntries(
    Object.entries(crews).map(([fid, docs]) => {
      // At most 3 people and 3 role options: exhaustively choose a crew so role diversity matters.
      const bestByRole = Object.keys(OPERATION_ROLES)
        .map((role) =>
          docs
            .filter((d) => d.operation!.role === role)
            .sort((a, b) => b.operation!.actions - a.operation!.actions)
            .slice(0, 3),
        )
        .flat();
      let best = 0;
      const score = (crew: TurfDoc[]) => {
        const points = crew.reduce(
          (sum, d) =>
            sum +
            10 *
              Math.sqrt(Math.min(OPERATION_MAX_ACTIONS, d.operation!.actions)),
          0,
        );
        return (
          points *
          (1 + 0.75 * (new Set(crew.map((d) => d.operation!.role)).size - 1))
        );
      };
      for (let i = 0; i < bestByRole.length; i++) {
        best = Math.max(best, score([bestByRole[i]]));
        for (let j = i + 1; j < bestByRole.length; j++) {
          best = Math.max(best, score([bestByRole[i], bestByRole[j]]));
          for (let k = j + 1; k < bestByRole.length; k++)
            best = Math.max(
              best,
              score([bestByRole[i], bestByRole[j], bestByRole[k]]),
            );
        }
      }
      return [fid, Math.round(best * 100) / 100];
    }),
  );
}

/** Only the winning crew earns influence; ties award nothing. Influence expires after 48 hours. */
export function operationInfluence(
  world: Pick<World, "turf" | "fams">,
  district: string,
  now: number,
): Record<string, number> {
  const starts = new Set(
    Object.values(world.turf)
      .filter((d) => d.d === district && d.operation)
      .map((d) => d.operation!.start),
  );
  const influence: Record<string, number> = {};
  for (const start of starts) {
    const end = start + OPERATION_DURATION;
    if (now < end || now >= end + OPERATION_LIFETIME) continue;
    const scores = Object.entries(
      operationScores(world.turf, start, district),
    ).sort((a, b) => b[1] - a[1]);
    const winner = scores[0];
    if (
      !winner ||
      !world.fams[winner[0]] ||
      winner[1] <= 0 ||
      winner[1] === scores[1]?.[1]
    )
      continue;
    influence[winner[0]] =
      (influence[winner[0]] || 0) +
      winner[1] * Math.pow(0.5, (now - end) / HALF);
  }
  return influence;
}
