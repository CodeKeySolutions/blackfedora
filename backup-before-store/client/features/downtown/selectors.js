import { playerState } from "../../core/state.js";
import { clock } from "../../core/clock.js";
import { MINUTE_MS, playerLevel } from "../../core/rules.js";

const hospitalCost = () =>
  Math.ceil((playerState.hosp - clock()) / MINUTE_MS) * (6 + playerLevel() * 2);

const bailCost = () =>
  Math.ceil((playerState.jail - clock()) / MINUTE_MS) *
  (10 + playerLevel() * 3);

export { hospitalCost, bailCost };
