import { withHeroPhoto } from "../../components/art/photo.js";
import { renderFamily } from "./view.js";
import { familyActions } from "./actions.js";

const familyFeature = {
  id: "family",
  label: "Family",
  render: withHeroPhoto("backroom", renderFamily),
  actions: familyActions,
};

export { familyFeature };
