import { requestApi } from "../../core/api.js";
import { failureResult } from "../../core/results.js";
import { inputValue } from "../../core/dom.js";
import { uiCallbacks, viewState, messagingState } from "../../core/state.js";
import { applyTheme } from "../../core/theme.js";

async function loadSettings() {
  if (viewState.settings.loading) return;
  viewState.settings.loading = true;
  try {
    viewState.settings.data = await requestApi("GET", "/api/settings");
    viewState.settings.error = "";
  } catch (error) {
    viewState.settings.error =
      error.status === 404
        ? "Set up a username and password first."
        : "Could not load your settings.";
  } finally {
    viewState.settings.loading = false;
    uiCallbacks.render();
  }
}

async function saveSetting(actionName, actionArguments, clearInputIds) {
  try {
    const response = await requestApi("POST", "/api/settings", {
      a: actionName,
      args: actionArguments,
    });
    if (response.settings) {
      viewState.settings.data = response.settings;
      messagingState.canSend = !!(
        response.settings.email && response.settings.verified
      );
    }
    if (response.result.ok) viewState.resetInputIds = clearInputIds || [];
    uiCallbacks.render();
    return response.result;
  } catch (error) {
    if (error.status === 401 || error.code === "banned") location.reload();
    return failureResult(
      error.code === "slow_down"
        ? "Too many tries. Wait a minute and try again."
        : "That did not save. Try again.",
    );
  }
}

const settingsActions = {
  resendverification: () => saveSetting("resendVerification", {}),
  settheme: async (actionData) => {
    const previous = viewState.settings.data && viewState.settings.data.theme;
    applyTheme(actionData.v);
    if (viewState.settings.data) viewState.settings.data.theme = actionData.v;
    uiCallbacks.render();
    const result = await saveSetting("theme", { theme: actionData.v });
    if (!result.ok && previous) applyTheme(previous);
    return result.ok ? null : result;
  },
  setemail: () =>
    saveSetting(
      "email",
      { email: inputValue("setemail"), password: inputValue("setemailpw") },
      ["setemail", "setemailpw"],
    ),
  unsetemail: () => {
    if (!inputValue("setemailpw"))
      return failureResult("Enter your current password to remove the email.");
    return saveSetting(
      "email",
      { email: "", password: inputValue("setemailpw") },
      ["setemailpw"],
    );
  },
  setpassword: () => {
    const newPassword = inputValue("setnewpw");
    if (newPassword !== inputValue("setnewpw2"))
      return failureResult("The new passwords do not match.");
    return saveSetting(
      "password",
      { password: inputValue("setoldpw"), newPassword },
      ["setoldpw", "setnewpw", "setnewpw2"],
    );
  },
};

export { settingsActions, loadSettings };
