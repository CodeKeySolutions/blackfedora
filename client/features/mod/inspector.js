import { isAdmin, viewState } from "../../core/state.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { escapeHtml } from "../../core/dom.js";
import { itemName, money } from "../../core/rules.js";
import { purchaseTable } from "./payments.js";

const when = (timestamp) =>
  timestamp
    ? new Date(timestamp).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "never";

const table = (head, rows) =>
  tableWrapper(
    '<table class="tbl"><thead><tr>' +
      head.map((cell) => "<th>" + cell + "</th>").join("") +
      "</tr></thead><tbody>" +
      rows.join("") +
      "</tbody></table>",
  );

const moveText = (move) =>
  escapeHtml(move.fn) +
  " → " +
  escapeHtml(move.tn) +
  ": " +
  (move.gold
    ? move.gold + " gold"
    : move.item
    ? move.item.n + "× " + escapeHtml(itemName(move.item.k)) + (move.item.q ? " Q" + move.item.q : "")
    : money(move.got || 0) + (move.paid && move.paid !== move.got ? " (paid " + money(move.paid) + ")" : ""));

/** The staff view of one player: account, money, goods, trades, shared addresses and record. */
function renderInspector() {
  const player = viewState.mod.inspect;
  if (!player) return "";
  const ban = player.sanctions.ban, mute = player.sanctions.mute;
  const summary =
    '<p class="sm">' +
    (player.account
      ? "Account <b>" + escapeHtml(player.account.username) + "</b>" +
        (player.account.roles.length ? " (" + escapeHtml(player.account.roles.join(", ")) + ")" : "") +
        " · last login " + escapeHtml(player.account.lastLogin ? when(Date.parse(player.account.lastLogin)) : "never") + " · "
      : "Old browser-key player (no account) · ") +
    "level " + player.level +
    (player.family ? " · family [" + escapeHtml(player.family) + "]" : "") +
    " · joined " + when(player.created) + " · seen " + when(player.seen) +
    "</p><p>Cash <b>" + money(player.cash) + "</b> · vault <b>" + money(player.bank) + "</b> · net worth " + money(player.netWorth) +
    (ban ? ' · <span class="bad">banned</span>' : "") +
    (mute ? ' · <span class="bad">muted</span>' : "") +
    "</p>" +
    '<div class="row"><input id="modcash" type="number" placeholder="Cash, e.g. -5000" style="width:170px" aria-label="Cash change">' +
    buttonHtml("modadjust", isAdmin() ? "Give or take cash" : "Take cash", { id: player.uid }) +
    (player.hasPortrait ? buttonHtml("modclearart", "Clear portrait", { id: player.uid }, "dng") : "") +
    "</div>" +
    (isAdmin()
      ? '<div class="row"><input id="modgoldamt" type="number" placeholder="Gold, e.g. 100" style="width:170px" aria-label="Gold change">' +
        buttonHtml("modgold", "Give or take gold", { id: player.uid }) +
        "</div>"
      : "");

  const store =
    "<p>Gold <b>" + player.gold + "</b>" +
    (player.goldFrozen ? ' · <span class="bad">gold frozen: ' + escapeHtml(player.goldFrozen.why) + "</span>" : "") +
    (player.perks.length ? " · owns " + escapeHtml(player.perks.join(", ")) : "") +
    "</p>" +
    '<div class="row">' +
    buttonHtml("modgoldfreeze", player.goldFrozen ? "Unfreeze gold" : "Freeze gold", { id: player.uid, on: player.goldFrozen ? "0" : "1" }, player.goldFrozen ? "sm" : "sm dng") +
    '<span class="sm mut">Frozen players cannot sell gold or buy more.</span></div>' +
    (player.purchases.length
      ? purchaseTable(player.purchases, false)
      : '<p class="mut">No store purchases.</p>') +
    (player.goldLog.length
      ? '<p><b>Gold history:</b></p><ul class="feed">' +
        player.goldLog.map((entry) => "<li>" + when(entry.ts) + " · " + (entry.d > 0 ? "+" : "") + entry.d +
          " (balance " + entry.bal + ") · " + escapeHtml(entry.why) + "</li>").join("") + "</ul>"
      : "");

  const goods = player.inv.length
    ? table(
        ["Item", "Qty", "Maker", ""],
        player.inv.map(
          (item) =>
            "<tr><td>" + escapeHtml(itemName(item.k)) + (item.q ? " Q" + item.q : "") +
            '</td><td class="num">' + item.n +
            "</td><td>" + escapeHtml(item.mn || "") +
            '</td><td class="r">' +
            buttonHtml("modtakeitem", "Take", { uid: player.uid, key: item.key, n: item.n }, "sm") +
            "</td></tr>",
        ),
      )
    : empty("Nothing in their stash.");

  const trades = player.ledger.length
    ? table(
        ["When", "What", "Moves", ""],
        player.ledger.map(
          (entry) =>
            '<tr><td class="mut">' + when(entry.ts) +
            "</td><td>" + escapeHtml(entry.x) +
            '</td><td class="sm">' + entry.moves.map(moveText).join("<br>") +
            '</td><td class="r">' +
            (entry.undone
              ? '<span class="sm mut">reversed ' + escapeHtml(entry.undone.note) + " by " + escapeHtml(entry.undone.byn) + "</span>"
              : buttonHtml("modundo", "Reverse", { id: entry.id }, "sm dng")) +
            "</td></tr>",
        ),
      )
    : empty("No trades in the last 60 days.");

  const alts =
    (player.shared.length
      ? '<p><b>Shares an address with:</b> ' +
        player.shared
          .map((other) => buttonHtml("modpick", escapeHtml(other.name), { id: other.uid }, "sm") +
            ' <span class="sm mut">(' + other.ips + (other.ips === 1 ? " address" : " addresses") + ")</span>")
          .join(" ") +
        "</p>"
      : '<p class="mut">No other players seen on their addresses.</p>') +
    (player.addresses.length
      ? table(
          [isAdmin() ? "Address" : "Address", "First seen", "Last seen", "Others", ""],
          player.addresses.map(
            (address) =>
              "<tr><td>" + (address.ip ? escapeHtml(address.ip) : '<span class="mut">hidden</span>') +
              "</td><td>" + when(address.first) + "</td><td>" + when(address.last) +
              '</td><td class="num">' + address.others +
              '</td><td class="r">' +
              (address.banned
                ? '<span class="sm bad">banned</span>'
                : isAdmin() && address.ip
                  ? buttonHtml("modipban", "Ban address", { ip: address.ip }, "sm dng")
                  : "") +
              "</td></tr>",
          ),
        )
      : "");

  const record =
    (player.reports.length
      ? "<p><b>Reports against them:</b></p><ul class=\"feed\">" +
        player.reports.map((report) => "<li>" + when(report.ts) + " · " + escapeHtml(report.byn) + ": " + escapeHtml(report.why) +
          ' <span class="sm mut">(' + report.st + ")</span></li>").join("") + "</ul>"
      : '<p class="mut">No reports against them.</p>') +
    (player.history.length
      ? "<p><b>Staff actions on them:</b></p><ul class=\"feed\">" +
        player.history.map((entry) => "<li>" + when(entry.ts) + " · " + escapeHtml(entry.byn) + " " + escapeHtml(entry.a) +
          (entry.detail ? " (" + escapeHtml(entry.detail) + ")" : "") + " · " + escapeHtml(entry.reason) + "</li>").join("") + "</ul>"
      : "");

  return panel(
    "Inspecting " + escapeHtml(player.name),
    '<p class="sm mut">Actions here use the reason typed above.</p>' + summary +
      "<h3>Stash</h3>" + goods +
      "<h3>Trades</h3>" + trades +
      "<h3>Store and gold</h3>" + store +
      "<h3>Addresses and alts</h3>" + alts +
      "<h3>Record</h3>" + record,
    buttonHtml("modcloseinspect", "Close", {}, "sm"),
  );
}

