import { ago, clock } from "../../core/clock.js";
import {
  playerId,
  playerState,
  viewState,
  worldState,
} from "../../core/state.js";
import { online } from "./selectors.js";
import { familyTagHtml, playerNameHtml } from "../../components/player.js";
import { escapeHtml } from "../../core/dom.js";
import { itemName, money } from "../../core/rules.js";
import { buttonHtml } from "../../components/button.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { artFigure } from "../../components/art/figure.js";
import { COMBAT_APPROACHES } from "../../shared/index.js";
import { entityPicker, playerChoices } from "../../components/entity-picker.js";

const approachOptions = (selected = "assault") =>
  Object.entries(COMBAT_APPROACHES)
    .map(
      ([id, approach]) =>
        '<option value="' +
        id +
        '"' +
        (id === selected ? " selected" : "") +
        ">" +
        approach.n +
        "</option>",
    )
    .join("");

function renderPlayers() {
  const now = clock(),
    searchQuery = viewState.playerFilter.toLowerCase(),
    players = Object.entries(worldState.players)
      .filter(
        ([id, player]) =>
          id !== playerId &&
          (!searchQuery ||
            (player.name || "").toLowerCase().includes(searchQuery)),
      )
      .sort((a, bounty) => (bounty[1].seen || 0) - (a[1].seen || 0));
  const rows = players
    .map(([id, player]) => {
      const playerStatus =
          player.hosp > now
            ? '<span class="bad">Hospital</span>'
            : player.jail > now
              ? '<span class="bad">Jail</span>'
              : '<span class="good">' +
                (online(player) ? "Online" : "Out") +
                "</span>",
        bounty = Object.values(worldState.bounties)
          .filter((bounty) => bounty.tid === id)
          .reduce((a, bounty) => a + bounty.amt, 0);
      return (
        "<tr><td>" +
        familyTagHtml(player.ft) +
        playerNameHtml(player) +
        (bounty
          ? ' <span class="stamp" style="font-size:11px">Wanted ' +
            money(bounty) +
            "</span>"
          : "") +
        '</td><td class="r num">' +
        player.lvl +
        '</td><td class="r num">' +
        money(player.cash || 0) +
        "</td><td>" +
        playerStatus +
        '</td><td class="sm mut">' +
        ago(player.seen || 0) +
        '</td><td class="r">' +
        buttonHtml(
          "selp",
          "Open",
          { id },
          "sm" + (viewState.selectedPlayerId === id ? " pri" : ""),
        ) +
        "</td></tr>"
      );
    })
    .join("");
  const selectedPlayer = worldState.players[viewState.selectedPlayerId];
  let detail = "";
  if (selectedPlayer && viewState.selectedPlayerId !== playerId) {
    const protectionTimeRemaining = Object.entries(worldState.bounties).filter(
      ([i, bounty]) => bounty.tid === viewState.selectedPlayerId,
    );
    detail = panel(
      playerNameHtml(selectedPlayer) + " " + familyTagHtml(selectedPlayer.ft),
      '<div style="float:right;margin:0 0 8px 12px">' +
        artFigure(
          "portrait",
          selectedPlayer.art,
          selectedPlayer.name,
          "",
          "sm2",
        ) +
        '</div><p class="sm mut" style="margin:0 0 8px">Level ' +
        selectedPlayer.lvl +
        " · cash on hand " +
        money(selectedPlayer.cash || 0) +
        " · " +
        (selectedPlayer.made || 0) +
        " goods crafted · " +
        (selectedPlayer.wins || 0) +
        " muggings won" +
        (selectedPlayer.bq
          ? " · best piece Q" +
            selectedPlayer.bq +
            " " +
            escapeHtml(itemName(selectedPlayer.bk))
          : "") +
        '</p><div class="row">' +
        buttonHtml("pmcompose", "Private message", { id: viewState.selectedPlayerId }, "sm") +
        '<label>Approach <select id="combat-approach">' +
        approachOptions() +
        "</select></label>" +
        buttonHtml(
          "mug",
          "Mug · 10 energy",
          { id: viewState.selectedPlayerId },
          "dng",
        ) +
        '<label>Bounty $ <input id="bamt" type="number" min="500" value="500"></label>' +
        buttonHtml(
          "bounty",
          "Post bounty",
          { id: viewState.selectedPlayerId },
          "",
        ) +
        buttonHtml(
          "reportplayer",
          "Report",
          { id: viewState.selectedPlayerId },
          "sm",
        ) +
        (((playerState && playerState.ign) || []).includes(
          viewState.selectedPlayerId,
        )
          ? buttonHtml(
              "ignore",
              "Unignore",
              { id: viewState.selectedPlayerId, on: "0" },
              "sm",
            )
          : buttonHtml(
              "ignore",
              "Ignore / block messages",
              { id: viewState.selectedPlayerId, on: "1" },
              "sm",
            )) +
        '</div><p class="sm mut" style="margin:8px 0 0">A mug takes up to a third of the cash they carry. Cash in the Vault is safe. Winners also collect any bounties. New arrivals get two hours of peace.</p>' +
        (protectionTimeRemaining.length
          ? '<div class="sm" style="margin-top:8px">Open bounties: ' +
            protectionTimeRemaining
              .map(
                ([i, bounty]) =>
                  money(bounty.amt) +
                  " from " +
                  escapeHtml(bounty.pn) +
                  (bounty.pid === playerId
                    ? " " + buttonHtml("uncbounty", "Withdraw", { id: i }, "sm")
                    : ""),
              )
              .join(" · ") +
            "</div>"
          : ""),
    );
  }
  const wanted = Object.entries(worldState.bounties)
    .sort((a, bounty) => bounty[1].amt - a[1].amt)
    .slice(0, 10);
  return (
    panel(
      "Combat tactics",
      '<p class="sm">Assault counters ambush; ambush counters intimidation; intimidation counters assault. A counter grants 15% strength. Assault favours weapons and armour, ambush uses tools, and intimidation uses charm. Rolls vary by 10%.</p>' +
        '<div class="row"><label>Your defensive stance <select id="combat-stance">' +
        approachOptions(playerState?.stance) +
        "</select></label>" +
        buttonHtml("stance", "Save stance", {}, "sm pri") +
        '</div><p class="sm mut">Your stance is private until a fight reveals it. Read combat reports in your activity log to plan your next attack.</p>',
    ) +
    panel(
      "Players",
      '<div class="row" style="margin-bottom:8px">' +
        entityPicker("pf", "Search players", playerChoices(), "", viewState.playerFilter) +
        '</div>' +
        (rows
          ? tableWrapper(
              '<table class="tbl"><thead><tr><th>Name</th><th class="r">Lvl</th><th class="r">Cash</th><th>Status</th><th>Seen</th><th></th></tr></thead><tbody>' +
                rows +
                "</tbody></table>",
            )
          : empty(
              "Nobody else is in town yet. Share this page and let them in.",
            )),
    ) +
    detail +
    panel(
      "Most wanted",
      wanted.length
        ? tableWrapper(
            '<table class="tbl"><tbody>' +
              wanted
                .map(
                  ([i, bounty]) =>
                    "<tr><td><b>" +
                    escapeHtml(bounty.tn) +
                    '</b></td><td class="r num">' +
                    money(bounty.amt) +
                    '</td><td class="sm mut">from ' +
                    escapeHtml(bounty.pn) +
                    '</td><td class="sm mut">' +
                    ago(bounty.ts) +
                    "</td></tr>",
                )
                .join("") +
              "</tbody></table>",
          )
        : empty("No bounties posted."),
    )
  );
}

export { renderPlayers };
