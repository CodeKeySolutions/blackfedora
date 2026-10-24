import { count, recipes, skillLevel } from "../../core/rules.js";

function craftable() {
  return Object.entries(recipes)
    .filter(
      ([id, recipe]) =>
        skillLevel(recipe.t) >= recipe.lvl &&
        Object.entries(recipe.in).every(
          ([itemKind, quantity]) => count(itemKind) >= quantity,
        ),
    )
    .map((recipeEntry) => recipeEntry[0]);
}

export { craftable };
