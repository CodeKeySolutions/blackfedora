import { onCookieConsentChange } from "./cookies.js";

let initialized = false;

function clearAnalyticsCookies() {
  for (const entry of document.cookie.split(";")) {
    const name = entry.trim().split("=")[0];
    if (name === "_ga" || name.startsWith("_ga_")) {
      document.cookie = name + "=; Max-Age=0; Path=/; SameSite=Lax";
      const parts = new URL(window.location.href).hostname.split(".");
      for (let offset = 0; offset < parts.length - 1; offset++) {
        document.cookie = name + "=; Max-Age=0; Path=/; Domain=" + parts.slice(offset).join(".") + "; SameSite=Lax";
      }
    }
  }
}

function initializeGoogleAnalytics(measurementId) {
  if (initialized || !/^(GT|G)-[A-Z0-9]+$/.test(measurementId || "")) return;
  initialized = true;
  let loaded = false;
  window["ga-disable-" + measurementId] = true;

  return onCookieConsentChange(choice => {
    window["ga-disable-" + measurementId] = !choice.analytics;
    if (!choice.analytics) {
      if (loaded) {
        window.gtag("consent", "update", { analytics_storage: "denied" });
      }
      clearAnalyticsCookies();
      if (loaded) {
        // Already executed code cannot be unloaded by removing a script tag.
        // The choice is saved before this callback; the next load blocks GA.
        window.location.reload();
      }
      return;
    }
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    const gtag = function () { window.dataLayer.push(arguments); };
    window.gtag = gtag;
    gtag("consent", "default", {
      analytics_storage: "denied", ad_storage: "denied",
      ad_user_data: "denied", ad_personalization: "denied",
    });
    gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date());
    let referrer = "";
    try { if (document.referrer) referrer = new URL(document.referrer).origin; } catch {}
    gtag("config", measurementId, {
      // Do not send URLs containing checkout session IDs or other query data.
      page_location: window.location.origin + window.location.pathname,
      page_referrer: referrer,
      page_title: "BlackFedora",
      send_page_view: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      cookie_domain: "none",
      cookie_path: "/",
      cookie_expires: 180 * 24 * 60 * 60,
      cookie_update: false,
    });
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(measurementId);
    document.head.appendChild(script);
  });
}
function loadRedditPixel(pixelId) {

  const storageDecode = JSON.parse(localStorage.getItem('BlackFedora.cookieConsent'));
  const consent = storageDecode['analytics'] ?? false;
  if(!consent) return;
  if (window.rdt) return;
  !function(w,d){if(!w.rdt){var p=w.rdt=function(){p.sendEvent?p.sendEvent.apply(p,arguments):p.callQueue.push(arguments)};p.callQueue=[];var t=d.createElement("script");t.src="https://www.redditstatic.com/ads/pixel.js",t.async=!0;var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(t,s)}}(window,document);
  rdt('init', pixelId);
  
}
export { initializeGoogleAnalytics, initializeGoogleAnalytics as initializeGoogleTag, clearAnalyticsCookies, loadRedditPixel  };
