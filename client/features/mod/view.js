import { renderPaymentsPanel } from "./payments.js";
import {
  isAdmin,
  isSuperadmin,
  viewState,
  worldState,
} from "../../core/state.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { escapeHtml } from "../../core/dom.js";
import { loadModOverview } from "./actions.js";
import { renderAddressPanels, renderInspector } from "./inspector.js";

const ACTION_LABELS = {
  ban: "Banned",
  unban: "Unbanned",
  mute: "Muted",
  unmute: "Unmuted",
  delchat: "Removed message from",
  rename: "Renamed",
  famrename: "Renamed family",
  addmoderator: "Made moderator",
  delmoderator: "Removed moderator",
  addadmin: "Made admin",
  resolve: "Closed report on",
  filter: "Changed",
  deladmin: "Removed admin",
  addnewsagent: "Made reporter",
  delnewsagent: "Removed reporter",
  news: "Published article",
  delnews: "Pulled article",
  clearart: "Cleared portrait of",
  clearcrest: "Cleared crest of",
  ipban: "Banned address",
  ipunban: "Lifted ban on address",
  adjust: "Changed cash of",
  takeitem: "Took items from",
  undo: "Reversed trade:",
  gold: "Changed gold of",
  purchase: "Store purchase by",
  refund: "Store refund for",
  dispute: "Chargeback opened for",
  disputelost: "Chargeback lost for",
  disputewon: "Chargeback won for",
  goldfreeze: "Froze gold of",
  goldthaw: "Unfroze gold of",
};

