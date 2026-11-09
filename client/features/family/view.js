import { currentFamilyId } from "./selectors.js";
import { ago, clock } from "../../core/clock.js";
import { playerId, playerState, worldState } from "../../core/state.js";
import {
  districts,
  money,
  playerLevel,
  turfOwner,
  turfScores,
} from "../../core/rules.js";
import { escapeHtml } from "../../core/dom.js";
import { buttonHtml } from "../../components/button.js";
import { familyTagHtml } from "../../components/player.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { artFigure } from "../../components/art/figure.js";
import { studio } from "../art/view.js";
import { renderOperations } from "./operations.js";

function renderFamily() {
  const familyId = currentFamilyId(),
    now = clock();
  if (familyId) {
    const family = worldState.fams[familyId],
      members = Object.entries(worldState.roster).filter(
        ([i, membership]) =>
          membership.fid === familyId && membership.st === "m",
      ),
      pendingApplications = Object.entries(worldState.roster).filter(
        ([i, membership]) =>
          membership.fid === familyId && membership.st === "p",
      ),
      isDon = family.don === playerId;
    const controlledDistricts = Object.keys(districts).filter((districtId) => {
      const turfLeader = turfOwner(districtId, now);
      return turfLeader && turfLeader.fid === familyId;
    });
    const roster = members
      .sort(
        (a, b) =>
          ({ don: 0, cap: 1, sol: 2 })[a[1].role] -
            { don: 0, cap: 1, sol: 2 }[b[1].role] || a[1].ts - b[1].ts,
      )
      .map(([i, membership]) => {
        const player = worldState.players[membership.uid] || {};
        return (
          "<tr><td><b>" +
          escapeHtml(membership.n) +
          "</b></td><td>" +
          ({ don: "Don", cap: "Capo", sol: "Soldier" }[membership.role] ||
            "Soldier") +
          '</td><td class="r num">' +
          (player.lvl || "?") +
          '</td><td class="sm mut">' +
          (player.seen ? ago(player.seen) : "") +
          '</td><td class="r">' +
          (isDon && membership.uid !== playerId
            ? '<div class="row" style="justify-content:flex-end">' +
              buttonHtml("fhand", "Hand over", { id: i }, "sm") +
              buttonHtml("fkick", "Remove", { id: i }, "sm dng") +
              "</div>"
            : membership.uid === playerId && membership.role !== "don"
              ? buttonHtml("fkick", "Leave", { id: i }, "sm dng")
              : "") +
          "</td></tr>"
        );
      })
      .join("");
    const territoryRows = Object.entries(districts)
      .map(([districtId, D]) => {
        const districtScores = turfScores(districtId, now),
          mine = Math.round(districtScores[familyId] || 0),
          turfLeader = turfOwner(districtId, now),
          controllingFamily = turfLeader && worldState.fams[turfLeader.fid];
        return (
          "<tr><td>" +
          D.n +
          '</td><td class="r num">' +
          mine +
          "</td><td>" +
          (controllingFamily
            ? turfLeader.fid === familyId
              ? '<span class="good">Yours</span>'
              : familyTagHtml(controllingFamily.tag) +
                escapeHtml(controllingFamily.name)
            : '<span class="mut">Open</span>') +
          "</td></tr>"
        );
      })
      .join("");
    const tributeCollected = Object.values(worldState.trib)
      .filter((tribute) => tribute.fid === familyId && tribute.uid !== playerId)
      .reduce((a, tribute) => a + tribute.paid, 0);
    return (
      panel(
        escapeHtml(family.name) + " " + familyTagHtml(family.tag),
        '<div style="float:right;margin:0 0 8px 12px">' +
          artFigure("crest", family.crest, family.name, "", "sm2") +
          '</div><p style="margin:0 0 8px">' +
          (family.motto
            ? "“" + escapeHtml(family.motto) + "”"
            : '<span class="mut">No motto.</span>') +
          '</p><div class="sm mut num">Don ' +
          escapeHtml(family.dn) +
          " · " +
          members.length +
          " members · " +
          controlledDistricts.length +
          " of 6 districts" +
          (isDon
            ? " · tribute collected to date " + money(tributeCollected)
            : "") +
          "</div>" +
          (isDon
            ? '<div class="row" style="margin-top:10px"><input id="fm" maxlength="80" placeholder="Set a motto" aria-label="Motto">' +
              buttonHtml("fmotto", "Save motto", {}, "sm") +
              (members.length === 1
                ? buttonHtml("fdis", "Disband", {}, "sm dng")
                : "") +
              "</div>"
            : ""),
      ) +
      renderOperations(familyId) +
      (isDon ? panel("Crest studio", studio("crest")) : "") +
      (isDon && pendingApplications.length
        ? panel(
            "Applications",
            tableWrapper(
              '<table class="tbl"><tbody>' +
                pendingApplications
                  .map(
                    ([i, membership]) =>
                      "<tr><td><b>" +
                      escapeHtml(membership.n) +
                      '</b> <span class="sm mut">level ' +
                      ((worldState.players[membership.uid] || {}).lvl || "?") +
                      '</span></td><td class="r"><div class="row" style="justify-content:flex-end">' +
                      buttonHtml("fok", "Accept", { id: i }, "sm pri") +
                      buttonHtml("fkick", "Decline", { id: i }, "sm") +
                      "</div></td></tr>",
                  )
                  .join("") +
                "</tbody></table>",
            ),
          )
        : "") +
      '<div class="cols">' +
      panel(
        "Roster",
        tableWrapper(
          '<table class="tbl"><thead><tr><th>Name</th><th>Rank</th><th class="r">Lvl</th><th>Seen</th><th></th></tr></thead><tbody>' +
            roster +
            "</tbody></table>",
        ),
      ) +
      panel(
        "Territory",
        tableWrapper(
          '<table class="tbl"><thead><tr><th>District</th><th class="r">Your points</th><th>Held by</th></tr></thead><tbody>' +
            territoryRows +
            "</tbody></table>",
        ) +
          '<p class="sm mut" style="margin:8px 0 0">Points come from work and jobs done by members in a district, and halve every 36 hours. The Don collects the street tax outsiders pay.</p>',
      ) +
      "</div>"
    );
  }
  const list = Object.entries(worldState.fams)
    .map(([id, family]) => {
      const memberCount = Object.values(worldState.roster).filter(
          (membership) => membership.fid === id && membership.st === "m",
        ).length,
        mine = worldState.roster[id + "_" + playerId],
        controlledDistricts = Object.keys(districts).filter((districtId) => {
          const turfLeader = turfOwner(districtId, now);
          return turfLeader && turfLeader.fid === id;
        }).length;
      return (
        "<tr><td>" +
        familyTagHtml(family.tag) +
        "<b>" +
        escapeHtml(family.name) +
        '</b><div class="sm mut">' +
        escapeHtml(family.motto || "") +
        "</div></td><td>" +
        escapeHtml(family.dn) +
        '</td><td class="r num">' +
        memberCount +
        '</td><td class="r num">' +
        controlledDistricts +
        '</td><td class="r">' +
        (mine && mine.st === "p"
          ? '<span class="mut sm">Pending</span>'
          : buttonHtml("fapply", "Apply", { id }, "sm pri")) +
        "</td></tr>"
      );
    })
    .join("");
  return (
    panel(
      "Join a family",
      list
        ? tableWrapper(
            '<table class="tbl"><thead><tr><th>Family</th><th>Don</th><th class="r">Members</th><th class="r">Turf</th><th></th></tr></thead><tbody>' +
              list +
              "</tbody></table>",
          )
        : empty("No families yet. Found the first one."),
    ) +
    panel(
      "Found a family",
      '<p class="sm mut" style="margin:0 0 8px">$5,000 and level 3. The Don approves members and collects street tax from every district the family runs. ' +
        (playerLevel() < 3
          ? '<span class="bad">You are level ' + playerLevel() + ".</span>"
          : "") +
        '</p><div class="row"><input id="fn" maxlength="22" placeholder="Family name" aria-label="Family name"><input id="ft" maxlength="4" placeholder="TAG" style="width:80px" aria-label="Tag">' +
        buttonHtml(
          "fnew",
          "Found it",
          {},
          "pri",
          playerLevel() < 3 || playerState.cash < 5000,
        ) +
        "</div>",
    )
  );
}

export { renderFamily };
