import { playerState, viewState } from "../core/state.js";
import { getElement } from "../core/dom.js";
import { hudHtml } from "./components/hud.js";
import { navHtml } from "./components/navigation.js";
import { views } from "../features/index.js";
import { empty } from "../components/layout.js";
import { clamp, formatDuration, regeneratePlayer } from "../core/rules.js";
import { clock } from "../core/clock.js";
import { refreshPlayerSoon } from "../core/refresh.js";

let renderTimer = 0;

function renderPage() {
  if (!playerState) return;
  const mainElement = getElement("main"),
    inputValues = {};
  mainElement.querySelectorAll("input,select,textarea").forEach((element) => {
    if (element.id) inputValues[element.id] = element.value;
  });
  const activeElement = document.activeElement,
    focusedInputId =
      activeElement && activeElement.id && mainElement.contains(activeElement)
        ? activeElement.id
        : "",
    selectionStart = focusedInputId && activeElement.selectionStart;
  getElement("hud").innerHTML = hudHtml();
  getElement("nav").innerHTML = navHtml();
  try {
    mainElement.innerHTML = views[viewState.currentTab]();
  } catch (element) {
    console.error(element);
    mainElement.innerHTML = empty("Something went wrong drawing this page.");
  }
  mainElement.querySelectorAll("input,select,textarea").forEach((element) => {
    if (
      element.id &&
      inputValues[element.id] !== undefined &&
      !(viewState.resetInputIds || []).includes(element.id)
    )
      element.value = inputValues[element.id];
  });
  viewState.resetInputIds = [];
  if (focusedInputId) {
    const element = getElement(focusedInputId);
    if (element) {
      element.focus();
      try {
        element.setSelectionRange(selectionStart, selectionStart);
      } catch (error) {}
    }
  }
}

function tick() {
  if (!playerState) return;
  regeneratePlayer(clock());
  if (playerState.q.some((craftingJob) => craftingJob.done <= clock()))
    refreshPlayerSoon();
  getElement("hud").innerHTML = hudHtml();
  document.querySelectorAll("[data-until]").forEach((element) => {
    element.textContent = formatDuration(+element.dataset.until - clock());
  });
  document.querySelectorAll("[data-from]").forEach((element) => {
    const startedAt = +element.dataset.from,
      finishesAt = +element.dataset.to;
    element.style.width =
      clamp(((clock() - startedAt) / (finishesAt - startedAt)) * 100, 0, 100) +
      "%";
  });
}

const scheduleRender = () => {
  if (renderTimer) return;
  renderTimer = setTimeout(() => {
    renderTimer = 0;
    renderPage();
  }, 120);
};

export { renderPage, tick, scheduleRender };
