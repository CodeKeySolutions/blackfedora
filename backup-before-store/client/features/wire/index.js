import { withHeroPhoto } from "../../components/art/photo.js";
import { renderWire } from "./view.js";
import { handleChatKeyDown, wireActions } from "./actions.js";

const wireFeature = {
  id: "wire",
  label: "Wire",
  render: withHeroPhoto("newsroom", renderWire),
  actions: wireActions,
  events: [["keydown", handleChatKeyDown]],
};

export { wireFeature };
