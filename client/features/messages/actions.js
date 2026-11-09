import { performAction, requestApi } from "../../core/api.js";
import { inputValue } from "../../core/dom.js";
import { failureResult } from "../../core/results.js";
import { playerChoices, selectedEntity } from "../../components/entity-picker.js";
import {
  playerId,
  messagingState,
  uiCallbacks,
  viewState,
} from "../../core/state.js";

export async function loadMessages() {
  const state = viewState.messages;
  if (state.loading) return;
  const { folder, before, revision } = state;
  const owner = playerId;
  const key = folder + ":" + before;
  state.loading = true;
  try {
    const data = await requestApi(
      "GET",
      "/api/messages?folder=" +
        folder +
        (before ? "&before=" + encodeURIComponent(before) : ""),
    );
    if (owner !== playerId || key !== state.folder + ":" + state.before) return;
    state.data = data;
    state.loadedKey = key;
    state.loadedAt = revision === state.revision ? Date.now() : 0;
    state.error = "";
    Object.assign(messagingState, {
      canSend: data.canSend,
      unread: data.unread,
    });
  } catch {
    if (owner === playerId)
      state.error = "Could not load your messages. Try Refresh.";
  } finally {
    state.loading = false;
    uiCallbacks.render();
  }
}

const changeFolder = (folder) => {
  viewState.messages.reportId = "";
  viewState.messages.folder = folder;
  viewState.messages.before = "";
  viewState.messages.error = "";
  viewState.messages.loadedAt = 0;
  uiCallbacks.render();
};

export const messageActions = {
  pmcompose: (data) => {
    viewState.messages.recipient = data.id;
    viewState.currentTab = "messages";
    viewState.navOpen = false;
    viewState.resetInputIds = ["pm-to", "pm-body"];
    uiCallbacks.render();
  },
  pmfolder: (data) => changeFolder(data.folder === "sent" ? "sent" : "inbox"),
  pmolder: () => {
    if (!viewState.messages.data?.next) return;
    viewState.messages.before = viewState.messages.data.next;
    viewState.messages.reportId = "";
    viewState.messages.error = "";
    viewState.messages.loadedAt = 0;
    uiCallbacks.render();
  },
  pmrefresh: () => {
    viewState.messages.error = "";
    viewState.messages.before = "";
    viewState.messages.loadedAt = 0;
    return loadMessages();
  },
  pmsend: async () => {
    const recipientId = selectedEntity("pm-to", playerChoices());
    if (!recipientId) return failureResult("Choose a player from the suggestions.");
    const result = await performAction("pmsend", {
      tid: recipientId,
      text: inputValue("pm-body"),
    });
    if (result.ok) {
      viewState.resetInputIds = ["pm-body"];
      changeFolder("sent");
      await loadMessages();
    }
    return result;
  },
  pmread: async (data) => {
    const result = await performAction("pmread", { id: data.id });
    if (result.ok) await loadMessages();
    return result;
  },
  pmreport: (data) => {
    viewState.messages.reportId = data.id;
    viewState.resetInputIds = ["pm-report-reason"];
    uiCallbacks.render();
  },
  pmcancelreport: () => {
    viewState.messages.reportId = "";
    uiCallbacks.render();
  },
  pmsubmitreport: async () => {
    const pmid = viewState.messages.reportId;
    const why = inputValue("pm-report-reason").trim();
    if (!pmid) return null;
    if (why.length < 3 || why.length > 200)
      return failureResult("Describe what happened in 3 to 200 characters.");
    const result = await performAction("report", { pmid, why });
    if (result.ok) {
      viewState.messages.reportedIds.push(pmid);
      viewState.messages.reportId = "";
      uiCallbacks.render();
    }
    return result;
  },
};
