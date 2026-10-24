import {
  itemName,
  itemStackKey,
  money,
  pawnPrice,
  rawMaterials,
  recipes,
} from "../../../core/rules.js";
import { playerState, viewState } from "../../../core/state.js";
import { itemDescription, itemTag } from "../../../components/items.js";
import { buttonHtml } from "../../../components/button.js";

function renderInventoryRows() {
  const itemGroups = [
    ["Gear", (item) => recipes[item.k] && recipes[item.k].slot],
    ["Goods", (item) => recipes[item.k] && !recipes[item.k].slot],
    ["Materials", (item) => rawMaterials[item.k]],
  ];
  const lists = itemGroups
    .map(([groupName, matchesGroup]) => {
      const items = playerState.inv
        .filter(matchesGroup)
        .sort(
          (a, b) => itemName(a.k).localeCompare(itemName(b.k)) || b.q - a.q,
        );
      if (!items.length) return "";
      return (
        '<tr><td colspan="4" class="mut sm" style="font-family:var(--mono);letter-spacing:.1em;text-transform:uppercase;background:var(--panel2)">' +
        groupName +
        "</td></tr>" +
        items
          .map(
            (item) =>
              "<tr><td>" +
              itemTag(item) +
              '<div class="sm mut">' +
              itemDescription(item) +
              '</div></td><td class="r num">' +
              item.n +
              '</td><td class="r num">' +
              money(pawnPrice(item)) +
              '</td><td class="r">' +
              buttonHtml(
                "sel",
                "Select",
                { key: itemStackKey(item) },
                "sm" +
                  (itemStackKey(item) === viewState.selectedItemKey
                    ? " pri"
                    : ""),
              ) +
              "</td></tr>",
          )
          .join("")
      );
    })
    .join("");
  return lists;
}

export { renderInventoryRows };
