import { currentFamilyId } from "../../features/family/selectors.js";
import { playerId, viewState, worldState, messagingState } from "../../core/state.js";
import { navigationTabs } from "../../features/index.js";

// On phones the first tabs sit in a bar along the bottom of the screen and the rest open from "More".
// On wider screens the sheet is display:contents, so every tab shows in the side rail in its usual order.
const BAR_TABS = ["home", "streets", "work", "stash"];

function navHtml() {
  const pendingApplicationCount = (() => {
    const familyId = currentFamilyId();
    return familyId &&
      worldState.fams[familyId] &&
      worldState.fams[familyId].don === playerId
      ? Object.values(worldState.roster).filter(
          (membership) => membership.fid === familyId && membership.st === "p",
        ).length
      : 0;
  })();
  const notificationCounts = {
    messages: messagingState.unread,
    market: Object.values(worldState.market).filter(
      (listing) => listing.sid !== playerId,
    ).length,
    family: pendingApplicationCount,
    mod: viewState.mod.data ? viewState.mod.data.reports.length : 0,
  };
  const tabs = navigationTabs.filter(([, , visible]) => !visible || visible());
  const tabButton = ([id, title]) =>
    '<button data-a="nav" data-v="' +
    id +
    '" class="' +
    (viewState.currentTab === id ? "on" : "") +
    '"' +
    (viewState.currentTab === id ? ' aria-current="page"' : "") +
    ">" +
    title +
    (notificationCounts[id]
      ? '<span class="cnt">' + notificationCounts[id] + "</span>"
      : "") +
    "</button>";
  const barTabs = tabs.filter(([id]) => BAR_TABS.includes(id)),
    sheetTabs = tabs.filter(([id]) => !BAR_TABS.includes(id)),
    open = !!viewState.navOpen,
    currentInSheet = sheetTabs.find(([id]) => id === viewState.currentTab),
    sheetCount = sheetTabs.reduce(
      (total, [id]) => total + (notificationCounts[id] ? 1 : 0),
      0,
    );
  return (
    '<div class="navw' +
    (open ? " open" : "") +
    '">' +
    barTabs.map(tabButton).join("") +
    '<div class="sheet" id="navsheet">' +
    sheetTabs.map(tabButton).join("") +
    "</div>" +
    '<button class="more' +
    (currentInSheet && !open ? " on" : "") +
    '" data-a="navmore" aria-controls="navsheet" aria-expanded="' +
    open +
    '">' +
    (open ? "Close" : currentInSheet ? currentInSheet[1] : "More") +
    (sheetCount && !open ? '<span class="cnt">' + sheetCount + "</span>" : "") +
    "</button>" +
    (open
      ? '<button class="shade" data-a="navmore" aria-label="Close menu" tabindex="-1"></button>'
      : "") +
    "</div>"
  );
}

export { navHtml };
