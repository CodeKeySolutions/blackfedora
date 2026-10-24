import { formatDuration } from "../core/rules.js";
import { clock } from "../core/clock.js";

const until = (timestamp) =>
  '<span class="num" data-until="' +
  timestamp +
  '">' +
  formatDuration(timestamp - clock()) +
  "</span>";

export { until };
