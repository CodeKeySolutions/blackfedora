import { requestApi } from "./api.js";
import {
  setCurrentPlayer,
  uiCallbacks,
  worldState,
  viewState,
} from "./state.js";
import { clock } from "./clock.js";

let playerRefreshInProgress = false;

async function refreshPlayer() {
  if (playerRefreshInProgress) return;
  playerRefreshInProgress = true;
  try {
    const playerResponse = await requestApi("GET", "/api/me");
    setCurrentPlayer(playerResponse);
    viewState.messages.loadedAt = 0;
    viewState.messages.revision++;
    uiCallbacks.render();
    return playerResponse;
  } finally {
    playerRefreshInProgress = false;
  }
}

let lastPlayerRefreshAt = 0;

function refreshPlayerSoon() {
  if (clock() - lastPlayerRefreshAt < 3000) return;
  lastPlayerRefreshAt = clock();
  refreshPlayer().catch(() => {});
}

async function refreshWorld(topics) {
  const worldResponse = await requestApi(
    "GET",
    "/api/world" +
      (topics && topics.length ? "?topics=" + topics.join(",") : ""),
  );
  for (const [topic, topicData] of Object.entries(worldResponse))
    worldState[topic] = topicData;
  uiCallbacks.render();
}

export { refreshWorld, refreshPlayer, refreshPlayerSoon };
