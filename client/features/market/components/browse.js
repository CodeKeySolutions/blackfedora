import { playerId, viewState, worldState } from "../../../core/state.js";
import { itemDescription, itemTag } from "../../../components/items.js";
import {
  info,
  itemName,
  money,
  rawMaterials,
  recipes,
} from "../../../core/rules.js";
import { escapeHtml } from "../../../core/dom.js";
import { buttonHtml } from "../../../components/button.js";
import { empty, tableWrapper } from "../../../components/layout.js";

function renderBrowseMarket() {
  let body = "";
  const kinds = [
      ...new Set(Object.values(worldState.market).map((listing) => listing.k)),
    ].sort(),
    listings = Object.entries(worldState.market)
      .filter(
        ([id, listing]) =>
          !viewState.marketFilter || listing.k === viewState.marketFilter,
      )
      .sort(
        (matchingListings, b) =>
          matchingListings[1].k.localeCompare(b[1].k) ||
          matchingListings[1].p - b[1].p ||
          b[1].q - matchingListings[1].q,
      );
  const rows = listings
    .map(
      ([id, listing]) =>
        "<tr><td>" +
        itemTag(listing) +
        '<div class="sm mut">' +
        (recipes[listing.k]
          ? escapeHtml(info(listing.k, listing.q)) + " · "
          : "") +
        itemDescription(listing) +
        "</div></td><td>" +
        escapeHtml(listing.sn) +
        '</td><td class="r num">' +
        listing.n +
        '</td><td class="r num">' +
        money(listing.p) +
        '</td><td class="r">' +
        (listing.sid === playerId
          ? '<span class="mut sm">yours</span>'
          : '<div class="row" style="justify-content:flex-end"><input id="bq-' +
            escapeHtml(id) +
            '" type="number" min="1" max="' +
            listing.n +
            '" value="1" aria-label="Quantity">' +
            buttonHtml("buy", "Buy", { id }, "sm pri") +
            "</div>") +
        "</td></tr>",
    )
    .join("");
  const price = Object.keys({ ...rawMaterials, ...recipes })
    .map((itemKind) => {
      const matchingListings = Object.values(worldState.market).filter(
        (listing) => listing.k === itemKind,
      );
      return matchingListings.length
        ? "<tr><td>" +
            escapeHtml(itemName(itemKind)) +
            '</td><td class="r num">' +
            matchingListings.reduce(
              (totalQuantity, listing) => totalQuantity + listing.n,
              0,
            ) +
            '</td><td class="r num">' +
            money(Math.min(...matchingListings.map((listing) => listing.p))) +
            '</td><td class="r num mut">' +
            money(
              rawMaterials[itemKind]
                ? rawMaterials[itemKind].v * 0.5
                : recipes[itemKind].v * 0.35 * 0.8,
            ) +
            "</td></tr>"
        : "";
    })
    .join("");
  body =
    '<div class="pb"><div class="row" style="margin-bottom:8px"><label>Show <select id="mf"><option value="">Everything</option>' +
    kinds
      .map(
        (itemKind) =>
          '<option value="' +
          itemKind +
          '"' +
          (viewState.marketFilter === itemKind ? " selected" : "") +
          ">" +
          escapeHtml(itemName(itemKind)) +
          "</option>",
      )
      .join("") +
    '</select></label><span class="sm mut">5% of every sale goes to the house.</span></div>' +
    (listings.length
      ? tableWrapper(
          '<table class="tbl"><thead><tr><th>Item</th><th>Seller</th><th class="r">Qty</th><th class="r">Each</th><th></th></tr></thead><tbody>' +
            rows +
            "</tbody></table>",
        )
      : empty(
          "No listings yet. Craft something and list it from your Stash.",
        )) +
    "</div>" +
    (price
      ? '<div class="pb" style="border-top:1px solid var(--line)"><div class="sm mut" style="margin-bottom:6px">PRICE BOARD</div>' +
        tableWrapper(
          '<table class="tbl"><thead><tr><th>Item</th><th class="r">Listed</th><th class="r">Lowest ask</th><th class="r">Pawn floor</th></tr></thead><tbody>' +
            price +
            "</tbody></table>",
        ) +
        "</div>"
      : "");
  return body;
}

export { renderBrowseMarket };
