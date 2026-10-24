import { requestApi } from "../../core/api.js";
import { performAction } from "../../core/api.js";
import { failureResult } from "../../core/results.js";
import { inputValue } from "../../core/dom.js";
import { uiCallbacks, viewState } from "../../core/state.js";
import { refreshPlayer } from "../../core/refresh.js";

async function loadStore() {
  if (viewState.store.loading) return;
  viewState.store.loading = true;
  try {
    viewState.store.data = await requestApi("GET", "/api/store");
    viewState.store.error = "";
  } catch (error) {
    viewState.store.error = "Could not open the store.";
  } finally {
    viewState.store.loading = false;
    uiCallbacks.render();
  }
}

/** Runs a gold purchase through the normal action endpoint, then reloads the store's balances. */
async function spend(actionName, actionArguments) {
  const result = await performAction(actionName, actionArguments);
  if (result.ok) await loadStore();
  return result;
}

/** Called once at startup when the browser comes back from Stripe Checkout (?store=paid&purchase=...). */
async function handleCheckoutReturn() {
  const params = new URLSearchParams(location.search);
  const outcome = params.get("store");
  if (!outcome) return;
  history.replaceState(null, "", location.pathname);
  viewState.currentTab = "store";
  if (outcome === "cancelled") {
    uiCallbacks.toast("Checkout cancelled. Nothing was charged.", "bad");
    return;
  }
  const purchaseId = params.get("purchase");
  if (outcome !== "paid" || !purchaseId) return;
  try {
    const response = await requestApi("POST", "/api/store", {
      a: "confirm",
      args: { id: purchaseId },
    });
    if (response.store) viewState.store.data = response.store;
    await refreshPlayer().catch(() => {});
    uiCallbacks.toast(response.result.msg, response.result.ok ? "ok" : "bad");
  } catch {
    uiCallbacks.toast("Payment received. Your gold arrives as soon as Stripe confirms it.", "ok");
  }
  uiCallbacks.render();
}

const storeActions = {
  buygold: async (actionData) => {
    try {
      const response = await requestApi("POST", "/api/store", {
        a: "checkout",
        args: { pack: actionData.id },
      });
      if (!response.result.ok) return response.result;
      location.assign(response.url);
      return null;
    } catch (error) {
      if (error.status === 401 || error.code === "banned") location.reload();
      return failureResult(
        error.code === "slow_down"
          ? "Slow down a little."
          : "The payment desk did not answer. Try again.",
      );
    }
  },
  shop: (actionData) => {
    if (actionData.id === "papers") {
      const name = inputValue("storealias").trim();
      if (!name) return failureResult("Type the new alias first.");
      if (!confirm("Change your alias to " + name + " for " + actionData.g + " gold?")) return null;
      return spend("shop", { id: "papers", name });
    }
    if (!confirm("Spend " + actionData.g + " gold on " + actionData.n + "?")) return null;
    return spend("shop", { id: actionData.id });
  },
  settitle: (actionData) => spend("title", { id: actionData.id || "" }),
};

export { storeActions, loadStore, handleCheckoutReturn };
