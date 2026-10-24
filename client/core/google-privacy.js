import { onCookieConsentChange } from "./cookies.js";

let initialized = false;

// Google vendor 755: require device-storage consent and the purpose/vendor
// bases needed for basic ads. Google still validates the full TC string itself.
function googleAdPermission(data, success) {
  if (!success || !data || data.cmpStatus !== "loaded") return { allowed: false };
  if (!["tcloaded", "useractioncomplete"].includes(data.eventStatus)) return { allowed: false };
  if (data.gdprApplies === false) return { allowed: true, personalized: false };
  if (data.gdprApplies !== true || typeof data.tcString !== "string" || !data.tcString) return { allowed: false };
  const purposes = data.purpose?.consents || {};
  const interests = data.purpose?.legitimateInterests || {};
  const vendor = data.vendor?.consents?.[755] === true;
  const vendorInterest = data.vendor?.legitimateInterests?.[755] === true;
  if (!vendor || purposes[1] !== true) return { allowed: false };
  if (![2, 7, 9, 10].every(id => purposes[id] === true || (interests[id] === true && vendorInterest))) return { allowed: false };
  return { allowed: true, personalized: purposes[3] === true && purposes[4] === true };
}

function clearAdCookies() {
  for (const cookie of document.cookie.split(";")) {
    const name = cookie.trim().split("=")[0];
    if (!["__gads", "__gpi", "__eoi"].includes(name) && !name.startsWith("_gcl_")) continue;
    document.cookie = name + "=; Max-Age=0; Path=/; SameSite=Lax";
    const parts = new URL(window.location.href).hostname.split(".");
    for (let offset = 0; offset < parts.length - 1; offset++) {
      document.cookie = name + "=; Max-Age=0; Path=/; Domain=" + parts.slice(offset).join(".") + "; SameSite=Lax";
    }
  }
}

function initializeGooglePrivacy(publisherId, cmpScriptUrl) {
  if (initialized || !/^ca-pub-\d{16}$/.test(publisherId || "")) return;
  try {
    const url = new URL(cmpScriptUrl);
    if (url.origin !== "https://fundingchoicesmessages.google.com" || url.username || url.password || url.hash ||
        url.pathname !== "/i/" + publisherId.slice(3)) return;
  } catch { return; }
  initialized = true;
  let localAllowed = false, cmpStarted = false, adsLoaded = false, cmpPending = false, adMode;
  let permission = { allowed: false };
  const review = document.getElementById("cookie-google-review");
  const status = document.getElementById("cookie-status");
  window.googlefc = window.googlefc || {};
  window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];

  function stopAds(reload) {
    if (window.adsbygoogle) window.adsbygoogle.pauseAdRequests = 1;
    clearAdCookies();
    if (reload && adsLoaded) window.location.reload();
  }

  function reconcile() {
    if (!localAllowed) { stopAds(true); return; }
    if (cmpPending) {
      if (window.adsbygoogle) window.adsbygoogle.pauseAdRequests = 1;
      return;
    }
    if (!permission.allowed) { stopAds(true); return; }
    if (adsLoaded) {
      // Reload when consent changes ad modes, so old personalized ads cannot stay.
      if (adMode !== permission.personalized) { stopAds(true); return; }
      window.adsbygoogle.pauseAdRequests = 0;
      return;
    }
    adsLoaded = true;
    adMode = permission.personalized;
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.requestNonPersonalizedAds = adMode ? 0 : 1;
    window.adsbygoogle.pauseAdRequests = 0;
    const script = document.createElement("script");
    script.async = true;
    script.crossOrigin = "anonymous";
    script.src = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=" + encodeURIComponent(publisherId);
    document.head.appendChild(script);
  }

  function startCmp() {
    if (cmpStarted) return;
    cmpStarted = true;
    window.googlefc.callbackQueue.push({ CONSENT_API_READY: () => {
      if (typeof window.__tcfapi !== "function") return;
      window.__tcfapi("addEventListener", 0, (data, success) => {
        // Opening settings pauses new requests without reloading the dialog.
        if (success && data?.cmpStatus === "loaded" && data.eventStatus === "cmpuishown") {
          cmpPending = true;
          if (window.adsbygoogle) window.adsbygoogle.pauseAdRequests = 1;
          return;
        }
        cmpPending = false;
        permission = googleAdPermission(data, success);
        reconcile();
      });
    } });
    const script = document.createElement("script");
    script.async = true;
    script.src = cmpScriptUrl;
    script.onerror = () => {
      cmpPending = false;
      permission = { allowed: false };
      reconcile();
      if (status) status.textContent = "Google privacy settings could not load. Ads remain off.";
    };
    document.head.appendChild(script);
  }

  if (review) {
    review.hidden = false;
    review.addEventListener("click", () => {
      startCmp();
      window.googlefc.callbackQueue.push({ CONSENT_API_READY: () => {
        if (typeof window.googlefc.showRevocationMessage === "function") window.googlefc.showRevocationMessage();
      } });
    });
  }
  return onCookieConsentChange(choice => {
    localAllowed = choice.advertising;
    if (localAllowed) startCmp();
    reconcile();
  });
}

export { initializeGooglePrivacy, googleAdPermission };
