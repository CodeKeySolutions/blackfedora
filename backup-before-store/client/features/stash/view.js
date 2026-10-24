import { playerState, viewState } from "../../core/state.js";
import { itemStackKey } from "../../core/rules.js";
import { renderEquipment } from "./components/equipment.js";
import { renderInventoryRows } from "./components/inventory.js";
import { renderSelectedItem } from "./components/selected-item.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";

function renderStash() {
  const selectedItem = playerState.inv.find(
    (item) => itemStackKey(item) === viewState.selectedItemKey,
  );
  const equipmentHtml = renderEquipment();

  const lists = renderInventoryRows();
  const selectedItemPanel = renderSelectedItem(selectedItem);

  return (
    panel("Equipped", '<div class="slots">' + equipmentHtml + "</div>") +
    selectedItemPanel +
    panel(
      "Stash",
      playerState.inv.length
        ? tableWrapper(
            '<table class="tbl"><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Pawn</th><th></th></tr></thead><tbody>' +
              lists +
              "</tbody></table>",
          )
        : empty("Empty. Work a district for materials."),
      playerState.inv.reduce((a, item) => a + item.n, 0) + " items",
    )
  );
}

export { renderStash };
