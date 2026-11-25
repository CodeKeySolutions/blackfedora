import { clock } from "../core/clock.js";
import { playerId, playerState, worldState } from "../core/state.js";
import { money, MINUTE_MS, playerLevel } from "../core/rules.js";
import { playerNameHtml, familyTagHtml } from "./player.js";
import { buttonHtml } from "./button.js";
import { empty, panel, tableWrapper } from "./layout.js";
import { until } from "./time.js";
import { icon } from "./art/icons.js";

function careRoster(kind) {
  const hospital = kind === "hospital",
    field = hospital ? "hosp" : "jail",
    now = clock();
  const players = { ...worldState.players };
  if (playerState)
    players[playerId] = {
      ...players[playerId],
      ...playerState,
      lvl: playerLevel(),
    };
  const patients = Object.entries(players)
    .filter(([, player]) => player[field] > now)
    .sort((a, b) => a[1][field] - b[1][field]);
  const rows = patients
    .map(([id, player]) => {
      const cost =
        Math.ceil((player[field] - now) / MINUTE_MS) *
        (hospital ? 6 + player.lvl * 2 : 10 + player.lvl * 3);
      return (
        "<tr><td>" +
        familyTagHtml(player.ft) +
        playerNameHtml(player) +
        (id === playerId ? ' <span class="sm mut">(you)</span>' : "") +
        '</td><td class="r num">' +
        player.lvl +
        "</td><td>" +
        until(player[field]) +
        '</td><td class="r num">' +
        money(cost) +
        '</td><td class="r">' +
        buttonHtml(
          hospital ? "hospital:treat" : "prison:bail",
          hospital ? "Treat &amp; discharge" : "Post bail",
          { id },
          "pri sm",
          !playerState || playerState.cash < cost,
        ) +
        "</td></tr>"
      );
    })
    .join("");
  return panel(
    hospital ? "Hospital"+ icon("hospital") : "Prison "+ icon("prison"),
    '<p class="sm mut">' +
      (hospital
        ? "Pay for your own treatment or help another patient. Treatment ends hospital time and restores life to at least half."
        : "Pay your own bail or release another prisoner. Bail ends jail time; hospital treatment is separate.") +
      " Payments come from your pocket cash. Prices depend on remaining time and player level.</p>" +
      // '<p class="num">Your cash: ' +
      // money(playerState?.cash || 0) +
      // "</p>" +
      (rows
        ? tableWrapper(
            '<table class="tbl"><thead><tr><th>Player</th><th class="r">Level</th><th>Time remaining</th><th class="r">Cost</th><th>Action</th></tr></thead><tbody>' +
              rows +
              "</tbody></table>",
          )
        : empty(
            hospital
              ? "Nobody is currently in hospital."
              : "Nobody is currently in prison.",
          )),
  );
}

export { careRoster };
