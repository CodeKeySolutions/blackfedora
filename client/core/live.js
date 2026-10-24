import { refreshPlayer, refreshWorld } from "./refresh.js";

let playerRefreshTimer = 0;

let worldRefreshTimer = 0;

let pendingWorldTopics = new Set();

function queueRefresh(topics, refreshCurrentPlayer) {
  topics.forEach((topic) => pendingWorldTopics.add(topic));
  if (!worldRefreshTimer && pendingWorldTopics.size)
    worldRefreshTimer = setTimeout(() => {
      const topic = [...pendingWorldTopics];
      pendingWorldTopics.clear();
      worldRefreshTimer = 0;
      refreshWorld(topic).catch(() => {});
    }, 150);
  if (refreshCurrentPlayer && !playerRefreshTimer)
    playerRefreshTimer = setTimeout(() => {
      playerRefreshTimer = 0;
      refreshPlayer().catch(() => {});
    }, 150);
}

function listenForWorldChanges() {
  if (!window.EventSource) return;
  const eventSource = new EventSource("/api/events");
  eventSource.addEventListener("change", (event) => {
    try {
      const change = JSON.parse(event.data);
      queueRefresh(change.t || [], !!change.me);
    } catch (error) {}
  });
  eventSource.onopen = () => {
    refreshWorld().catch(() => {});
    refreshPlayer().catch(() => {});
  };
}

export { listenForWorldChanges };
