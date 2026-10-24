import { isAdmin, viewState } from "../../core/state.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { escapeHtml } from "../../core/dom.js";

const when = (timestamp) =>
  new Date(timestamp).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

const price = (cents, currency) => (cents / 100).toFixed(2) + " " + escapeHtml((currency || "").toUpperCase());

const STATUS = {
  paid: "paid",
  refunded: '<span class="bad">refunded</span>',
  disputed: '<span class="bad">CHARGEBACK OPEN</span>',
  lost: '<span class="bad">chargeback lost</span>',
  pending: '<span class="mut">unfinished</span>',
  expired: '<span class="mut">expired</span>',
};

/** One store purchase with its fraud evidence: card, Stripe risk, address and warning flags. */
const purchaseRow = (purchase, withPlayer) =>
  "<tr" + (purchase.flags.length || purchase.disp ? ' class="flagged"' : "") + '><td class="mut">' + when(purchase.paid || purchase.ts) +
  "</td>" +
  (withPlayer ? "<td>" + buttonHtml("modpick", escapeHtml(purchase.un), { id: purchase.uid }, "sm") + "</td>" : "") +
  "<td>" + purchase.gold + ' gold</td><td class="num">' + price(purchase.cents, purchase.cur) +
  (purchase.rcents ? '<div class="sm bad">refunded ' + price(purchase.rcents, purchase.cur) + "</div>" : "") +
  "</td><td>" + (STATUS[purchase.st] || escapeHtml(purchase.st)) +
  (purchase.disp ? '<div class="sm">' + escapeHtml(purchase.disp.reason || "") + " · " + escapeHtml(purchase.disp.st) + "</div>" : "") +
  (purchase.mode === "test" ? ' <span class="sm mut">test</span>' : "") +
  '</td><td class="sm">' +
  (purchase.card
    ? escapeHtml(purchase.card.brand) + " ··" + escapeHtml(purchase.card.last4) + (purchase.card.country ? " " + escapeHtml(purchase.card.country) : "")
    : '<span class="mut">no card details</span>') +
  (purchase.risk ? "<div>risk " + escapeHtml(purchase.risk.level) + (purchase.risk.score !== undefined ? " " + purchase.risk.score : "") + "</div>" : "") +
  (purchase.email ? '<div class="mut">' + escapeHtml(purchase.email) + "</div>" : "") +
  (purchase.ip ? '<div class="mut">' + escapeHtml(purchase.ip) + "</div>" : "") +
  '</td><td class="sm bad">' + purchase.flags.map(escapeHtml).join("<br>") + "</td></tr>";

const purchaseTable = (purchases, withPlayer) =>
  tableWrapper(
    '<table class="tbl"><thead><tr><th>When</th>' + (withPlayer ? "<th>Player</th>" : "") +
      "<th>Gold</th><th>Price</th><th>Status</th><th>Card" + (isAdmin() ? ", email, address" : "") + "</th><th>Warnings</th></tr></thead><tbody>" +
      purchases.map((purchase) => purchaseRow(purchase, withPlayer)).join("") +
      "</tbody></table>",
  );

/** Every Stripe purchase in the game, newest first, with totals. Flagged rows can be shown alone. */
function renderPaymentsPanel(data) {
  const payments = data.payments;
  if (!payments) return "";
  const flaggedOnly = !!viewState.mod.flaggedOnly;
  const shown = payments.purchases.filter((purchase) => !flaggedOnly || purchase.flags.length || purchase.disp);
  const totals = Object.entries(payments.totals)
    .map(([key, total]) =>
      "<b>" + escapeHtml(key.toUpperCase()) + "</b>: " + total.count + " purchases, " + price(total.cents, "") +
      (total.refunded ? ", " + price(total.refunded, "") + " refunded" : "") +
      ", " + total.disputes + " chargebacks (" + total.lost + " lost), " + total.gold + " gold kept")
    .join("<br>");
  return panel(
    "Payments",
    '<p class="sm">' + (totals || "No purchases yet.") + "</p>" +
      (shown.length ? purchaseTable(shown, true) : empty(flaggedOnly ? "No flagged purchases." : "No purchases yet.")),
    buttonHtml("modflagged", flaggedOnly ? "Show all" : "Flagged only", {}, "sm"),
  );
}

export { renderPaymentsPanel, purchaseTable };
