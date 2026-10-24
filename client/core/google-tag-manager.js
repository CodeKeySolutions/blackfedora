import { onCookieConsentChange } from "./cookies.js";
import { clearAnalyticsCookies } from "./google-analytics.js";

let initialized = false;

function initializeGoogleTagManager(containerId) {
  if (initialized || !/^GTM-[A-Z0-9]+$/.test(containerId || "")) return;
  initialized = true;
  let loaded = false;
  return onCookieConsentChange(choice => {
    if (!choice.analytics) {
      clearAnalyticsCookies();
      if (loaded) window.location.reload();
      return;
    }
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    const gtag = function () { window.dataLayer.push(arguments); };
    // GTM loads only for analytics opt-in. Advertising consent requires a
    // certified CMP integration; a custom advertising toggle cannot supply TCF.
    gtag("consent", "default", {
      analytics_storage: "denied", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied",
    });
    gtag("consent", "update", { analytics_storage: "granted" });
    window.dataLayer.push({ "gtm.start": Date.now(), event: "gtm.js" });
    let referrer = "";
    try { if (document.referrer) referrer = new URL(document.referrer).origin; } catch {}
    window.dataLayer.push({
      event: "blackfedora_analytics_ready",
      blackfedora_page_location: window.location.origin + window.location.pathname,
      blackfedora_page_referrer: referrer,
      blackfedora_page_title: "BlackFedora",
    });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtm.js?id=" + encodeURIComponent(containerId);
    document.head.appendChild(script);
  });
}

export { initializeGoogleTagManager };
