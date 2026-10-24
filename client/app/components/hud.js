import { clock } from "../../core/clock.js";
import {
  MAX_ENERGY,
  MAX_NERVE,
  clamp,
  maxHealth,
  money,
  playerLevel,
  statusOf,
} from "../../core/rules.js";
import { escapeHtml } from "../../core/dom.js";
import { playerState } from "../../core/state.js";
import { familyTagHtml } from "../../components/player.js";
import { currentFamilyTag } from "../../features/family/selectors.js";
import { buttonHtml } from "../../components/button.js";
import { until } from "../../components/time.js";

function hudHtml() {
  const now = clock(),
    playerStatus = statusOf(now),
    level = playerLevel();
  const statBar = (label, value, maximum, className) =>
    '<div class="bar ' +
    className +
    '"><div class="bl"><span>' +
    label +
    '</span><b class="num">' +
    Math.floor(value) +
    "<small>/" +
    maximum +
    '</small></b></div><div class="bt"><i style="width:' +
    clamp((value / maximum) * 100, 0, 100).toFixed(1) +
    '%"></i></div></div>';
  return (
    '<div class="tr"><div class="brand">BlackFedora<small>MARROW BAY · 1931</small></div><div class="wallet"><span>' +
    escapeHtml(playerState.name) +
    " " +
    familyTagHtml(currentFamilyTag()) +
    "LVL <b>" +
    level +
    '</b></span><span>Cash<b class="num">' +
    money(playerState.cash) +
    '</b></span><span>Vault<b class="num">' +
    money(playerState.bank) +
    '</b></span><button class="gold-chip" data-a="nav" data-v="store" title="Open the store">Gold<b class="num">' +
    (playerState.gold || 0) +
    "</b></button>" +
    buttonHtml("logout", "Sign out", {}, "sm") +
    "</div></div>" +
    '<div class="bars">' +
    statBar("Energy", playerState.en, MAX_ENERGY, "en") +
    statBar("Nerve", playerState.ne, MAX_NERVE, "ne") +
    statBar("Life", playerState.hp, maxHealth(), "hp") +
    statBar("Heat", playerState.heat, 100, "ht") +
    "</div>" +
    (playerStatus.jail || playerStatus.hosp
      ? '<div class="stamps">' +
        (playerStatus.jail
          ? '<span class="stamp">In jail · ' +
            until(playerState.jail) +
            "</span>"
          : "") +
        (playerStatus.hosp
          ? '<span class="stamp">In hospital · ' +
            until(playerState.hosp) +
            "</span>"
          : "") +
        "</div>"
      : "")
  );
}

export { hudHtml };
