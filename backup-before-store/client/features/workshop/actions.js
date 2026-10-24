import { performAction } from "../../core/api.js";

const craft = (recipeId, quantity) =>
  performAction("craft", { r: recipeId, n: quantity });

const workshopActions = {
  craft: (actionData) => craft(actionData.id, actionData.n),
};

export { workshopActions };
