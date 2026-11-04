import { escapeHtml, getElement } from "../../core/dom.js";
import { scenes, skyline } from "../../components/art/assets.js";
import { photo } from "../../components/art/photo.js";
import { playerState } from "../../core/state.js";
import { buttonHtml } from "../../components/button.js";
import { startLandingEffects, stopLandingEffects } from "./effects.js";

// The landing page: a night-time Marrow Bay hero with sign-in in the header and the register card beside the pitch.

const HEADLINES = [
  "Freighter seized at the Docks, harbor police deny everything",
  "Card game in the Back Room ends in a quiet understanding",
  "Market Row prices climb as rye runs short",
  "Marrow Bay Savings adds a second lock to the vault",
  "Three families, one waterfront, and nobody talking",
  "Rail Yards foreman found richer than his wages allow",
];

const FEATURES = [
  ["docks", "Work the streets", "Run jobs from the Docks to the Rail Yards. Every score raises your nerve and your name."],
  ["backroom", "Build a family", "Swear in friends, split the take and hold turf block by block against rival crews."],
  ["market", "Trade on the market", "Buy low on Market Row, sell to the highest bidder and post what you are hunting for."],
  ["pawn", "Craft and equip", "Turn scrap and leather into blades, vests and overcoats. Dress for the work you do."],
];

const REEL = ["street", "docks", "quarter", "rail", "market", "river", "backroom", "newsroom", "pawn", "bank", "yards"];

const field = (id, label, attributes) =>
  '<label class="ld-field"><span>' + label + '</span><input id="' + id + '" name="' + id + '" ' + attributes + "></label>";

const usernameAttributes =
  'required minlength="3" maxlength="24" pattern="[A-Za-z0-9_]{3,24}" title="3 to 24 letters, numbers or underscores" autocomplete="username" autocapitalize="none" spellcheck="false"';

const loginForm = () =>
  '<form id="login-form" class="auth-form ld-login" aria-label="Sign in">' +
  field("login-username", "Username", usernameAttributes) +
  field("login-password", "Password", 'type="password" required autocomplete="current-password"') +
  '<button type="submit" hidden>Sign in</button>' +
  buttonHtml("auth", "Sign in", { mode: "login" }, "pri ld-btn") +
  '<a href="/recover-account.html">Forgot username or password?</a>' +
  "</form>";

const registerForm = (isClaiming) =>
  '<form id="' + (isClaiming ? "claim-form" : "register-form") + '" class="auth-form ld-register">' +
  field("reg-username", "Username", usernameAttributes) +
  (isClaiming ? "" : field("reg-alias", "Character alias <em>optional</em>", 'maxlength="16" autocomplete="nickname"')) +
  field("reg-password", "Password", 'type="password" required minlength="10" autocomplete="new-password"') +
  field("reg-confirm-password", "Confirm password", 'type="password" required minlength="10" autocomplete="new-password"') +
  '<p class="ld-note">At least 10 characters. Your character and progress live on the server, so you can sign in from any browser.</p>' +
  '<p class="ld-note">Signing in uses a necessary session cookie. Read our <a href="/cookies.html">cookie policy</a> for details and browser storage choices.</p>' +
  '<button type="submit" hidden>Continue</button>' +
  buttonHtml(
    "auth",
    isClaiming ? "Secure my character" : "Join the family",
    { mode: isClaiming ? "claim" : "register" },
    "pri ld-btn ld-big",
  ) +
  "</form>";

function cardHtml(kind) {
  if (kind === "onboard")
    return (
      '<p class="ld-card-kicker">New in town?</p><h2>Make your name</h2>' +
      registerForm(false) +
      '<p class="ld-switch">Already in the fedora? ' + buttonHtml("authmode", "Sign in", { to: "login" }, "ld-link") + "</p>"
    );
  if (kind === "claim")
    return (
      '<p class="ld-card-kicker">Keep your character</p><h2>' + escapeHtml(playerState.name) + "</h2>" +
      "<p>Create a login so " + escapeHtml(playerState.name) + " stays yours on any browser.</p>" +
      registerForm(true)
    );
  if (kind === "closed")
    return "<h2>Doors shut</h2><p>Marrow Bay is a shared city, and this page cannot reach it.</p>";
  if (kind === "error")
    return '<h2>No answer</h2><p>The city did not answer.</p><p class="ld-note">Reload the page in a moment.</p>';
  return '<h2>One moment</h2><p class="ld-loading">Opening the doors to Marrow Bay<span>.</span><span>.</span><span>.</span></p>';
}

