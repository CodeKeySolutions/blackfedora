import {
  SECOND_MS,
  count,
  formatDuration,
  info,
  itemName,
  money,
  recipes,
  skillLevel,
  trades,
} from "../../../core/rules.js";
import { escapeHtml } from "../../../core/dom.js";
import { lowestAskingPrice } from "../../market/selectors.js";
import { playerState } from "../../../core/state.js";
import { buttonHtml } from "../../../components/button.js";
import { panel, tableWrapper } from "../../../components/layout.js";

function renderRecipeGroups() {
  return Object.entries(trades)
    .map(([tradeId, tradeName]) => {
      const rows = Object.entries(recipes)
        .filter(([id, recipe]) => recipe.t === tradeId)
        .map(([id, recipe]) => {
          const locked = skillLevel(tradeId) < recipe.lvl,
            have = Object.entries(recipe.in)
              .map(
                ([itemKind, quantity]) =>
                  '<span class="' +
                  (count(itemKind) >= quantity ? "" : "bad") +
                  '">' +
                  quantity +
                  "× " +
                  escapeHtml(itemName(itemKind)) +
                  ' <span class="num">(' +
                  count(itemKind) +
                  ")</span></span>",
              )
              .join(", "),
            lowestPrice = lowestAskingPrice(id);
          const canCraftOne =
              !locked &&
              playerState.q.length < 3 &&
              playerState.en >= recipe.en &&
              Object.entries(recipe.in).every(
                ([itemKind, quantity]) => count(itemKind) >= quantity,
              ),
            canCraftFive =
              !locked &&
              playerState.q.length < 3 &&
              playerState.en >= recipe.en * 5 &&
              Object.entries(recipe.in).every(
                ([itemKind, quantity]) => count(itemKind) >= quantity * 5,
              );
          return (
            '<tr class="' +
            (locked ? "mut" : "") +
            '"><td><b>' +
            escapeHtml(recipe.n) +
            '</b><div class="sm mut">' +
            escapeHtml(info(id, 60)) +
            '</div></td><td class="num">L' +
            recipe.lvl +
            '</td><td class="sm">' +
            have +
            '</td><td class="sm num">' +
            recipe.en +
            " en · " +
            formatDuration(recipe.sec * SECOND_MS) +
            '</td><td class="sm num">' +
            (lowestPrice
              ? "from " + money(lowestPrice)
              : '<span class="mut">no ask</span>') +
            '</td><td class="r"><div class="row" style="justify-content:flex-end">' +
            buttonHtml("craft", "Make", { id, n: 1 }, "sm pri", !canCraftOne) +
            buttonHtml("craft", "×5", { id, n: 5 }, "sm", !canCraftFive) +
            "</div></td></tr>"
          );
        })
        .join("");
      return panel(
        tradeName +
          ' <span class="mut" style="font-size:13px">L' +
          skillLevel(tradeId) +
          "</span>",
        tableWrapper(
          '<table class="tbl"><thead><tr><th>Item</th><th>Lvl</th><th>Needs (you hold)</th><th>Cost</th><th>Market</th><th></th></tr></thead><tbody>' +
            rows +
            "</tbody></table>",
        ),
      );
    })
    .join("");
}

export { renderRecipeGroups };
