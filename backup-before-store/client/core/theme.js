const THEME_KEY = "BlackFedora.theme";

/** "light" or "dark" pins the palette; "system" follows the device. Remembered on this device so the next visit opens in it. */
function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === "light" || theme === "dark") root.dataset.theme = theme;
  else delete root.dataset.theme;
  try {
    localStorage.setItem(THEME_KEY, theme || "system");
  } catch {}
}

function applySavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved) applyTheme(saved);
  } catch {}
}

const currentTheme = () => document.documentElement.dataset.theme || "system";

export { applyTheme, applySavedTheme, currentTheme };
