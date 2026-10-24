import { clamp, skillLevel, trades } from "../../../core/rules.js";
import { playerState } from "../../../core/state.js";

function renderTradeSkills() {
  return Object.entries(trades)
    .map(([tradeId, tradeName]) => {
      const tradeLevel = skillLevel(tradeId),
        currentLevelXp = Math.pow(tradeLevel - 1, 2) * 12,
        nextLevelXp = Math.pow(tradeLevel, 2) * 12,
        xp = playerState.sk[tradeId] || 0;
      return (
        '<div><div class="row" style="justify-content:space-between"><b>' +
        tradeName +
        '</b><span class="num">L' +
        tradeLevel +
        '</span></div><div class="prog"><i style="width:' +
        (tradeLevel >= 10
          ? 100
          : clamp(
              ((xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) * 100,
              0,
              100,
            )) +
        '%"></i></div></div>'
      );
    })
    .join("");
}

export { renderTradeSkills };
