import {
  clamp,
  experienceForLevel,
  money,
  netWorth,
  playerLevel,
  rawMaterials,
  recipes,
  statusOf,
} from "../../core/rules.js";
import { playerId, playerState, worldState } from "../../core/state.js";
import { ago, clock } from "../../core/clock.js";
import { craftable } from "../workshop/selectors.js";
import { escapeHtml } from "../../core/dom.js";
import { online } from "../players/selectors.js";
import { empty, panel } from "../../components/layout.js";
import { feedRow } from "../../components/feed.js";
import { hero } from "../../components/art/skyline.js";
import { renderNewspaper } from "./news.js";
import { renderDeaths } from "./deaths.js";

function renderHome() {
  
  const level = playerLevel(),
    currentLevelXp = experienceForLevel(level),
    nextLevelXp = experienceForLevel(level + 1),
    levelProgressPercent = Math.round(
      ((playerState.xp - currentLevelXp) / (nextLevelXp - currentLevelXp)) *
        100,
    ),
    now = clock(),
    tips = [],
    craftableRecipes = craftable();
  if (
    playerState.q.length === 0 &&
    craftableRecipes.length &&
    playerState.en >= 3
  )
    tips.push(
      "Your bench is idle. You can make " +
        craftableRecipes
          .slice(0, 3)
          .map((recipeId) => escapeHtml(recipes[recipeId].n))
          .join(", ") +
        " right now.",
    );
  if (playerState.en >= 40)
    tips.push(
      "Energy is stacking up. Work a district for materials, or craft.",
    );
  if (playerState.ne >= 10 && !statusOf(now).jail)
    tips.push(
      "You have " +
        Math.floor(playerState.ne) +
        " nerve to burn on the Streets.",
    );
  if (
    Object.values(worldState.market).some(
      (entry) =>
        entry.sid !== playerId &&
        recipes[entry.k] &&
        recipes[entry.k].slot &&
        !playerState.eq[recipes[entry.k].slot],
    )
  )
    tips.push(
      "Someone is selling gear for a slot you have empty. Check the Market.",
    );
  if (
    !playerState.inv.some((item) => recipes[item.k] && !rawMaterials[item.k]) &&
    !playerState.q.length
  )
    tips.push(
      "Nobody gets rich on raw materials. Craft something and put it on the Market.",
    );
  if (!tips.length)
    tips.push(
      "Quiet moment. Check the Wire to see what everyone else is up to.",
    );
  const pulse = [
    ["Players", Object.keys(worldState.players).length],
    ["Seen in 5 min", Object.values(worldState.players).filter(online).length],
    ["Open listings", Object.keys(worldState.market).length],
    ["Open requests", Object.keys(worldState.orders).length],
    ["Bounties", Object.keys(worldState.bounties).length],
  ];
  const log = playerState.log.length
    ? '<ul class="feed">' +
      playerState.log
        .slice(0, 12)
        .map(
          (entry) =>
            '<li><span class="x">' +
            escapeHtml(entry.x) +
            '</span><span class="t">' +
            ago(entry.t) +
            "</span></li>",
        )
        .join("") +
      "</ul>"
    : empty("Nothing yet.");
  const wire = worldState.feed.length
    ? '<ul class="feed">' +
      worldState.feed.slice(0, 8).map(feedRow).join("") +
      "</ul>"
    : empty("The city is quiet.");

  
  return (
    hero("Marrow Bay, 1931") +
    renderNewspaper() +
    '<div class="cols">' +
    panel(
      "Your standing",
      '<div class="row" style="justify-content:space-between"><span>Level <b class="num">' +
        level +
        '</b></span><span class="mut num">' +
        playerState.xp +
        " / " +
        nextLevelXp +
        ' xp</span></div><div class="prog" style="margin:6px 0 12px"><i style="width:' +
        clamp(levelProgressPercent, 0, 100) +
        '%"></i></div>' +
        '<table class="tbl"><tbody><tr><td>Net worth</td><td class="r num">' +
        money(netWorth()) +
        '</td></tr><tr><td>Goods crafted</td><td class="r num">' +
        playerState.st.made +
        '</td></tr><tr><td>Goods sold to players</td><td class="r num">' +
        playerState.st.sold +
        '</td></tr><tr><td>Jobs pulled</td><td class="r num">' +
        playerState.st.crimes +
        '</td></tr><tr><td>Muggings won</td><td class="r num">' +
        playerState.st.wins +
        '</td></tr><tr><td>Total earned</td><td class="r num">' +
        money(playerState.st.earned) +
        "</td></tr></tbody></table>",
    ) +
    panel(
      "What next",
      "<div>" +
        tips.map((tip) => '<p class="tip">' + tip + "</p>").join("") +
        '</div><div class="mut sm num" style="margin-top:8px">' +
        pulse
          .map((statistic) => statistic[0] + " " + statistic[1])
          .join(" · ") +
        "</div>",
    ) +
    "</div>" +
    '<div class="cols">' +
    panel("Your log", log) +
    panel(
      "On the wire",
      wire,
      '<a href="#" data-a="nav" data-v="wire">see all</a>',
    ) +
    "</div>" +
    renderDeaths() +
    panel(
      "How Marrow Bay works",
      '<details><summary>Read the house rules</summary><p><b>The economy is the players.</b> Raw materials come from working districts. Crafters turn them into weapons, suits, whiskey, cigars, tonics and forged papers, each stamped with the maker and a quality score.</p><p><b>Everything wears out.</b> Gear loses uses, consumables get used up, and the big jobs eat goods, so crafters always have customers.</p><p><b>Other people are the game.</b> Muggings, bounties and turf wars happen to real players, even while they are offline. Keep your cash in the Vault and your gear sharp.</p><p><b>Families run districts.</b> The family with the most recent activity in a district controls it. Outsiders pay street tax to the Don.</p><p class="mut">Energy refills every 3h20m, nerve every 2h40m, and crafting keeps running while you are away.</p></details>',
    )
  );
}

export { renderHome };
