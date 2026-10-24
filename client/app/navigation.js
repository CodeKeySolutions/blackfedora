import { uiCallbacks, viewState } from "../core/state.js";

const shellActions = {
  nav: (actionData) => {
    viewState.currentTab = actionData.v;
    viewState.navOpen = false;
    window.scrollTo(0, 0);
    uiCallbacks.render();
  },
  navmore: () => {
    viewState.navOpen = !viewState.navOpen;
    uiCallbacks.render();
  },
};

export { shellActions };
