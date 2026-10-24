import { renderSettings } from "./view.js";
import { settingsActions } from "./actions.js";

const settingsFeature = {
  id: "settings",
  label: "Settings",
  render: renderSettings,
  actions: settingsActions,
};

export { settingsFeature };
