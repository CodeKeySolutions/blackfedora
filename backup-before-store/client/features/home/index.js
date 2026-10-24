import { renderHome } from "./view.js";
import { newsActions } from "./actions.js";

const homeFeature = {
  id: "home",
  label: "Home",
  render: renderHome,
  actions: newsActions,
};

export { homeFeature };
