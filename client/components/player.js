import { escapeHtml } from "../core/dom.js";
import { TITLES } from "../shared/index.js";

const familyTagHtml = (tag) =>
  tag ? '<span class="ftag">' + escapeHtml(tag) + "</span>" : "";

// Store cosmetics: a gilded name and a title under it. Both come from the public player card.
const playerNameHtml = (player, fallbackName) => {
  const name = escapeHtml((player && player.name) || fallbackName || "");
  return (
    "<b" +
    (player && player.gild ? ' class="gild"' : "") +
    ">" +
    name +
    "</b>" +
    (player && player.ttl && TITLES[player.ttl]
      ? ' <span class="ttl">' + escapeHtml(TITLES[player.ttl]) + "</span>"
      : "")
  );
};

export { familyTagHtml, playerNameHtml };
