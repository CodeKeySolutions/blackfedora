import { equipmentSlots, info, label, recipes } from "../../../core/rules.js";
import { playerId, playerState } from "../../../core/state.js";
import { escapeHtml } from "../../../core/dom.js";
import { buttonHtml } from "../../../components/button.js";

function renderEquipment() {
  return Object.entries(equipmentSlots)
    .map(([slot, slotName]) => {
      const equippedItem = playerState.eq[slot];
      return (
        '<div class="slot"><span class="sl mut">' +
        slotName +
        "</span>" +
        (equippedItem
          ? "<b>" +
            escapeHtml(label(equippedItem)) +
            '</b><span class="sm mut">' +
            escapeHtml(info(equippedItem.k, equippedItem.q)) +
            '</span><span class="sm mut">' +
            equippedItem.u +
            "/" +
            recipes[equippedItem.k].uses +
            " uses · " +
            (equippedItem.m === playerId
              ? "your work"
              : "made by " + escapeHtml(equippedItem.mn)) +
            "</span><div>" +
            buttonHtml("unequip", "Unequip", { slot: slot }, "sm") +
            "</div>"
          : '<span class="mut">Empty</span>') +
        "</div>"
      );
    })
    .join("");
}

export { renderEquipment };
