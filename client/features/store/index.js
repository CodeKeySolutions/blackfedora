import { renderStore } from "./view.js";
import { storeActions } from "./actions.js";

const storeFeature = {
  id: "store",
  label: "Store",
  render: renderStore,
  actions: storeActions,
};

export { storeFeature };
