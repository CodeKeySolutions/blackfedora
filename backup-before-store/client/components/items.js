import { icon } from "./art/icons.js";
import { escapeHtml } from "../core/dom.js";
import { itemName, recipes } from "../core/rules.js";
import { playerId } from "../core/state.js";

function itemTag(item) {
  return (
    icon(item.k) +
    "<b>" +
    escapeHtml(itemName(item.k)) +
    "</b>" +
    (item.q ? ' <span class="num">Q' + item.q + "</span>" : "")
  );
}

function itemDescription(item) {
  const recipe = recipes[item.k],
    details = [];
  if (recipe && recipe.uses)
    details.push(Math.round((100 * item.u) / recipe.uses) + "% condition");
  if (item.m)
    details.push(
      item.m === playerId ? "your work" : "made by " + escapeHtml(item.mn),
    );
  return details.join(" · ");
}

export { itemTag, itemDescription };
