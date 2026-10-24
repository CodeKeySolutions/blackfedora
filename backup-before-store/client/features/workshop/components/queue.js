import { playerState } from "../../../core/state.js";
import { SECOND_MS, clamp, recipes } from "../../../core/rules.js";
import { escapeHtml } from "../../../core/dom.js";
import { until } from "../../../components/time.js";
import { empty } from "../../../components/layout.js";

function renderCraftingQueue(now) {
  return playerState.q.length
    ? '<table class="tbl"><tbody>' +
        playerState.q
          .map((craftingJob) => {
            const recipe = recipes[craftingJob.r],
              duration =
                recipe.sec *
                craftingJob.n *
                (craftingJob.n > 1 ? 0.85 : 1) *
                SECOND_MS;
            return (
              "<tr><td><b>" +
              craftingJob.n +
              "× " +
              escapeHtml(recipe.n) +
              '</b></td><td style="width:40%"><div class="prog"><i data-from="' +
              (craftingJob.done - duration) +
              '" data-to="' +
              craftingJob.done +
              '" style="width:' +
              clamp(
                ((now - (craftingJob.done - duration)) / duration) * 100,
                0,
                100,
              ) +
              '%"></i></div></td><td class="r">' +
              until(craftingJob.done) +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table>"
    : empty(
        "Bench is empty. Three jobs can run at once, even while you are away.",
      );
}

export { renderCraftingQueue };
