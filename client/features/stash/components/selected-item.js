import {
  consumables,
  info,
  label,
  money,
  pawnPrice,
  recipes,
  worth,
} from "../../../core/rules.js";
import { lowestAskingPrice } from "../../market/selectors.js";
import { viewState } from "../../../core/state.js";
import { entityPicker, playerChoices } from "../../../components/entity-picker.js";
import { escapeHtml } from "../../../core/dom.js";
import { panel } from "../../../components/layout.js";
import { itemDescription } from "../../../components/items.js";
import { buttonHtml } from "../../../components/button.js";

function renderSelectedItem(selectedItem) {
  let selectedItemPanel = "";
  if (selectedItem) {
    const recipe = recipes[selectedItem.k],
      lowestPrice = lowestAskingPrice(selectedItem.k);
    selectedItemPanel = panel(
      "Selected: " + escapeHtml(label(selectedItem)),
      '<p class="sm mut" style="margin:0 0 8px">' +
        [
          escapeHtml(
            recipe ? info(selectedItem.k, selectedItem.q) : "Raw material",
          ),
          itemDescription(selectedItem),
        ]
          .filter(Boolean)
          .join(" · ") +
        " · pawnbroker pays " +
        money(pawnPrice(selectedItem)) +
        " · lowest ask " +
        (lowestPrice ? money(lowestPrice) : "none") +
        " · you hold " +
        selectedItem.n +
        "</p>" +
        '<div class="row" style="margin-bottom:8px"><label>Qty <input id="sq" type="number" min="1" value="1"></label><label>Price each <input id="sp" type="number" min="1" value="' +
        (lowestPrice ? Math.max(1, lowestPrice - 1) : worth(selectedItem)) +
        '"></label>' +
        buttonHtml("list", "List on market", {}, "pri") +
        buttonHtml("pawn", "Pawn", {}) +
        "</div>" +
        '<div class="row">' +
        (recipe && recipe.slot
          ? buttonHtml("equip", "Equip", { key: viewState.selectedItemKey }, "")
          : "") +
        (consumables[selectedItem.k]
          ? buttonHtml("use", "Use one", { key: viewState.selectedItemKey }, "")
          : "") +
        entityPicker("sto", "Send to", playerChoices()) +
        buttonHtml("send", "Send", {}) +
        "</div>",
    );
  }
  return selectedItemPanel;
}

export { renderSelectedItem };
