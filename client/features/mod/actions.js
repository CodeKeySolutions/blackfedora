import { requestApi } from "../../core/api.js";
import { failureResult } from "../../core/results.js";
import { inputValue } from "../../core/dom.js";
import { uiCallbacks, viewState, worldState } from "../../core/state.js";
import { playerChoices, familyChoices, selectedEntity } from "../../components/entity-picker.js";

async function loadModOverview() {
  if (viewState.mod.loading) return;
  viewState.mod.loading = true;
  try {
    viewState.mod.data = await requestApi("GET", "/api/mod");
    viewState.mod.error = "";
  } catch (error) {
    viewState.mod.error =
      error.status === 403 ? "Staff only." : "Could not load the mod desk.";
  } finally {
    viewState.mod.loading = false;
    uiCallbacks.render();
  }
}

async function loadInspector(targetId) {
  if (!targetId) return failureResult("Choose a player from the suggestions.");
  try {
    viewState.mod.inspect = await requestApi(
      "GET",
      "/api/mod/player?uid=" + encodeURIComponent(targetId),
    );
  } catch (error) {
    return failureResult(error.message);
  }
  uiCallbacks.render();
  return null;
}

async function performModAction(actionName, actionArguments) {
  if ("uid" in actionArguments && !actionArguments.uid)
    return failureResult("Choose a player from the suggestions.");
  if ("fid" in actionArguments && !actionArguments.fid)
    return failureResult("Choose a family from the suggestions.");
  try {
    const response = await requestApi("POST", "/api/mod", {
      a: actionName,
      args: actionArguments,
    });
    if (response.result.ok) {
      viewState.resetInputIds = ["modreason", "modname", "modfamname", "modwords", "modlinks", "modcash", "modip"];
      await loadModOverview();
      if (viewState.mod.inspect) await loadInspector(viewState.mod.inspect.uid);
    }
    return response.result;
  } catch (error) {
    if (error.status === 401 || error.code === "banned") location.reload();
    return failureResult(
      error.code === "slow_down" ? "Slow down a little." : error.message,
    );
  }
}

const reason = () => inputValue("modreason");
const target = (actionData = {}) =>
  actionData.id || selectedEntity("modplayer", playerChoices(true));
const hours = () => +inputValue("modhours");

const modActions = {
  modrefresh: () => loadModOverview(),
  modban: (actionData) => {
    const banHours = hours();
    if (!confirm(banHours ? "Ban for " + banHours + " hours?" : "Ban permanently?"))
      return null;
    return performModAction("ban", {
      uid: target(actionData),
      hours: banHours,
      ips: inputValue("modbanips") === "yes",
      reason: reason(),
    });
  },
  modunban: (actionData) =>
    performModAction("unban", { uid: target(actionData), reason: reason() }),
  modmute: (actionData) =>
    performModAction("mute", {
      uid: target(actionData),
      hours: hours(),
      reason: reason(),
    }),
  modunmute: (actionData) =>
    performModAction("unmute", { uid: target(actionData), reason: reason() }),
  modrename: (actionData) =>
    performModAction("rename", {
      uid: target(actionData),
      name: inputValue("modname"),
      reason: reason(),
    }),
  modfamrename: () =>
    performModAction("famrename", {
      fid: selectedEntity("modfam", familyChoices()),
      name: inputValue("modfamname"),
      clearMotto: inputValue("modmotto") === "clear",
      reason: reason(),
    }),
  modrole: (actionData) =>
    performModAction("role", {
      uid: target(actionData),
      on: actionData.on === "1",
      role: actionData.role,
      reason: reason(),
    }),
  modpick: (actionData) => {
    const input = document.getElementById("modplayer");
    if (input) input.value = worldState.players[actionData.id]?.name || actionData.id;
    return loadInspector(actionData.id);
  },
  modinspect: () => loadInspector(target()),
  modcloseinspect: () => {
    viewState.mod.inspect = null;
    uiCallbacks.render();
    return null;
  },
  modclearart: (actionData) =>
    performModAction("clearart", { uid: target(actionData), reason: reason() }),
  modclearcrest: () =>
    performModAction("clearcrest", { fid: selectedEntity("modfam", familyChoices()), reason: reason() }),
  modundo: (actionData) => {
    if (!confirm("Reverse this trade? Cash and goods go back to where they came from.")) return null;
    return performModAction("undo", { id: actionData.id, reason: reason() });
  },
  modtakeitem: (actionData) => {
    const count = prompt("How many to take? (they hold " + actionData.n + ")", actionData.n);
    if (count === null) return null;
    return performModAction("takeitem", {
      uid: actionData.uid,
      key: actionData.key,
      n: +count,
      reason: reason(),
    });
  },
  modadjust: (actionData) =>
    performModAction("adjust", {
      uid: actionData.id,
      cash: +inputValue("modcash"),
      reason: reason(),
    }),
  modflagged: () => {
    viewState.mod.flaggedOnly = !viewState.mod.flaggedOnly;
    uiCallbacks.render();
  },
  modgoldfreeze: (actionData) =>
    performModAction("goldfreeze", { uid: actionData.id, on: actionData.on === "1", reason: reason() }),
  modgold: (actionData) =>
    performModAction("gold", {
      uid: actionData.id,
      gold: +inputValue("modgoldamt"),
      reason: reason(),
    }),
  modipban: (actionData) =>
    performModAction("ipban", { ip: actionData.ip || inputValue("modip"), reason: reason() }),
  modipunban: (actionData) =>
    performModAction("ipunban", { ip: actionData.ip, reason: reason() }),
  modresolve: (actionData) =>
    performModAction("resolve", { id: actionData.id, reason: reason() }),
  modfilter: () =>
    performModAction("filter", {
      words: inputValue("modwords"),
      links: inputValue("modlinks") !== "allow",
      reason: reason(),
    }),
  moddelchat: (actionData) => {
    const why = prompt("Why remove this message?");
    if (why === null) return null;
    return performModAction("delchat", { id: actionData.id, reason: why });
  },
};


export { modActions, loadModOverview };
