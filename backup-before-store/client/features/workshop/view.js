import { clock } from "../../core/clock.js";
import { renderTradeSkills } from "./components/skills.js";
import { renderCraftingQueue } from "./components/queue.js";
import { renderRecipeGroups } from "./components/recipes.js";
import { panel } from "../../components/layout.js";
import { playerState } from "../../core/state.js";

function renderWorkshop() {
  const now = clock();
  const skillsHtml = renderTradeSkills();
  const queueHtml = renderCraftingQueue(now);
  const groups = renderRecipeGroups();
  return (
    '<div class="cols">' +
    panel(
      "Bench",
      '<div style="margin-bottom:10px">' + queueHtml + "</div>",
      "Energy " + Math.floor(playerState.en),
    ) +
    panel(
      "Trades",
      '<div class="cols" style="gap:10px">' +
        skillsHtml +
        '</div><p class="sm mut" style="margin:10px 0 0">Quality is rolled when the job finishes: your trade level, a little luck, and the quality of any crafted parts you use. Your name goes on every piece.</p>',
    ) +
    "</div>" +
    groups
  );
}

export { renderWorkshop };
