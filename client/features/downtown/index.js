import { withHeroPhoto } from "../../components/art/photo.js";
import { renderDowntown } from "./view.js";
import { downtownActions } from "./actions.js";

const downtownFeature = {
  id: "town",
  label: "Downtown",
  render: withHeroPhoto("bank", renderDowntown),
  actions: downtownActions,
};


export { downtownFeature };
