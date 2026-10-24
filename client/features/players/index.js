import { withHeroPhoto } from "../../components/art/photo.js";
import { renderPlayers } from "./view.js";
import { handlePlayerFilterInput, playersActions } from "./actions.js";

const playersFeature = {
  id: "players",
  label: "Players",
  render: withHeroPhoto("street", renderPlayers),
  actions: playersActions,
  events: [["input", handlePlayerFilterInput]],
};

export { playersFeature };
