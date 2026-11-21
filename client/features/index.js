import { homeFeature } from "./home/index.js";
import { streetsFeature } from "./streets/index.js";
import { workshopFeature } from "./workshop/index.js";
import { stashFeature } from "./stash/index.js";
import { marketFeature } from "./market/index.js";
import { playersFeature } from "./players/index.js";
import { familyFeature } from "./family/index.js";
import { wireFeature } from "./wire/index.js";
import { messagesFeature } from "./messages/index.js";
import { ranksFeature } from "./ranks/index.js";
import { downtownFeature } from "./downtown/index.js";
import { authFeature } from "./auth/index.js";
import { artFeature } from "./art/index.js";
import { modFeature } from "./mod/index.js";
import { settingsFeature } from "./settings/index.js";
import { storeFeature } from "./store/index.js";
import { prisonFeatures } from "./prison/index.js";
import { hospitalFeature } from "./hospital/index.js";

const featureDefinitions = [
  homeFeature,
  streetsFeature,
  workshopFeature,
  stashFeature,
  marketFeature,
  playersFeature,
  familyFeature,
  wireFeature,
  messagesFeature,
  ranksFeature,
  downtownFeature,
  // prisonFeatures,
  // hospitalFeature,
  authFeature,
  artFeature,
  modFeature,
  storeFeature,
  settingsFeature,

];
const views = Object.fromEntries(
  featureDefinitions
    .filter((feature) => feature.render)
    .map((feature) => [feature.id, feature.render]),
);
const navigationTabs = featureDefinitions
  .filter((feature) => feature.label)
  .map((feature) => [feature.id, feature.label, feature.visible]);
const actionHandlers = {};
for (const feature of featureDefinitions) {
  for (const [action, handler] of Object.entries(feature.actions || {})) {
    if (actionHandlers[action]) throw new Error("Duplicate action: " + action);
    actionHandlers[action] = handler;
  }
}
const featureEvents = featureDefinitions.flatMap(
  (feature) => feature.events || [],
);

export {
  featureDefinitions,
  views,
  actionHandlers,
  featureEvents,
  navigationTabs,
};
