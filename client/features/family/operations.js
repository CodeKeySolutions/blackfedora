import {
  operationWindow,
  operationScores,
  OPERATION_ROLES,
  OPERATION_ENERGY,
  OPERATION_MAX_ACTIONS,
  DIST,
  fmtDur,
} from "../../shared/index.js";
import { playerId, playerState, worldState } from "../../core/state.js";
import { clock } from "../../core/clock.js";
import { panel } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { escapeHtml } from "../../core/dom.js";

const scheduleTime = (time) =>
  new Date(time).toLocaleString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "short",
  });

export function renderOperations(familyId) {
  const now = clock();
  const current = operationWindow(now);
  const upcoming = current.active ? current : operationWindow(current.next);
  const mine = worldState.turf["op_" + current.start + "_" + playerId];
  const membership = Object.values(worldState.roster).find(
    (r) => r.fid === familyId && r.uid === playerId && r.st === "m",
  );
  const eligible = membership && membership.ts <= current.start - 86400000;
  const scores = Object.entries(
    operationScores(worldState.turf, current.start, current.d),
  ).sort((a, b) => b[1] - a[1]);
  const leaderboard = scores
    .map(
      ([fid, score]) =>
        "<li>" +
        escapeHtml(worldState.fams[fid]?.name || "Disbanded crew") +
        ": <strong>" +
        score +
        "</strong></li>",
    )
    .join("");
  const crew = Object.values(worldState.turf)
    .filter((d) => d.fid === familyId && d.operation?.start === current.start)
    .map(
      (d) =>
        "<li>" +
        escapeHtml(worldState.players[d.uid]?.name || "Former member") +
        " — " +
        OPERATION_ROLES[d.operation.role] +
        ": " +
        d.operation.actions +
        "/4 contributions</li>",
    )
    .join("");
  const result =
    !current.active && scores.length
      ? scores[0][1] === scores[1]?.[1]
        ? "The last operation ended in a tie; no influence was awarded."
        : escapeHtml(worldState.fams[scores[0][0]]?.name || "Disbanded crew") +
          " won the last operation with " +
          scores[0][1] +
          " points."
      : "";
  const controls = current.active
    ? Object.entries(OPERATION_ROLES)
        .map(([role, name]) =>
          buttonHtml(
            "fpush",
            name + " · " + OPERATION_ENERGY + " energy",
            { role, start: current.start },
            "sm pri",
            !eligible ||
              playerState.en < OPERATION_ENERGY ||
              (mine &&
                (mine.fid !== familyId ||
                  mine.operation.role !== role ||
                  mine.operation.actions >= OPERATION_MAX_ACTIONS)),
          ),
        )
        .join(" ")
    : "";
  return panel(
    "Family operation · " + DIST[upcoming.d].n,
    "<p>" +
      (current.active
        ? "Live now — closes in " + fmtDur(current.end - now)
        : "Next operation: " +
          scheduleTime(upcoming.start) +
          "–" +
          scheduleTime(upcoming.end)) +
      "</p>" +
      '<p class="sm">Coordinate muscle, supplies and intelligence. Each member locks one role and can contribute four times, with diminishing returns. Only your best three contributors count; each extra role adds 75% to their combined score. Maximum crew score: 150.</p>' +
      '<p class="sm">The winning family gains its score as district influence when the hour ends. Ties earn nothing. Influence halves every 36 hours and expires after 48 hours. Operations start at 00:00, 08:00 and 16:00 UTC; times above use your local clock. Members must join at least 24 hours before the start.</p>' +
      (current.active
        ? '<div class="row">' +
          controls +
          '</div><p class="sm">' +
          (mine
            ? "Your role: " +
              OPERATION_ROLES[mine.operation.role] +
              " · " +
              mine.operation.actions +
              "/4 contributions."
            : eligible
              ? "Choose a role with your crew before contributing."
              : "You are not yet eligible for this operation.") +
          "</p>"
        : "") +
      (crew
        ? '<p class="sm">Your operation crew</p><ul>' + crew + "</ul>"
        : "") +
      (result ? "<p>" + result + "</p>" : "") +
      (leaderboard
        ? '<p class="sm">' +
          (current.active
            ? "Live standings"
            : "Last operation · " + DIST[current.d].n) +
          "</p><ol>" +
          leaderboard +
          "</ol>"
        : '<p class="sm mut">No contributions in the current operation.</p>'),
  );
}
