import { playerState, viewState } from "../../core/state.js";
import { escapeHtml } from "../../core/dom.js";
import { empty, panel, tableWrapper } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { clock } from "../../core/clock.js";
import { loadStore } from "./actions.js";

const when = (timestamp) =>
  new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function renderStore() {
  const { data, loading, error } = viewState.store;
  if (!data && !loading && !error) setTimeout(loadStore, 0);
  if (!data)
    return panel("The Gold Store", empty(error ? escapeHtml(error) : "Unlocking the shop…"));

  const gold = playerState.gold || 0,
    owned = playerState.perks || [],
    now = clock();

  const intro = panel(
    "The Gold Store",
    '<p>You hold <b class="num">' + gold + '</b> gold.' +
      (gold < 0 ? ' <span class="bad">A refunded payment left you owing gold.</span>' : "") +
      "</p>" +
      '<p class="sm mut">Gold buys looks and conveniences. You can also sell gold to other players for cash on the Market&rsquo;s Gold tab, 14 days after buying it. It keeps the lights on in Marrow Bay.</p>' +
      (data.enabled && data.mode === "test"
        ? '<p class="sm"><span class="stamp" style="font-size:11px">Test mode</span> Payments use Stripe test cards (4242 4242 4242 4242). No real money moves.</p>'
        : ""),
  );

  const packs = panel(
    "Buy gold",
    (data.enabled
      ? ""
      : '<p class="mut sm">Buying gold is not switched on yet. Check back soon.</p>') +
      '<div class="store-grid">' +
      data.packs
        .map(
          (pack) =>
            '<div class="store-card"><b>' + escapeHtml(pack.n) + '</b><span class="big num">' + pack.gold + " gold</span>" +
            (pack.tag ? '<span class="sm good">' + escapeHtml(pack.tag) + "</span>" : '<span class="sm">&nbsp;</span>') +
            buttonHtml("buygold", escapeHtml(pack.price), { id: pack.id }, "pri", !data.enabled) +
            "</div>",
        )
        .join("") +
      '</div><p class="sm mut">Payment is handled by Stripe. Your card details never reach this server. Stripe uses its own checkout cookies; see our <a href="/cookies.html">cookie policy</a>.</p>',
  );

  const itemCard = (id, item, extra, disabledReason) =>
    '<div class="store-card"><b>' + escapeHtml(item.n) + '</b><span class="sm">' + escapeHtml(item.tx) + "</span>" +
    (extra || "") +
    (disabledReason
      ? '<span class="sm mut">' + disabledReason + "</span>"
      : buttonHtml("shop", item.gold + " gold", { id, g: item.gold, n: item.n }, gold >= item.gold ? "pri" : "", gold < item.gold)) +
    "</div>";

  const items = data.items;
  const services = panel(
    "Conveniences",
    '<div class="store-grid">' +
      itemCard("papers", items.papers,
        '<label class="sm">New alias<input id="storealias" maxlength="16" placeholder="' + escapeHtml(playerState.name) + '"></label>') +
      itemCard("lawyer", items.lawyer, "", playerState.jail > now ? "" : "Only while you are in jail.") +
      itemCard("doctor", items.doctor, "", playerState.hosp > now ? "" : "Only while you are in hospital.") +
      "</div>",
  );

  const titleIds = Object.keys(data.titles);
  const ownedTitles = titleIds.filter((key) => owned.includes("t_" + key));
  const cosmetics = panel(
    "Cosmetics",
    '<div class="store-grid">' +
      itemCard("gild", items.gild, '<span class="gild">' + escapeHtml(playerState.name) + "</span>",
        owned.includes("gild") ? "Owned" : "") +
      titleIds
        .map((key) =>
          itemCard("t_" + key, items["t_" + key], '<span class="ttl">' + escapeHtml(data.titles[key]) + "</span>",
            owned.includes("t_" + key) ? "Owned" : ""),
        )
        .join("") +
      "</div>" +
      (ownedTitles.length
        ? '<h3>Your title</h3><div class="seg" role="group" aria-label="Title shown under your name">' +
          buttonHtml("settitle", "None", { id: "" }, playerState.title ? "" : "on") +
          ownedTitles
            .map((key) => buttonHtml("settitle", escapeHtml(data.titles[key]), { id: key }, playerState.title === key ? "on" : ""))
            .join("") +
          "</div>"
        : ""),
  );

  const history = data.purchases.length
    ? panel(
        "Your purchases",
        tableWrapper(
          '<table class="tbl"><tbody>' +
            data.purchases
              .map(
                (purchase) =>
                  '<tr><td class="mut">' + when(purchase.ts) + "</td><td>" + purchase.gold + ' gold</td><td class="num">' +
                  escapeHtml(purchase.price) + "</td><td>" + (purchase.st === "refunded" ? '<span class="bad">refunded</span>' : "paid") + "</td></tr>",
              )
              .join("") +
            "</tbody></table>",
        ),
      )
    : "";

  return intro + packs + '<div class="cols">' + services + cosmetics + "</div>" + history;
}

export { renderStore };
