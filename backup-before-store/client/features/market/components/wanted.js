import { playerId, playerState, worldState } from "../../../core/state.js";
import { escapeHtml } from "../../../core/dom.js";
import { itemName, money, rawMaterials, recipes } from "../../../core/rules.js";
import { buttonHtml } from "../../../components/button.js";
import { empty, tableWrapper } from "../../../components/layout.js";

function renderWantedMarket() {
  let body = "";
  const orders = Object.entries(worldState.orders).sort(
      (matchingListings, b) => b[1].p - matchingListings[1].p,
    ),
    rows = orders
      .map(([id, order]) => {
        const have = playerState.inv
          .filter((item) => item.k === order.k && item.q >= (order.mq || 0))
          .reduce((matchingListings, item) => matchingListings + item.n, 0);
        return (
          "<tr><td>" +
          escapeHtml(itemName(order.k)) +
          (order.mq ? ' <span class="num">Q' + order.mq + "+</span>" : "") +
          "</td><td>" +
          escapeHtml(order.rn) +
          '</td><td class="r num">' +
          order.n +
          '</td><td class="r num">' +
          money(order.p) +
          '</td><td class="r">' +
          (order.rid === playerId
            ? '<span class="mut sm">yours</span>'
            : '<div class="row" style="justify-content:flex-end"><span class="sm mut num">have ' +
              have +
              '</span><input id="fq-' +
              escapeHtml(id) +
              '" type="number" min="1" max="' +
              order.n +
              '" value="' +
              Math.max(1, Math.min(order.n, have)) +
              '" aria-label="Quantity">' +
              buttonHtml("fill", "Deliver", { id }, "sm pri", !have) +
              "</div>") +
          "</td></tr>"
        );
      })
      .join("");
  const itemOptions = Object.keys({ ...rawMaterials, ...recipes })
    .map(
      (itemKind) =>
        '<option value="' +
        itemKind +
        '">' +
        escapeHtml(itemName(itemKind)) +
        "</option>",
    )
    .join("");
  body =
    '<div class="pb"><p class="sm mut" style="margin:0 0 8px">Players post what they need and escrow the money. Fill a request and the cash lands in your pocket the moment you deliver.</p>' +
    (orders.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>Wanted</th><th>From</th><th class="r">Qty</th><th class="r">Pays each</th><th></th></tr></thead><tbody>' +
            rows +
            "</tbody></table>",
        )
      : empty("No open requests.")) +
    "</div>" +
    '<div class="pb" style="border-top:1px solid var(--line)"><div class="sm mut" style="margin-bottom:6px">POST A REQUEST</div><div class="row"><select id="ok" aria-label="Item">' +
    itemOptions +
    '</select><label>Min quality <input id="oq" type="number" min="0" max="99" value="0"></label><label>Qty <input id="on" type="number" min="1" value="1"></label><label>Pays each <input id="op" type="number" min="1" value="50"></label>' +
    buttonHtml("order", "Post and escrow", {}, "pri") +
    "</div></div>";
  return body;
}

export { renderWantedMarket };
