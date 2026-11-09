import { performAction } from "../../core/api.js";
import { uiCallbacks, viewState } from "../../core/state.js";
import { inputNumber, inputValue } from "../../core/dom.js";

const mug = (targetPlayerId, approach) =>
  performAction("mug", { tid: targetPlayerId, approach });

const postBounty = (targetPlayerId, amount) =>
  performAction("bounty", { tid: targetPlayerId, amt: amount });

const cancelBounty = (bountyId) => performAction("uncbounty", { id: bountyId });

const playersActions = {
  selp: (actionData) => {
    viewState.selectedPlayerId = actionData.id;
    uiCallbacks.render();
  },
  mug: (actionData) => mug(actionData.id, inputValue("combat-approach")),
  stance: () =>
    performAction("stance", { stance: inputValue("combat-stance") }),
  bounty: (actionData) => postBounty(actionData.id, inputNumber("bamt")),
  uncbounty: (actionData) => cancelBounty(actionData.id),
  reportplayer: (actionData) => {
    const why = prompt("What did this player do?");
    if (why === null) return null;
    return performAction("report", { tid: actionData.id, why });
  },
  ignore: (actionData) =>
    performAction("ignore", { tid: actionData.id, on: actionData.on === "1" }),
};

const handlePlayerFilterInput = (event) => {
  if (event.target.id === "pf") {
    viewState.playerFilter = event.target.value;
    uiCallbacks.render();
  }
};

export { playersActions, handlePlayerFilterInput };
