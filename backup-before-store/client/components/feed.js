import { escapeHtml } from "../core/dom.js";
import { ago } from "../core/clock.js";

function feedRow(entry) {
  return (
    '<li><span class="k">' +
    escapeHtml(entry.k) +
    '</span><span class="x">' +
    escapeHtml(entry.x) +
    '</span><span class="t">' +
    ago(entry.ts) +
    "</span></li>"
  );
}

export { feedRow };
