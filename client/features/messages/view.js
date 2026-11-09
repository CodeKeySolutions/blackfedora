import {
  playerId,
  playerState,
  messagingState,
  worldState,
  viewState,
} from "../../core/state.js";
import { escapeHtml } from "../../core/dom.js";
import { empty, panel } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { loadMessages } from "./actions.js";

export function renderMessages() {
  const state = viewState.messages;
  const key = state.folder + ":" + state.before;
  if (
    !state.loading &&
    !state.error &&
    (state.loadedKey !== key || Date.now() - state.loadedAt > 15000)
  )
    setTimeout(loadMessages, 0);
  const data = state.loadedKey === key ? state.data : null;
  const canSend = messagingState.canSend;
  const recipients = Object.entries(worldState.players)
    .filter(([id]) => id !== playerId)
    .sort((a, b) => a[1].name.localeCompare(b[1].name));
  const composer = canSend
    ? '<div class="row"><label>To <select id="pm-to" aria-label="Recipient"><option value="">Choose a player</option>' +
      recipients
        .map(
          ([id, player]) =>
            '<option value="' +
            escapeHtml(id) +
            '"' +
            (id === state.recipient ? " selected" : "") +
            ">" +
            escapeHtml(player.name) +
            "</option>",
        )
        .join("") +
      "</select></label></div>" +
      '<p><textarea id="pm-body" rows="4" maxlength="1000" placeholder="Write a private message" aria-label="Private message" style="width:100%;box-sizing:border-box"></textarea></p>' +
      buttonHtml("pmsend", "Send message", {}, "pri") +
      '<p class="sm mut">Up to 1,000 characters. Wait 10 seconds between messages; 60 per hour.</p>'
    : "<p>Link and verify your email in Settings to send private messages. You can still receive and read messages.</p>" +
      buttonHtml("nav", "Open Settings", { v: "settings" }, "pri");
  const messages = data?.messages
    .map((message) => {
      const incoming = message.to === playerId;
      const peer = incoming ? message.from : message.to;
      const ignored = playerState.ign?.includes(peer);
      const reported = state.reportedIds.includes(message.id);
      const reportForm =
        incoming && !reported && state.reportId === message.id
          ? '<div role="group" aria-label="Report message" style="margin-top:12px"><p>The message and your reason will be shared with staff for review.</p>' +
            '<label>Reason for reporting<textarea id="pm-report-reason" rows="3" minlength="3" maxlength="200" placeholder="Tell staff what happened" style="width:100%;box-sizing:border-box"></textarea></label>' +
            '<div class="row" style="margin-top:8px">' +
            buttonHtml("pmsubmitreport", "Submit report", {}, "pri") +
            buttonHtml("pmcancelreport", "Cancel", {}, "sm") +
            "</div></div>"
          : "";
      return (
        '<article style="border-bottom:1px solid var(--line);padding:12px 0"><div class="row"><strong>' +
        (incoming ? "From " : "To ") +
        escapeHtml(incoming ? message.fn : message.tn) +
        "</strong>" +
        (incoming && !message.read ? '<span class="stamp">Unread</span>' : "") +
        '</div><p class="sm mut">' +
        escapeHtml(new Date(message.ts).toLocaleString()) +
        "</p>" +
        '<p style="white-space:pre-wrap;overflow-wrap:anywhere">' +
        escapeHtml(message.text) +
        '</p><div class="row">' +
        (canSend && !ignored
          ? buttonHtml(
              "pmcompose",
              incoming ? "Reply" : "Message again",
              { id: peer },
              "sm",
            )
          : "") +
        (incoming && !message.read
          ? buttonHtml("pmread", "Mark read", { id: message.id }, "sm")
          : "") +
        (incoming
          ? buttonHtml(
              "pmreport",
              reported ? "Reported to staff" : "Report message",
              { id: message.id },
              "sm",
              reported,
            ) +
            buttonHtml(
              "ignore",
              ignored ? "Unblock" : "Block player",
              { id: peer, on: ignored ? "0" : "1" },
              "sm",
            )
          : "") +
        "</div>" +
        reportForm +
        "</article>"
      );
    })
    .join("");
  return (
    panel(
      "Private messages",
      '<p class="sm mut">Messages stay inside BlackFedora. Your email address is never shown to other players. Only the sender needs a verified email. Reported messages are shared with staff.</p><div class="row">' +
        buttonHtml(
          "pmfolder",
          "Inbox" +
            (messagingState.unread ? " (" + messagingState.unread + ")" : ""),
          { folder: "inbox" },
          state.folder === "inbox" ? "pri" : "",
        ) +
        buttonHtml(
          "pmfolder",
          "Sent",
          { folder: "sent" },
          state.folder === "sent" ? "pri" : "",
        ) +
        buttonHtml("pmrefresh", "Refresh", {}, "sm") +
        "</div>" +
        (state.error
          ? '<p role="alert">' + escapeHtml(state.error) + "</p>"
          : "") +
        (messages ||
          empty(
            state.loading || !data
              ? "Loading messages…"
              : "No messages here yet.",
          )) +
        (data?.next ? buttonHtml("pmolder", "Older messages", {}, "sm") : "") +
        (state.before
          ? buttonHtml(
              "pmfolder",
              "Back to newest",
              { folder: state.folder },
              "sm",
            )
          : ""),
    ) + panel("Write a message", composer)
  );
}
