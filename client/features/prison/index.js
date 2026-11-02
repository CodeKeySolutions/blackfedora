import { withHeroPhoto } from "../../components/art/photo.js";
import { renderPrisonView } from "./view.js";
import { prisonActions } from "./actions.js";


const prisonFeatures = {
  id: "prison",
  label: "Prison",
  render: withHeroPhoto("prison", renderPrisonView),
  actions: prisonActions,
};

export { prisonFeatures };