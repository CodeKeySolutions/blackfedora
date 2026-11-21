const CONSENT_KEY = "BlackFedora.cookieConsent";
const CONSENT_VERSION = "2026-10-24-google-cmp-v1";
const CONSENT_LIFETIME = 180 * 24 * 60 * 60 * 1000;
const listeners = new Set();
let consent = { necessary: true, analytics: false, advertising: false };

function readCookieConsent(storage, now = Date.now()) {
  try {
    const saved = JSON.parse((storage || localStorage).getItem(CONSENT_KEY));
    if (saved?.version !== CONSENT_VERSION ||
        typeof saved.analytics !== "boolean" || typeof saved.advertising !== "boolean" ||
        !Number.isFinite(saved.updatedAt) || saved.updatedAt > now ||
        now - saved.updatedAt >= CONSENT_LIFETIME) return null;
        
    return { necessary: true, analytics: saved.analytics, advertising: saved.advertising,
      version: CONSENT_VERSION, updatedAt: saved.updatedAt };
  } catch {
    return null;
  }
}

const getCookieConsent = () => ({ ...consent });
const hasCookieConsent = category => category === "necessary" ||
  ((category === "analytics" || category === "advertising") && consent[category] === true);

// Provider integrations must stop collection and clear their removable cookies
// when their category becomes false. No provider is loaded by this module.
function onCookieConsentChange(listener) {
  listeners.add(listener);
  listener(getCookieConsent());
  return () => listeners.delete(listener);
}

function notifyConsentChanged() {
  for (const listener of listeners) {
    try { listener(getCookieConsent()); }
    catch (error) { console.error("Could not update optional service consent", error); }
  }
}

function initializeCookieNotice() {
  const ids = ["cookie-banner", "cookie-accept", "cookie-reject", "cookie-save", "cookie-review", "cookie-withdraw", "cookie-analytics", "cookie-advertising", "cookie-status"];
  const elements = ids.map(id => document.getElementById(id));
  if (elements.some(element => !element)) return;
  const [banner, accept, reject, save, review, withdraw, analytics, advertising, status] = elements;
  const saved = readCookieConsent();
  consent = saved || { necessary: true, analytics: false, advertising: false };
  const syncChoices = () => {
    analytics.checked = consent.analytics;
    advertising.checked = consent.advertising;
  };
  syncChoices();
  banner.hidden = !!saved;
  notifyConsentChanged();

  function choose(allowAnalytics, allowAdvertising) {
    consent = { necessary: true, analytics: allowAnalytics, advertising: allowAdvertising,
      version: CONSENT_VERSION, updatedAt: Date.now() };

      if(allowAnalytics) {
        
        window.rdt && window.rdt('track', 'PageVisit', {"page": "onboard"});
      }

    let persisted = false;
    try {
      localStorage.setItem(CONSENT_KEY, JSON.stringify(consent));
      persisted = true;
      localStorage.removeItem("BlackFedora.cookiesAcknowledged");
    } catch {}
    syncChoices();
    notifyConsentChanged();
    banner.hidden = true;
    status.textContent = persisted ? "Cookie choices saved." : "Cookie choices applied for this visit. Browser storage is unavailable.";
    review.focus();
  }

  accept.addEventListener("click", () => choose(true, true));
  reject.addEventListener("click", () => choose(false, false));
  withdraw.addEventListener("click", () => choose(false, false));
  save.addEventListener("click", () => choose(analytics.checked, advertising.checked));
  review.addEventListener("click", () => {
    syncChoices();
    banner.hidden = false;
    banner.scrollIntoView({ block: "nearest" });
    reject.focus();
  });
  window.addEventListener("storage", event => {
    if (event.key !== CONSENT_KEY && event.key !== null) return;
    const latest = readCookieConsent();
    consent = latest || { necessary: true, analytics: false, advertising: false };
    syncChoices();
    banner.hidden = !!latest;
    notifyConsentChanged();
  });
  const expireConsent = () => {
    if (consent.updatedAt && Date.now() - consent.updatedAt >= CONSENT_LIFETIME) {
      consent = { necessary: true, analytics: false, advertising: false };
      syncChoices();
      banner.hidden = false;
      notifyConsentChanged();
    }
  };
  window.setInterval(expireConsent, 60_000);
  window.addEventListener("focus", expireConsent);
  const url = new URL(window.location.href);
  if (url.searchParams.has("cookie-settings")) {
    banner.hidden = false;
    url.searchParams.delete("cookie-settings");
    window.history.replaceState(null, "", url);
  }
}

export { initializeCookieNotice, readCookieConsent, getCookieConsent, hasCookieConsent, onCookieConsentChange };
