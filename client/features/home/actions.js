import { requestApi } from "../../core/api.js";
import { failureResult } from "../../core/results.js";
import { inputValue } from "../../core/dom.js";
import { uiCallbacks, viewState } from "../../core/state.js";
import { refreshWorld } from "../../core/refresh.js";

async function performNewsAction(actionName, actionArguments) {
  try {
    const response = await requestApi("POST", "/api/news", {
      a: actionName,
      args: actionArguments,
    });
    if (response.result.ok) await refreshWorld(["news"]);
    return response.result;
  } catch (error) {
    if (error.status === 401 || error.code === "banned") location.reload();
    return failureResult(
      error.code === "slow_down" ? "Slow down a little." : error.message,
    );
  }
}

const newsActions = {
  newspost: async () => {
    const result = await performNewsAction("post", {
      title: inputValue("newstitle"),
      body: inputValue("newsbody"),
    });
    if (result.ok) {
      viewState.resetInputIds = ["newstitle", "newsbody"];
      viewState.newsDeskOpen = false;
    }
    return result;
  },
  newsremove: (actionData) => {
    if (!confirm("Pull this article from the paper?")) return null;
    return performNewsAction("remove", { id: actionData.id });
  },
  newsdesk: () => {
    viewState.newsDeskOpen = !viewState.newsDeskOpen;
    uiCallbacks.render();
    return null;
  },
  newsread: (actionData) => {
    viewState.newsOpen[actionData.id] = !viewState.newsOpen[actionData.id];
    uiCallbacks.render();
    return null;
  },
};

export { newsActions };
