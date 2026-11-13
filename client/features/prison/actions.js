import { performAction } from "../../core/api.js";

const prisonActions = {
  "prison:bail": ({ id }) => performAction("bail", { tid: id }),
};

export { prisonActions };