const when = (timestamp) =>
  new Date(timestamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const options = (entries) =>
  entries
    .sort((first, second) => first[1].localeCompare(second[1]))
    .map(
      ([id, label]) =>
        '<option value="' + escapeHtml(id) + '">' + escapeHtml(label) + "</option>",
    )
    .join("");

function renderMod() {
  const { data, loading, error } = viewState.mod;
  if (!data && !loading && !error) setTimeout(loadModOverview, 0);
  if (!data)
    return panel(
      "Mod desk",
      empty(error ? escapeHtml(error) : "Opening the files…"),
    );

  const playerOptions = Object.values(worldState.players)
    .sort((first, second) => first.name.localeCompare(second.name))
    .map((player) => '<option value="' + escapeHtml(player.name) + '"></option>')
    .join("");
  const familyOptions = options(
    Object.entries(worldState.fams).map(([id, family]) => [
      id,
      family.name + " [" + family.tag + "]",
    ]),
  );

  const actionsPanel = panel(
    "Take action",
    '<p class="mut">Every action needs a reason. It goes in the audit log.</p>' +
      '<div class="row"><input id="modreason" maxlength="200" placeholder="Reason" style="flex:1;min-width:0" aria-label="Reason"></div>' +
      '<h3>Player</h3><div class="row"><input id="modplayer" type="text" list="modplayers" placeholder="Type a player name…" autocomplete="off" aria-label="Player" style="flex:1;min-width:0"><datalist id="modplayers">' +
      playerOptions +
      "</datalist>" +
      buttonHtml("modinspect", "Inspect", {}, "pri") +
      '</div><div class="row"><input id="modhours" type="number" min="0" step="1" value="24" style="width:90px" aria-label="Hours" title="Hours. 0 bans permanently."><span class="mut">hours (0 = permanent ban)</span>' +
      (isAdmin()
        ? '<select id="modbanips" aria-label="Ban addresses too"><option value="no">Ban the account only</option><option value="yes">Also ban their addresses</option></select>'
        : "") +
      "</div>" +
      '<div class="row">' +
      buttonHtml("modban", "Ban", {}, "dng") +
      buttonHtml("modunban", "Unban") +
      buttonHtml("modmute", "Mute") +
      buttonHtml("modunmute", "Unmute") +
      (isAdmin()
        ? buttonHtml("modrole", "Make mod", { on: "1", role: "moderator" }) +
          buttonHtml("modrole", "Remove mod", { on: "0", role: "moderator" }) +
          buttonHtml("modrole", "Make reporter", { on: "1", role: "newsagent" }) +
          buttonHtml("modrole", "Remove reporter", { on: "0", role: "newsagent" })
        : "") +
      (isSuperadmin()
        ? buttonHtml("modrole", "Make admin", { on: "1", role: "admin" }) +
          buttonHtml("modrole", "Remove admin", { on: "0", role: "admin" })
        : "") +
      "</div>" +
      '<div class="row"><input id="modname" maxlength="16" placeholder="New alias" style="flex:1;min-width:0" aria-label="New alias">' +
      buttonHtml("modrename", "Rename player") +
      "</div>" +
      (familyOptions
        ? '<h3>Family</h3><div class="row"><select id="modfam" aria-label="Family" style="flex:1;min-width:0">' +
          familyOptions +
          '</select><select id="modmotto" aria-label="Motto"><option value="keep">Keep motto</option><option value="clear">Clear motto</option></select></div>' +
          '<div class="row"><input id="modfamname" maxlength="22" placeholder="New family name" style="flex:1;min-width:0" aria-label="New family name">' +
          buttonHtml("modfamrename", "Rename family") +
          buttonHtml("modclearcrest", "Clear crest", {}, "dng") +
          "</div>"
        : ""),
  );

  const sanctionsPanel = panel(
    "Active bans and mutes",
    data.sanctions.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>Player</th><th>What</th><th>Until</th><th>Reason</th><th>By</th><th></th></tr></thead><tbody>' +
            data.sanctions
              .map(
                (sanction) =>
                  "<tr><td><b>" +
                  escapeHtml(sanction.name) +
                  "</b></td><td>" +
                  (sanction.kind === "ban" ? "Ban" : "Mute") +
                  "</td><td>" +
                  (sanction.until ? when(sanction.until) : "Permanent") +
                  "</td><td>" +
                  escapeHtml(sanction.reason) +
                  "</td><td>" +
                  escapeHtml(sanction.byn) +
                  '</td><td class="r">' +
                  buttonHtml(
                    sanction.kind === "ban" ? "modunban" : "modunmute",
                    "Lift",
                    { id: sanction.uid },
                    "sm",
                  ) +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        )
      : empty("Nobody is banned or muted."),
    data.sanctions.length + " active",
  );

  const staffPanel = panel(
    "Staff",
    data.staff.length
      ? '<ul class="feed">' +
          data.staff
            .map(
              (member) =>
                "<li><b>" +
                escapeHtml(member.name) +
                '</b> <span class="mut">' +
                member.role +
                "</span></li>",
            )
            .join("") +
          "</ul>"
      : empty("No staff yet."),
  );

  const logPanel = panel(
    "Audit log",
    data.log.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>When</th><th>Who</th><th>Did</th><th>Reason</th></tr></thead><tbody>' +
            data.log
              .map(
                (entry) =>
                  '<tr><td class="mut">' +
                  when(entry.ts) +
                  "</td><td>" +
                  escapeHtml(entry.byn) +
                  "</td><td>" +
                  (ACTION_LABELS[entry.a] || escapeHtml(entry.a)) +
                  " <b>" +
                  escapeHtml(entry.tn) +
                  "</b>" +
                  (entry.detail
                    ? ' <span class="mut">(' + escapeHtml(entry.detail) + ")</span>"
                    : "") +
                  "</td><td>" +
                  escapeHtml(entry.reason) +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        )
      : empty("Nothing logged yet."),
    buttonHtml("modrefresh", "Refresh", {}, "sm"),
  );

  const reportsPanel = panel(
    "Reports",
    data.reports.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>When</th><th>Reported</th><th>By</th><th>What happened</th><th></th></tr></thead><tbody>' +
            data.reports
              .map(
                (report) =>
                  '<tr><td class="mut">' +
                  when(report.ts) +
                  "</td><td><b>" +
                  escapeHtml(report.tn) +
                  "</b>" +
                  (report.text
                    ? '<div class="sm mut">said: “' + escapeHtml(report.text) + "”</div>"
                    : "") +
                  "</td><td>" +
                  escapeHtml(report.byn) +
                  "</td><td>" +
                  escapeHtml(report.why) +
                  '</td><td class="r">' +
                  buttonHtml("modpick", "Pick", { id: report.tid }, "sm") +
                  buttonHtml("modresolve", "Close", { id: report.id }, "sm") +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        )
      : empty("No open reports."),
    data.reports.length + " open",
  );

  const filterPanel = isAdmin()
    ? panel(
        "Word filter",
        '<p class="mut">Blocked words are starred out in street talk and refused in aliases, family names, tags and mottos. Separate words with commas or spaces. Common swaps like 0 for o and $ for s are caught.</p>' +
          '<textarea id="modwords" rows="4" style="width:100%" aria-label="Blocked words">' +
          escapeHtml(data.filter.words.join(", ")) +
          "</textarea>" +
          '<div class="row"><select id="modlinks" aria-label="Links"><option value="block"' +
          (data.filter.links ? " selected" : "") +
          '>Block links in street talk</option><option value="allow"' +
          (data.filter.links ? "" : " selected") +
          ">Allow links</option></select>" +
          buttonHtml("modfilter", "Save filter", {}, "pri") +
          "</div>",
        data.filter.words.length + " words",
      )
    : "";

  return (
    reportsPanel +
    '<div class="cols">' +
    actionsPanel +
    sanctionsPanel +
    "</div>" +
    renderInspector() +
    renderPaymentsPanel(data) +
    renderAddressPanels(data) +
    logPanel +
    filterPanel +
    staffPanel
  );
}

export { renderMod };
