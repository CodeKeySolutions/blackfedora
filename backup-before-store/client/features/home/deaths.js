import { worldState } from "../../core/state.js";
import { escapeHtml } from "../../core/dom.js";
import { empty, panel } from "../../components/layout.js";

const SHOWN = 25;

const startOfToday = () => {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  return midnight.getTime();
};

const timeOfDay = (timestamp) =>
  new Date(timestamp).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  });

function cause(death) {
  const by = "<b>" + escapeHtml(death.byn) + "</b>";
  if (death.k === "mug")
    return "Mugged by " + by + (death.w ? " with " + escapeHtml(death.w) : "");
  if (death.k === "fight")
    return "Picked a fight with " + by + " and lost";
  return "Botched a job" + (death.x ? ": " + escapeHtml(death.x) : "");
}

/** Everyone knocked out since midnight on this device's clock, newest first. */
function todaysDeaths() {
  const since = startOfToday();
  return (worldState.deaths || []).filter((death) => death.ts >= since);
}

function renderDeaths() {
  const deaths = todaysDeaths();
  const rows = deaths
    .slice(0, SHOWN)
    .map(
      (death) =>
        '<li><span class="t num">' +
        timeOfDay(death.ts) +
        '</span><span class="who">' +
        escapeHtml(death.n) +
        '</span><span class="how">' +
        cause(death) +
        "</span></li>",
    )
    .join("");
  return panel(
    "Today's deaths",
    deaths.length
      ? '<ul class="obits">' +
          rows +
          "</ul>" +
          (deaths.length > SHOWN
            ? '<p class="mut sm">And ' + (deaths.length - SHOWN) + " more.</p>"
            : "")
      : empty("Nobody has been put down today. Yet."),
    deaths.length + (deaths.length === 1 ? " death" : " deaths"),
  );
}

export { renderDeaths, todaysDeaths };