function landingHtml(kind) {
  const isOnboarding = kind === "onboard";
  const ticker = HEADLINES.map((headline) => "<span><b>Extra!</b> " + headline + "</span>").join("");
  return (
    '<div class="ld">' +
    '<header class="ld-top"><div class="ld-brand">BlackFedora<small>Marrow Bay · Est. 1931</small></div>' +
    (isOnboarding
      ? '<button id="landing-login-toggle" class="btn ld-login-toggle" type="button" data-a="togglelogin" aria-controls="login-form" aria-expanded="false">Sign in</button>' + loginForm()
      : "") +
    "</header>" +
    '<section class="ld-hero">' +
    '<div class="ld-sky" aria-hidden="true"><i class="ld-glow"></i><i class="ld-stars"></i></div>' +
    '<div class="ld-beams" aria-hidden="true"><i></i><i></i><i></i></div>' +
    '<img class="ld-skyline" src="' + skyline + '" width="2000" height="460" alt="The Marrow Bay skyline at night, searchlights over the towers and a sedan on the waterfront" decoding="async" fetchpriority="high">' +
    '<div class="ld-fog" aria-hidden="true"><i></i><i></i></div>' +
    '<div class="ld-rain" aria-hidden="true"></div>' +
    '<div class="ld-hero-in">' +
    '<div class="ld-pitch">' +
    '<p class="ld-kicker">A persistent crime city · 1930 to 1960</p>' +
    '<h1 class="ld-title"><span class="ld-neon">Black</span> <span class="ld-gold">Fedora</span></h1>' +
    '<p class="ld-lede">Every racket in Marrow Bay is written down somewhere. Start with nothing, take jobs on the waterfront, swear into a family and make sure the fedora remembers your name.</p>' +
    '<ul class="ld-points"><li>Free to play in your browser</li><li>One shared city, real rivals</li><li>Your progress saved on the server</li></ul>' +
    "</div>" +
    '<div class="ld-card"><div class="ld-card-in">' + cardHtml(kind) + "</div></div>" +
    "</div>" +
    "</section>" +
    '<div class="ld-ticker" aria-label="Headlines"><div class="ld-ticker-track">' + ticker + ticker + "</div></div>" +
    '<section class="ld-features"><h2 class="ld-h2 rv">What waits in Marrow Bay</h2><div class="ld-grid">' +
    FEATURES.map(
      ([scene, title, text], index) =>
        '<article class="ld-feature rv" style="--d:' + index * 90 + 'ms">' + photo(scene, "thumb") +
        "<h3>" + title + "</h3><p>" + text + "</p></article>",
    ).join("") +
    "</div></section>" +
    '<section class="ld-reel" aria-label="Scenes from Marrow Bay"><div class="ld-reel-track">' +
    REEL.concat(REEL).map((scene) => photo(scene, "ld-shot")).join("") +
    "</div></section>" +
    '<section class="ld-cta" style="--cta:url(' + scenes.backroom.src + ')"><div class="rv"><p class="ld-kicker">The city never sleeps</p><h2 class="ld-h2">Every name goes in the fedora.</h2>' +
    (isOnboarding ? buttonHtml("authmode", "Claim your seat at the table", { to: "register" }, "pri ld-btn ld-big") : "") +
    "</div></section>" +
    '<footer class="ld-foot"><a href="/contact.html">Contact</a><p>BlackFedora · A fictional city. Any resemblance to real families is coincidence.</p></footer>' +
    "</div>"
  );
}

function showAccountGate(kind) {
  stopLandingEffects();
  getElement("top").hidden = true;
  getElement("shell").hidden = true;
  const gateElement = getElement("gate");
  gateElement.hidden = false;
  gateElement.className = "gate landing";
  gateElement.innerHTML = landingHtml(["claim", "load", "closed", "error"].includes(kind) ? kind : "onboard");
  startLandingEffects(gateElement);
}

export { showAccountGate };
