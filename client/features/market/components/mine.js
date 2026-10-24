import { playerId, worldState } from "../../../core/state.js";
import { empty, tableWrapper } from "../../../components/layout.js";
import { itemTag } from "../../../components/items.js";
import { itemName, money } from "../../../core/rules.js";
import { buttonHtml } from "../../../components/button.js";
import { escapeHtml } from "../../../core/dom.js";

function renderMineMarket() {
  let body = "";
  const ownListings = Object.entries(worldState.market).filter(
      ([i, listing]) => listing.sid === playerId,
    ),
    ownOrders = Object.entries(worldState.orders).filter(
      ([i, order]) => order.rid === playerId,
    );
  body =
    '<div class="pb"><div class="sm mut" style="margin-bottom:6px">YOUR LISTINGS</div>' +
    (ownListings.length
      ? tableWrapper(
          '<table class="tbl"><tbody>' +
            ownListings
              .map(
                ([id, listing]) =>
                  "<tr><td>" +
                  itemTag(listing) +
                  '</td><td class="r num">' +
                  listing.n +
                  " @ " +
                  money(listing.p) +
                  '</td><td class="r">' +
                  buttonHtml("unlist", "Pull", { id }, "sm") +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        )
      : empty("Nothing listed.")) +
    '<div class="sm mut" style="margin:14px 0 6px">YOUR REQUESTS</div>' +
    (ownOrders.length
      ? tableWrapper(
          '<table class="tbl"><tbody>' +
            ownOrders
              .map(
                ([id, order]) =>
                  "<tr><td>" +
                  escapeHtml(itemName(order.k)) +
                  (order.mq ? " Q" + order.mq + "+" : "") +
                  '</td><td class="r num">' +
                  order.n +
                  " @ " +
                  money(order.p) +
                  '</td><td class="r">' +
                  buttonHtml("uncancel", "Cancel", { id }, "sm") +
                  "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        )
      : empty("No requests open.")) +
    "</div>";
  return body;
}

export { renderMineMarket };
