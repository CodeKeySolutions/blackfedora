import { uiCallbacks, viewState } from "../../core/state.js";
import { failureResult, successResult } from "../../core/results.js";
import { performAction, requestApi } from "../../core/api.js";
import { cleanArt } from "../../components/art/figure.js";
import { inputValue } from "../../core/dom.js";

async function drawArt(kind, description) {
  description = String(description || "")
    .replace(/[<>"`\\]/g, "")
    .trim()
    .slice(0, 140);
  if (viewState.drawingKind)
    return failureResult("The artist is already working.");
  if (description.length < 4)
    return failureResult("Describe it in a few words first.");
  viewState.drawingKind = kind;
  uiCallbacks.render();
  try {
    const response = await requestApi("POST", "/api/art/draw", {
        kind,
        desc: description,
      }),
      artMarkup = cleanArt(response.inner);
    if (!artMarkup)
      return failureResult(
        "The sketch came out unusable. Try again or reword it.",
      );
    viewState.artDrafts[kind] = artMarkup;
    return successResult("Sketch ready. Keep it or try again.");
  } catch (error) {
    return failureResult(
      error.code === "slow_down"
        ? "The artist needs a moment. Try again in a few seconds."
        : error.code === "art_disabled"
          ? "The art studio is switched off on this server."
          : error.code === "unusable"
            ? "The sketch came out unusable. Try again or reword it."
            : "The artist could not draw that. Try again.",
    );
  } finally {
    viewState.drawingKind = "";
    uiCallbacks.render();
  }
}

async function saveArt(kind) {
  const artMarkup = viewState.artDrafts[kind];
  if (!artMarkup) return failureResult("Draw something first.");
  const result = await performAction("artuse", { kind, inner: artMarkup });
  if (result.ok) viewState.artDrafts[kind] = "";
  uiCallbacks.render();
  return result;
}

function clearArt(kind) {
  return performAction("artclear", { kind });
}

const artActions = {
  artdraw: (actionData) => {
    drawArt(actionData.kind, inputValue("artd-" + actionData.kind)).then(
      (result) => {
        if (result && result.msg)
          uiCallbacks.toast(result.msg, result.ok ? "ok" : "bad");
      },
    );
    return null;
  },
  artuse: (actionData) => saveArt(actionData.kind),
  artclear: (actionData) => clearArt(actionData.kind),
};

export { artActions };
