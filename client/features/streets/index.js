import { renderStreets } from "./view.js";
import { streetsActions } from "./actions.js";

const streetsFeature = {
  id: "streets",
  label: "Streets",
  render: renderStreets,
  actions: streetsActions,
};

export { streetsFeature };