/** Groups of players seen on one address, and (for admins) banned addresses. */
function renderAddressPanels(data) {
  const shared = panel(
    "Shared addresses",
    data.sharedIps.length
      ? table(
          ["Address", "Players", "Last seen", ""],
          data.sharedIps.map(
            (group) =>
              "<tr><td>" + (group.ip ? escapeHtml(group.ip) : '<span class="mut">hidden</span>') +
              "</td><td>" + group.players.map((other) => buttonHtml("modpick", escapeHtml(other.name), { id: other.uid }, "sm")).join(" ") +
              '</td><td class="mut">' + when(group.last) +
              '</td><td class="r">' +
              (isAdmin() && group.ip ? buttonHtml("modipban", "Ban address", { ip: group.ip }, "sm dng") : "") +
              "</td></tr>",
          ),
        )
      : empty("No two players share an address."),
    data.sharedIps.length + " found",
  );
  if (!isAdmin()) return shared;
  const bans = panel(
    "Banned addresses",
    '<div class="row"><input id="modip" placeholder="Address, e.g. 203.0.113.7" style="flex:1;min-width:0" aria-label="Address">' +
      buttonHtml("modipban", "Ban address", {}, "dng") +
      "</div>" +
      (data.ipbans.length
        ? table(
            ["Address", "Reason", "By", "When", ""],
            data.ipbans.map(
              (ban) =>
                "<tr><td>" + escapeHtml(ban.ip) + "</td><td>" + escapeHtml(ban.reason) + "</td><td>" + escapeHtml(ban.byn) +
                '</td><td class="mut">' + when(ban.ts) +
                '</td><td class="r">' + buttonHtml("modipunban", "Lift", { ip: ban.ip }, "sm") + "</td></tr>",
            ),
          )
        : empty("No addresses are banned.")),
    data.ipbans.length + " banned",
  );
  return shared + bans;
}

export { renderInspector, renderAddressPanels };
