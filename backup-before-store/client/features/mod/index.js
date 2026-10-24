import { isStaff } from "../../core/state.js";
import { renderMod } from "./view.js";
import { modActions } from "./actions.js";

const modFeature = {
  id: "mod",
  label: "Mod",
  visible: isStaff,
  render: renderMod,
  actions: modActions,
};

export { modFeature };
