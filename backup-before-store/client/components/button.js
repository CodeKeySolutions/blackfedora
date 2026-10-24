import { dataAttributes } from "../core/dom.js";

const buttonHtml = (action, text, attributes, className, disabled) =>
  '<button class="btn ' +
  (className || "") +
  '" type="button" data-a="' +
  action +
  '" ' +
  dataAttributes(attributes) +
  (disabled ? " disabled" : "") +
  ">" +
  text +
  "</button>";

export { buttonHtml };
