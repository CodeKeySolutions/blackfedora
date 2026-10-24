import { clock } from "../../core/clock.js";
import { MINUTE_MS } from "../../core/rules.js";
import { worldState } from "../../core/state.js";

const online = (player) => player && player.seen > clock() - 5 * MINUTE_MS;

const nameOf = (id) => (worldState.players[id] || {}).name || "Someone";

export { online };
