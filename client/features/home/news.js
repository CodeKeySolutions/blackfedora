import {
  canWriteNews,
  isStaff,
  playerId,
  viewState,
  worldState,
} from "../../core/state.js";
import { ago } from "../../core/clock.js";
import { escapeHtml } from "../../core/dom.js";
import { buttonHtml } from "../../components/button.js";

const TEASER_LENGTH = 260;

const dateLine = (timestamp) =>
  new Date(timestamp).toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

/** Blank lines start a new paragraph; single line breaks stay as breaks. */
const paragraphs = (text) =>
  text
    .split(/\n{2,}/)
    .map((paragraph) => "<p>" + escapeHtml(paragraph).replace(/\n/g, "<br>") + "</p>")
    .join("");

const teaser = (text) => {
  const cut = text.slice(0, TEASER_LENGTH);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 120)).replace(/[\s,.;:]+$/, "") + "…";
};

function byline(article) {
  const canPull = isStaff() || (article.by === playerId && canWriteNews());
  return (
    '<div class="byline"><span>By ' +
    escapeHtml(article.byn) +
    '</span><span class="num">' +
    ago(article.ts) +
    "</span>" +
    (canPull
      ? buttonHtml("newsremove", "Pull", { id: article.id }, "sm link")
      : "") +
    "</div>"
  );
}

function articleHtml(article, lead) {
  const long = article.body.length > TEASER_LENGTH + 40,
    open = lead || !long || viewState.newsOpen[article.id];
  return (
    '<article class="story' +
    (lead ? " lead" : "") +
    '"><h3>' +
    escapeHtml(article.title) +
    "</h3>" +
    byline(article) +
    '<div class="copy' +
    (lead && article.body.length > 700 ? " multi" : "") +
    '">' +
    (open ? paragraphs(article.body) : "<p>" + escapeHtml(teaser(article.body)) + "</p>") +
    "</div>" +
    (!lead && long
      ? buttonHtml(
          "newsread",
          open ? "Fold it up" : "Continue reading",
          { id: article.id },
          "sm link",
        )
      : "") +
    "</article>"
  );
}

function deskHtml() {
  return (
    '<div class="desk"><h3>At the desk</h3>' +
    '<input id="newstitle" maxlength="90" placeholder="Headline" aria-label="Headline">' +
    '<textarea id="newsbody" maxlength="3000" rows="8" placeholder="Write the story. Leave a blank line between paragraphs." aria-label="Article"></textarea>' +
    '<div class="row"><span class="mut sm">Goes on the front page for every player, under your alias. The word filter applies and links are refused.</span>' +
    '<span class="r">' +
    buttonHtml("newsdesk", "Cancel") +
    buttonHtml("newspost", "Send to press", {}, "pri") +
    "</span></div></div>"
  );
}

/** The Marrow Bay Ledger: the newspaper on the home page. */
function renderNewspaper() {
  const articles = worldState.news || [],
    writer = canWriteNews(),
    [lead, ...rest] = articles;
  return (
    '<section class="paper" aria-label="The Marrow Bay Fedora">' +
    '<header class="masthead"><div class="mh-ear"><span>Vol. VII · Marrow Bay</span><span>Price two cents</span></div>' +
    '<h2 class="mh-name">The Marrow Bay Fedora</h2>' +
    '<div class="mh-rule"><span>' +
    dateLine(lead ? lead.ts : Date.now()) +
    '</span><span class="mh-motto">All the news the Families allow</span><span>' +
    (writer && !viewState.newsDeskOpen
      ? buttonHtml("newsdesk", "Write an article", {}, "sm")
      : "Late city edition") +
    "</span></div></header>" +
    (writer && viewState.newsDeskOpen ? deskHtml() : "") +
    (lead
      ? articleHtml(lead, true) +
        (rest.length
          ? '<div class="stories">' +
            rest.map((article) => articleHtml(article, false)).join("") +
            "</div>"
          : "")
      : '<p class="stop">The presses are quiet. No news has come in yet.</p>') +
    "</section>"
  );
}

export { renderNewspaper };
