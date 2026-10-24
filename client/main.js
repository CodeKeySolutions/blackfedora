import { applySavedTheme } from "./core/theme.js";
import { boot } from "./app.js";
import { initializeCookieNotice } from "./core/cookies.js";

applySavedTheme();
initializeCookieNotice();

boot().catch((error) => console.error("Could not open the city", error));
