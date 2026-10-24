import { worldState } from "../../core/state.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { familyTagHtml } from "../../components/player.js";
import { escapeHtml } from "../../core/dom.js";
import { districts, money, turfOwner } from "../../core/rules.js";
import { clock } from "../../core/clock.js";

function renderRanks() {
  const players = Object.entries(worldState.players).map(([id, player]) =>
      Object.assign({ id }, player),
    ),
    leaderboard = (statKey, formatValue, limit) => {
      const rankedPlayers = players
        .filter((player) => (player[statKey] || 0) > 0)
        .sort(
          (firstPlayer, secondPlayer) =>
            secondPlayer[statKey] - firstPlayer[statKey],
        )
        .slice(0, limit || 8);
      return rankedPlayers.length
        ? tableWrapper(
            '<table class="tbl"><tbody>' +
              rankedPlayers
                .map(
                  (player, rankIndex) =>
                    '<tr><td class="num mut">' +
                    (rankIndex + 1) +
                    "</td><td>" +
                    familyTagHtml(player.ft) +
                    "<b>" +
                    escapeHtml(player.name) +
                    '</b></td><td class="r num">' +
                    formatValue(player) +
                    "</td></tr>",
                )
                .join("") +
              "</tbody></table>",
          )
        : empty("No entries yet.");
    };
  const familyRankings = Object.entries(worldState.fams)
    .map(([id, family]) => ({
      f: family,
      n: Object.values(worldState.roster).filter(
        (membership) => membership.fid === id && membership.st === "m",
      ).length,
      h: Object.keys(districts).filter((districtId) => {
        const turfLeader = turfOwner(districtId, clock());
        return turfLeader && turfLeader.fid === id;
      }).length,
    }))
    .sort((rankedPlayers, b) => b.h - rankedPlayers.h || b.n - rankedPlayers.n);
  return (
    '<div class="cols">' +
    panel(
      "Richest",
      leaderboard("nw", (player) => money(player.nw)),
    ) +
    panel(
      "Master craftsmen",
      leaderboard(
        "made",
        (player) =>
          player.made + " made" + (player.bq ? " · best Q" + player.bq : ""),
      ),
    ) +
    panel(
      "Best traders",
      leaderboard("sold", (player) => player.sold + " sold"),
    ) +
    panel(
      "Most feared",
      leaderboard("wins", (player) => player.wins + " wins"),
    ) +
    "</div>" +
    panel(
      "Families",
      familyRankings.length
        ? tableWrapper(
            '<table class="tbl"><thead><tr><th>Family</th><th class="r">Members</th><th class="r">Districts</th></tr></thead><tbody>' +
              familyRankings
                .map(
                  (familyRank) =>
                    "<tr><td>" +
                    familyTagHtml(familyRank.f.tag) +
                    "<b>" +
                    escapeHtml(familyRank.f.name) +
                    '</b></td><td class="r num">' +
                    familyRank.n +
                    '</td><td class="r num">' +
                    familyRank.h +
                    "</td></tr>",
                )
                .join("") +
              "</tbody></table>",
          )
        : empty("No families yet."),
    )
  );
}

export { renderRanks };
