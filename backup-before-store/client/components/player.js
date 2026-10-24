import { escapeHtml } from "../core/dom.js";

const familyTagHtml = (tag) =>
  tag ? '<span class="ftag">' + escapeHtml(tag) + "</span>" : "";

export { familyTagHtml };
