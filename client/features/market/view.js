import { viewState } from "../../core/state.js";
import { renderBrowseMarket } from "./components/browse.js";
import { renderWantedMarket } from "./components/wanted.js";
import { renderMineMarket } from "./components/mine.js";
import { renderGoldMarket } from "./components/gold.js";
import { flat } from "../../components/layout.js";

function renderMarket() {
  const marketTab = viewState.marketTab,
    tabs =
      '<div class="tabs">' +
      [
        ["browse", "Browse"],
        ["wanted", "Requests"],
        ["mine", "Mine"],
        ["gold", "Gold"],
      ]
        .map(
          ([id, n]) =>
            '<button data-a="sub" data-v="' +
            id +
            '" class="' +
            (marketTab === id ? "on" : "") +
            '">' +
            n +
            "</button>",
        )
        .join("") +
      "</div>";
  let body = "";
  if (marketTab === "browse") body = renderBrowseMarket();
  if (marketTab === "wanted") body = renderWantedMarket();
  if (marketTab === "mine") body = renderMineMarket();
  if (marketTab === "gold") body = renderGoldMarket();
  return flat(
    '<div class="ph"><h2>Market</h2><span class="r">Player-made goods, player prices</span></div>' +
      tabs +
      body,
  );
}

export { renderMarket };
