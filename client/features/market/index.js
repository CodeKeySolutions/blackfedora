import { withHeroPhoto } from "../../components/art/photo.js";
import { renderMarket } from "./view.js";
import { handleMarketFilterChange, marketActions } from "./actions.js";

const marketFeature = {
  id: "market",
  label: "Market",
  render: withHeroPhoto("market", renderMarket),
  actions: marketActions,
  events: [["change", handleMarketFilterChange]],
};

export { marketFeature };
