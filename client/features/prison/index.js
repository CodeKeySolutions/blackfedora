import { renderPrisonView } from "./view.js";
import { prisonActions } from "./actions.js";

const prisonFeatures = {
  id: "prison",
  label: "Prison",
  render: renderPrisonView,
  actions: prisonActions,
};

export { prisonFeatures };
