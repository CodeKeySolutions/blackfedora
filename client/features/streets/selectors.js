import * as sharedRules from "../../shared/index.js";
import { playerState, worldState } from "../../core/state.js";
import { currentFamilyId } from "../family/selectors.js";
import { clock } from "../../core/clock.js";

const crimeBlock = (crime) => sharedRules.crimeBlock(playerState, crime);

const crimeProbability = (crime, districtId, now) =>
  sharedRules.crimeP(
    playerState,
    worldState,
    currentFamilyId(),
    crime,
    districtId,
    now || clock(),
  );

export { crimeBlock, crimeProbability };
