import { applySavedTheme } from "./core/theme.js";
import { boot } from "./app.js";

applySavedTheme();

boot().catch((error) => console.error("Could not open the city", error));
