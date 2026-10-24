import { clock } from "../../core/clock.js";
import {
  MIN_TURF_POINTS,
  count,
  crimes,
  districts,
  itemName,
  statusOf,
  turfOwner,
  turfScores,
} from "../../core/rules.js";
import { playerState, worldState } from "../../core/state.js";
import { photo } from "../../components/art/photo.js";
import { escapeHtml } from "../../core/dom.js";
import { familyTagHtml } from "../../components/player.js";
import { currentFamilyId } from "../family/selectors.js";
import { crimeBlock, crimeProbability } from "./selectors.js";
import { buttonHtml } from "../../components/button.js";
import { panel, tableWrapper } from "../../components/layout.js";

function renderStreets() {
  const now = clock(),
    district = districts[playerState.dist],
    playerStatus = statusOf(now);
  const cards = Object.entries(districts)
    .map(([id, district]) => {
      const turfLeader = turfOwner(id, now),
        family = turfLeader && worldState.fams[turfLeader.fid];
      return (
        '<button class="dcard ' +
        (id === playerState.dist ? "on" : "") +
        '" data-a="dist" data-id="' +
        id +
        '">' +
        photo(id, "thumb nocap") +
        "<b>" +
        district.n +
        '</b><span class="sm mut">' +
        district.drops.map((x) => escapeHtml(itemName(x[0]))).join(", ") +
        '</span><span class="sm">' +
        (family
          ? "Run by " + familyTagHtml(family.tag) + escapeHtml(family.name)
          : '<span class="mut">No one runs it</span>') +
        "</span></button>"
      );
    })
    .join("");
  const turfLeader = turfOwner(playerState.dist, now),
    controllingFamily = turfLeader && worldState.fams[turfLeader.fid],
    ownFamilyId = currentFamilyId(),
    districtScores = turfScores(playerState.dist, now),
    top = Object.entries(districtScores)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(
        ([family, successPercent]) =>
          familyTagHtml(worldState.fams[family].tag) +
          Math.round(successPercent),
      )
      .join("  ");
  const turfNote = controllingFamily
    ? ownFamilyId &&
      controllingFamily.tag === (worldState.fams[ownFamilyId] || {}).tag
      ? '<span class="good">Your family runs this district: +10% cash, +5% odds.</span>'
      : "Run by " +
        escapeHtml(controllingFamily.name) +
        ". Outsiders pay 8% street tax."
    : "Unclaimed. A family needs " + MIN_TURF_POINTS + " points to take it.";
  const rows = crimes
    .map((crime) => {
      const blockedReason = crimeBlock(crime),
        successPercent = Math.round(
          crimeProbability(crime, playerState.dist, now) * 100,
        ),
        payout = crime.need
          ? "$" + crime.cash[0] + "+ goods"
          : "$" +
            crime.cash[0].toLocaleString() +
            "–" +
            crime.cash[1].toLocaleString();
      const need = [
        crime.need
          ? Object.entries(crime.need)
              .map(
                ([itemKind, quantity]) =>
                  '<span class="' +
                  (count(itemKind) >= quantity ? "" : "bad") +
                  '">' +
                  quantity +
                  "× " +
                  escapeHtml(itemName(itemKind)) +
                  " (" +
                  count(itemKind) +
                  ")</span>",
              )
              .join(", ")
          : "",
        crime.gear ? "weapon power " + crime.gear.weapon + "+ " : "",
        crime.tool ? "lockpick" : "",
      ]
        .filter(Boolean)
        .join(", ");
      return (
        "<tr><td><b>" +
        escapeHtml(crime.n) +
        '</b><div class="sm mut">' +
        (crime.tx || "") +
        (crime.lvl > 1 ? " Level " + crime.lvl + "+." : "") +
        '</div></td><td class="num">' +
        crime.ne +
        '</td><td class="num">' +
        successPercent +
        '%</td><td class="num">' +
        payout +
        '</td><td class="sm">' +
        (need || '<span class="mut">none</span>') +
        '</td><td class="r">' +
        buttonHtml(
          "crime",
          "Pull it",
          { id: crime.id },
          "sm pri",
          !!blockedReason ||
            playerStatus.jail ||
            playerStatus.hosp ||
            playerState.ne < crime.ne,
        ) +
        "</td></tr>"
      );
    })
    .join("");
  return (
    panel("Districts", '<div class="dgrid">' + cards + "</div>") +
    panel(
      "Work " + district.n,
      '<div class="split"><div>' +
        photo(playerState.dist, "big") +
        '</div><div><p style="margin:0 0 8px">' +
        escapeHtml(district.tx) +
        " Drops: " +
        district.drops
          .map(
            (x) =>
              escapeHtml(itemName(x[0])) +
              ' <span class="mut num">' +
              x[1] +
              "%</span>",
          )
          .join(", ") +
        '.</p><div class="row">' +
        buttonHtml(
          "hustle",
          "Work the district · 5 energy",
          {},
          "pri",
          playerStatus.jail || playerState.en < 5,
        ) +
        '<span class="sm">' +
        turfNote +
        "</span></div>" +
        (top
          ? '<div class="sm mut num" style="margin-top:6px">Turf points here: ' +
            top +
            "</div>"
          : "") +
        "</div></div>",
      "Energy " + Math.floor(playerState.en),
    ) +
    panel(
      "Jobs",
      '<p class="sm mut" style="margin:0 0 8px">Each job costs nerve. Failure means jail or injury, and heat (' +
        Math.round(playerState.heat) +
        ") lowers your odds. Odds shown include your gear and this district.</p>" +
        tableWrapper(
          '<table class="tbl"><thead><tr><th>Job</th><th>Nerve</th><th>Odds</th><th>Pays</th><th>Needs</th><th></th></tr></thead><tbody>' +
            rows +
            "</tbody></table>",
        ),
      "Nerve " + Math.floor(playerState.ne),
    )
  );
}

export { renderStreets };
