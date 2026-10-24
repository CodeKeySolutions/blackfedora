import { renderWorkshop } from "./view.js";
import { workshopActions } from "./actions.js";

const workshopFeature = {
  id: "work",
  label: "Workshop",
  render: renderWorkshop,
  actions: workshopActions,
};

export { workshopFeature };
