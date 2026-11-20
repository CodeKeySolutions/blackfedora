import { getElement } from "./core/dom.js";
import { listenForWorldChanges } from "./core/live.js";
import { renderPage, scheduleRender, tick } from "./app/render.js";
import { refreshPlayer, refreshWorld } from "./core/refresh.js";
import {
  isStaff,
  setLegacyToken,
  uiCallbacks,
  viewState,
} from "./core/state.js";
import { loadModOverview } from "./features/mod/actions.js";
import { showAccountGate } from "./features/auth/view.js";
import { stopLandingEffects } from "./features/auth/effects.js";
import { requestApi } from "./core/api.js";
import { readLegacyToken, removeLegacyToken } from "./features/auth/session.js";
import { showToast } from "./components/toast.js";
import { configureAuthentication } from "./features/auth/actions.js";
import { bindEvents } from "./app/events.js";
import { handleCheckoutReturn } from "./features/store/actions.js";
import { initializeGoogleTag, loadRedditPixel } from "./core/google-analytics.js";
import { initializeGoogleTagManager } from "./core/google-tag-manager.js";
import { initializeGooglePrivacy } from "./core/google-privacy.js";

let hasStarted = false;

function startClient() {
  if (hasStarted) return;
  hasStarted = true;
  stopLandingEffects();
  getElement("gate").hidden = true;
  getElement("top").hidden = false;
  getElement("shell").hidden = false;
  listenForWorldChanges();
  setInterval(tick, 1000);
  setInterval(() => refreshWorld().catch(() => {}), 45000);
  setInterval(() => uiCallbacks.render(), 10000);
  // Staff see the open report count on the Mod tab without opening it.
  const refreshModDesk = () => isStaff() && loadModOverview();
  refreshModDesk();
  setInterval(refreshModDesk, 45000);
  renderPage();
  handleCheckoutReturn();
}

async function boot() {
  initializeClient();
  showAccountGate("load");
  try {
    const config = await requestApi("GET", "/api/config");
    viewState.artEnabled = !!config.art;
    initializeGooglePrivacy(config.adsensePublisherId, config.googleCmpScriptUrl);
    if(config.loadredditPixel) loadRedditPixel(config.loadredditPixel);
    
    if (config.gtmContainerId) initializeGoogleTagManager(config.gtmContainerId);
    else initializeGoogleTag(config.googleTagId || config.ga4MeasurementId);
    
  } catch {
    return showAccountGate("error");
  }
  let playerResponse;
  try {
    playerResponse = await refreshPlayer();
  } catch (error) {

    let triggered = false;
    // if(window.rdt && !triggered) {      
    //   triggered = true;
    // }

    // window.rdt && window.rdt('track', 'PageVisit', {"page": "onboard"});
    if (error.code === "banned") {
      viewState.authMode = "login";
      showAccountGate("onboard");
      return showToast(error.message, "bad");
    }
    if (error.status !== 401) return showAccountGate("error");
    const legacyToken = readLegacyToken();
    if (!legacyToken) {
      viewState.authMode = "login";
     
      window.rdt('track', 'PageVisit', {"page": "onboard"});
      return showAccountGate("onboard");
    }
    setLegacyToken(legacyToken);
    try {
      playerResponse = await refreshPlayer();
    } catch (error) {
      setLegacyToken(null);
      if (error.status === 401) {
        removeLegacyToken();
        viewState.authMode = "login";

        
      window.rdt('track', 'PageVisit', {"page": "onboard"});
        return showAccountGate("onboard");
      }
      return showAccountGate("error");
    }
  }
  if (!playerResponse.account) return showAccountGate("claim");
  setLegacyToken(null);
  removeLegacyToken();
  try {
    await refreshWorld();
  } catch {
    return showAccountGate("error");
  }
  startClient();
}

let initialized = false;
function initializeClient() {
  if (initialized) return;
  initialized = true;
  
  uiCallbacks.render = scheduleRender;
  uiCallbacks.toast = showToast;
  configureAuthentication(startClient);
 
  bindEvents();
}

export { boot, initializeClient };
