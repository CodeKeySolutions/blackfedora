import { playerId, playerState, worldState } from "../../../core/state.js";
import { money } from "../../../core/rules.js";
import { escapeHtml } from "../../../core/dom.js";
import { buttonHtml } from "../../../components/button.js";
import { empty, tableWrapper } from "../../../components/layout.js";
import { playerNameHtml } from "../../../components/player.js";
import { clock } from "../../../core/clock.js";
import { GOLD_FEE, GOLD_HOLD, DAY, heldGold, sellableGold } from "../../../shared/index.js";

const day = (timestamp) =>
  new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });

/** Players trade gold for cash. Cheapest offers first. */
function renderGoldMarket() {
  const now = clock(),
    gold = playerState.gold || 0,
    sellable = sellableGold(playerState, now),
    held = Math.min(gold, heldGold(playerState, now)),
    nextRelease = (playerState.gh || [])
      .filter((hold) => hold.until > now)
      .sort((first, second) => first.until - second.until)[0];
  const listings = Object.entries(worldState.goldmkt || {}).sort(
    (first, second) => first[1].p - second[1].p || first[1].ts - second[1].ts,
  );
  const offers = listings.filter(([, listing]) => listing.sid !== playerId);
  const mine = listings.filter(([, listing]) => listing.sid === playerId);

  const wallet =
    '<p>You hold <b class="num">' + gold + "</b> gold" +
    (held > 0
      ? ", <b class=\"num\">" + sellable + "</b> of it sellable now. " +
        held + " bought gold unlocks from " + day(nextRelease.until) + "."
      : ".") +
    "</p>";

  const sellForm =
    '<div class="row"><label>Gold <input id="gln" type="number" min="1" max="' + sellable + '" value="' +
    Math.min(100, sellable || 1) + '" style="width:100px"></label>' +
    '<label>Price per gold $ <input id="glp" type="number" min="1" value="1000" style="width:120px"></label>' +
    buttonHtml("glist", "List gold", {}, "pri", sellable < 1) +
    "</div>" +
    '<p class="sm mut">The gold leaves your account while it is listed. The house keeps ' +
    Math.round(GOLD_FEE * 100) + "% of the cash from each sale. Gold bought in the store can be sold " +
    Math.round(GOLD_HOLD / DAY) + " days after the purchase; gold bought here can be sold again right away.</p>";

  const offerRows = offers
    .map(
      ([id, listing]) =>
        "<tr><td>" + playerNameHtml(worldState.players[listing.sid], listing.sn) +
        '</td><td class="r num">' + listing.n +
        '</td><td class="r num">' + money(listing.p) +
        '</td><td class="r"><div class="row" style="justify-content:flex-end"><input id="gq-' + escapeHtml(id) +
        '" type="number" min="1" max="' + listing.n + '" value="' + Math.min(listing.n, 100) + '" aria-label="Gold to buy">' +
        buttonHtml("gbuy", "Buy", { id }, "sm pri") +
        "</div></td></tr>",
    )
    .join("");

  const mineRows = mine
    .map(
      ([id, listing]) =>
        '<tr><td class="num">' + listing.n + ' gold</td><td class="r num">' + money(listing.p) +
        ' each</td><td class="r">' + buttonHtml("gunlist", "Pull", { id }, "sm") + "</td></tr>",
    )
    .join("");

  return (
    '<div class="pb">' + wallet +
    '<div class="sm mut" style="margin-bottom:6px">GOLD FOR SALE</div>' +
    (offers.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>Seller</th><th class="r">Gold</th><th class="r">Each</th><th></th></tr></thead><tbody>' +
            offerRows + "</tbody></table>",
        )
      : empty("Nobody is selling gold right now.")) +
    '<div class="sm mut" style="margin:14px 0 6px">SELL GOLD</div>' + sellForm +
    (mine.length
      ? '<div class="sm mut" style="margin:14px 0 6px">YOUR GOLD LISTINGS</div>' +
        tableWrapper('<table class="tbl"><tbody>' + mineRows + "</tbody></table>")
      : "") +
    "</div>"
  );
}

export { renderGoldMarket };
