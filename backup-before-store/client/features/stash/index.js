import { withHeroPhoto } from "../../components/art/photo.js";
import { renderStash } from "./view.js";
import { stashActions } from "./actions.js";

const stashFeature = {
  id: "stash",
  label: "Stash",
  render: withHeroPhoto("pawn", renderStash),
  actions: stashActions,
};

export { stashFeature };
