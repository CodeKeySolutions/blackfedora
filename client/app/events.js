import { shellActions } from "./navigation.js";
import { actionHandlers, featureEvents } from "../features/index.js";
import { uiCallbacks } from "../core/state.js";

let actionInProgress = false;

const handleActionClick = async (event) => {
  const button = event.target.closest("[data-a]");
  if (!button || button.disabled || actionInProgress) return;
  const handler =
    shellActions[button.dataset.a] || actionHandlers[button.dataset.a];
  if (!handler) return;
  event.preventDefault();
  actionInProgress = true;
  try {
    const result = await handler(button.dataset);
    if (result && result.msg)
      uiCallbacks.toast(result.msg, result.ok ? "ok" : "bad");
  } catch (error) {
    console.error(error);
    uiCallbacks.toast("That did not go through. Try again.", "bad");
  } finally {
    actionInProgress = false;
  }
};

let eventsBound = false;
function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;
  document.addEventListener("click", handleActionClick);
  for (const [type, handler] of featureEvents)
    document.addEventListener(type, handler);
}

export { bindEvents };
