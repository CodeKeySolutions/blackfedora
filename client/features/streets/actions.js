import { performAction } from "../../core/api.js";
import { playerState, uiCallbacks } from "../../core/state.js";

const hustle = (districtId) => performAction("hustle", { d: districtId });

const crime = (crimeId, districtId) =>
  performAction("crime", { id: crimeId, d: districtId });

const streetsActions = {
  dist: (actionData) => {
    playerState.dist = actionData.id;
    uiCallbacks.render();
  },
  hustle: () => hustle(playerState.dist),
  crime: (actionData) => crime(actionData.id, playerState.dist),
};

export { streetsActions };
