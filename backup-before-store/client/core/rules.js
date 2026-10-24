import * as sharedRules from "../shared/index.js";
import { playerState, worldState } from "./state.js";

const {
  RAW: rawMaterials,
  TR: trades,
  REC: recipes,
  USE: consumables,
  CD,
  SLOTS: equipmentSlots,
  DIST: districts,
  CRIMES: crimes,
  SEC: SECOND_MS,
  MIN: MINUTE_MS,
  HOUR,
  DAY,
  MAXEN: MAX_ENERGY,
  MAXNE: MAX_NERVE,
  FEE,
  TURF_MIN: MIN_TURF_POINTS,
  HALF,
} = sharedRules;

const {
  clamp,
  qm,
  money,
  slug,
  ln: itemName,
  vOf,
  skey: itemStackKey,
  label,
  fmtDur: formatDuration,
  xpFor: experienceForLevel,
  decayed,
  condOf,
  pawnPrice,
  worth,
  info,
} = sharedRules;

const playerLevel = () => sharedRules.lvl(playerState);

const maxHealth = () => sharedRules.maxHp(playerState);

const skillLevel = (tradeId) => sharedRules.skLvl(playerState, tradeId);

const statusOf = (now) => sharedRules.statusOf(playerState, now);

const gv = (slot, key) => sharedRules.gv(playerState, slot, key);

const guard = () => sharedRules.guard(playerState);

const netWorth = () => sharedRules.netWorth(playerState);

const count = (itemKind) => sharedRules.count(playerState, itemKind);

const regeneratePlayer = (now) => sharedRules.regenScalars(playerState, now);

const turfScores = (districtId, now) =>
  sharedRules.turfScores(worldState, districtId, now);

const turfOwner = (districtId, now) =>
  sharedRules.turfOwner(worldState, districtId, now);

export {
  statusOf,
  playerLevel,
  clamp,
  money,
  MAX_ENERGY,
  MAX_NERVE,
  maxHealth,
  regeneratePlayer,
  formatDuration,
  itemName,
  recipes,
  MINUTE_MS,
  districts,
  turfOwner,
  turfScores,
  experienceForLevel,
  rawMaterials,
  netWorth,
  info,
  itemStackKey,
  equipmentSlots,
  label,
  pawnPrice,
  worth,
  consumables,
  MIN_TURF_POINTS,
  crimes,
  count,
  SECOND_MS,
  trades,
  skillLevel,
};
