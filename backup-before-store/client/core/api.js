import { legacyToken, setPlayerState, uiCallbacks } from "./state.js";
import { synchronizeClock } from "./clock.js";
import { failureResult } from "./results.js";

async function requestApi(method, path, body) {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    headers: Object.assign(
      { "content-type": "application/json" },
      legacyToken ? { authorization: "Bearer " + legacyToken } : {},
    ),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const serverTime = response.headers.get("x-server-time");
  if (serverTime) synchronizeClock(serverTime);
  let responseBody = null;
  try {
    responseBody = await response.json();
  } catch (error) {}
  if (!response.ok) {
    const requestError = new Error(
      (responseBody && (responseBody.msg || responseBody.error)) ||
        "http " + response.status,
    );
    requestError.status = response.status;
    requestError.code = responseBody && responseBody.error;
    throw requestError;
  }
  return responseBody;
}

async function performAction(actionName, actionArguments) {
  const requestId =
    (crypto.randomUUID && crypto.randomUUID()) ||
    String(Math.random()).slice(2) + Date.now();
  try {
    const actionResponse = await requestApi("POST", "/api/act", {
      a: actionName,
      args: actionArguments || {},
      rid: requestId,
    });
    setPlayerState(actionResponse.state);
    uiCallbacks.render();
    return actionResponse.result;
  } catch (error) {
    if (error.status === 401 || error.code === "banned") {
      location.reload();
      return failureResult("Signed out.");
    }
    return failureResult(
      error.code === "slow_down"
        ? "Slow down a little."
        : "The city did not answer. Try again.",
    );
  }
}

export { requestApi, performAction };
