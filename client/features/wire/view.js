import {
  isStaff,
  playerId,
  playerState,
  worldState,
} from "../../core/state.js";
import { empty, panel } from "../../components/layout.js";
import { feedRow } from "../../components/feed.js";
import { familyTagHtml, playerNameHtml } from "../../components/player.js";
import { escapeHtml } from "../../core/dom.js";
import { buttonHtml } from "../../components/button.js";

function chatButton(message) {
  if (isStaff())
    return " " + buttonHtml("moddelchat", "Remove", { id: message.id }, "sm dng");
  if (message.u === playerId) return "";
  return " " + buttonHtml("reportchat", "Report", { id: message.id }, "sm");
}

function renderWire() {
  const ignored = (playerState && playerState.ign) || [],
    recent = worldState.chat.slice(0, 50),
    messages = recent.filter((message) => !ignored.includes(message.u)).reverse(),
    hiddenCount = recent.length - messages.length;
  return (
    '<div class="cols">' +
    panel(
      "The wire",
      worldState.feed.length
        ? '<ul class="feed">' + worldState.feed.map(feedRow).join("") + "</ul>"
        : empty("Nothing has happened yet. Be the first."),
      "live",
    ) +
    panel(
      "Street talk",
      '<div class="chat" id="chatlist">' +
        (messages.length
          ? messages
              .map(
                (message) =>
                  "<p>" +
                  familyTagHtml(message.t) +
                  playerNameHtml(worldState.players[message.u] && { ...worldState.players[message.u], name: message.n, ttl: "" }, message.n) +
                  " " +
                  escapeHtml(message.x) +
                  chatButton(message) +
                  "</p>",
              )
              .join("")
          : '<div class="mut">Quiet street.</div>') +
        (hiddenCount
          ? '<div class="sm mut">' +
            hiddenCount +
            (hiddenCount === 1 ? " message" : " messages") +
            " from ignored players hidden.</div>"
          : "") +
        '</div><div class="row"><input id="chatin" maxlength="200" placeholder="Say something" style="flex:1;min-width:0" aria-label="Message">' +
        buttonHtml("chat", "Send", {}, "pri") +
        "</div>",
      "6 hour memory",
    ) +
    "</div>"
  );
}

export { renderWire };
