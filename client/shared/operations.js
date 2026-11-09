import { DIST, HOUR, HALF } from "./data.js";
const OPERATION_ROLES = {
  muscle: "Muscle",
  supplies: "Supplies",
  intel: "Intelligence"
};
const OPERATION_INTERVAL = 8 * HOUR;
const OPERATION_DURATION = HOUR;
const OPERATION_LIFETIME = 48 * HOUR;
const OPERATION_ENERGY = 10;
const OPERATION_MAX_ACTIONS = 4;
function operationWindow(now) {
  const index = Math.floor(now / OPERATION_INTERVAL);
  const start = index * OPERATION_INTERVAL;
  const districts = Object.keys(DIST);
  return {
    start,
    end: start + OPERATION_DURATION,
    next: start + OPERATION_INTERVAL,
    d: districts[index % districts.length],
    active: now < start + OPERATION_DURATION
  };
}
function operationScores(turf, start, district) {
  const crews = {};
  for (const doc of Object.values(turf)) {
    if (doc.d !== district || doc.operation?.start !== start) continue;
    (crews[doc.fid] ||= []).push(doc);
  }
  return Object.fromEntries(
    Object.entries(crews).map(([fid, docs]) => {
      const bestByRole = Object.keys(OPERATION_ROLES).map(
        (role) => docs.filter((d) => d.operation.role === role).sort((a, b) => b.operation.actions - a.operation.actions).slice(0, 3)
      ).flat();
      let best = 0;
      const score = (crew) => {
        const points = crew.reduce(
          (sum, d) => sum + 10 * Math.sqrt(Math.min(OPERATION_MAX_ACTIONS, d.operation.actions)),
          0
        );
        return points * (1 + 0.75 * (new Set(crew.map((d) => d.operation.role)).size - 1));
      };
      for (let i = 0; i < bestByRole.length; i++) {
        best = Math.max(best, score([bestByRole[i]]));
        for (let j = i + 1; j < bestByRole.length; j++) {
          best = Math.max(best, score([bestByRole[i], bestByRole[j]]));
          for (let k = j + 1; k < bestByRole.length; k++)
            best = Math.max(
              best,
              score([bestByRole[i], bestByRole[j], bestByRole[k]])
            );
        }
      }
      return [fid, Math.round(best * 100) / 100];
    })
  );
}
function operationInfluence(world, district, now) {
  const starts = new Set(
    Object.values(world.turf).filter((d) => d.d === district && d.operation).map((d) => d.operation.start)
  );
  const influence = {};
  for (const start of starts) {
    const end = start + OPERATION_DURATION;
    if (now < end || now >= end + OPERATION_LIFETIME) continue;
    const scores = Object.entries(
      operationScores(world.turf, start, district)
    ).sort((a, b) => b[1] - a[1]);
    const winner = scores[0];
    if (!winner || !world.fams[winner[0]] || winner[1] <= 0 || winner[1] === scores[1]?.[1])
      continue;
    influence[winner[0]] = (influence[winner[0]] || 0) + winner[1] * Math.pow(0.5, (now - end) / HALF);
  }
  return influence;
}
export {
  OPERATION_DURATION,
  OPERATION_ENERGY,
  OPERATION_INTERVAL,
  OPERATION_LIFETIME,
  OPERATION_MAX_ACTIONS,
  OPERATION_ROLES,
  operationInfluence,
  operationScores,
  operationWindow
};
