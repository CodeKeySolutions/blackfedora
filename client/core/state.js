import { applyTheme } from "./theme.js";

const uiCallbacks = { toast() {}, render() {} };

let playerId = null;

let playerState = null;

let legacyToken = null;

let playerRoles = [];

const worldState = {
  players: {},
  market: {},
  orders: {},
  bounties: {},
  fams: {},
  roster: {},
  turf: {},
  feed: [],
  chat: [],
  news: [],
  deaths: [],
  goldmkt: {},
  hits: {},
  sales: {},
  deliv: {},
  trib: {},
};

function setLegacyToken(value) {
  legacyToken = value;
}

function setCurrentPlayer(player) {
  playerId = player.uid;
  playerState = player.state;
  playerRoles = player.roles || [];
  if (player.theme) applyTheme(player.theme);
}

const STAFF_ROLES = ["moderator", "admin", "superadmin"];

const isStaff = () => playerRoles.some((role) => STAFF_ROLES.includes(role));

const canWriteNews = () => isStaff() || playerRoles.includes("newsagent");

const isAdmin = () =>
  playerRoles.includes("admin") || playerRoles.includes("superadmin");

const isSuperadmin = () => playerRoles.includes("superadmin");

const viewState = {
  artDrafts: {},
  lastArtRequestAt: 0,
  drawingKind: "",
  artEnabled: null,
  currentTab: "home",
  navOpen: false,
  marketTab: "browse",
  selectedItemKey: "",
  selectedPlayerId: "",
  marketFilter: "",
  playerFilter: "",
  mod: { data: null, loading: false },
  newsDeskOpen: false,
  newsOpen: {},
  settings: { data: null, loading: false },
  store: { data: null, loading: false },
};

function setPlayerState(state) {
  playerState = state;
}

export {
  setCurrentPlayer,
  setPlayerState,
  playerState,
  playerId,
  worldState,
  viewState,
  uiCallbacks,
  setLegacyToken,
  legacyToken,
  playerRoles,
  isStaff,
  canWriteNews,
  isAdmin,
  isSuperadmin,
};
