import { clock } from "../../core/clock.js";
import { money, statusOf } from "../../core/rules.js";
import { panel } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { playerState } from "../../core/state.js";
import { until } from "../../components/time.js";
import { bailCost, hospitalCost } from "./selectors.js";
import { studio } from "../art/view.js";
import { careRoster } from "../../components/care-roster.js";
import { icon } from "../../components/art/icons.js";


// const hospitalFeature = {
//   id: "hospital",
//   label: "Hospital",
//   render: () => careRoster("hospital"),
//   actions: {
//     "hospital:treat": ({ id }) => performAction("clinic", { tid: id }),
//   },
// };
function renderDowntown() {
  const now = clock(),
    playerStatus = statusOf(now);
  return (
    '<div class="cols">' +
    panel(
      "The Vault "+ icon("vault"),
      '<p class="sm mut" style="margin:0 0 8px">Cash in your pocket can be mugged. Cash in the Vault cannot. Deposits cost 2%.</p><div class="row"><input id="bk" type="number" min="1" value="100" aria-label="Amount">' +
        buttonHtml("dep", "Deposit", {}, "pri") +
        buttonHtml("wd", "Withdraw", {}) +
        '</div><p class="num" style="margin:8px 0 0">Pocket ' +
        money(playerState.cash) +
        " · Vault " +
        money(playerState.bank) +
        "</p>",
    ) +
    // panel(
    //   "Clinic",
    //   playerStatus.hosp
    //     ? '<p style="margin:0 0 8px">You are in hospital for ' +
    //         until(playerState.hosp) +
    //         ".</p>" +
    //         buttonHtml(
    //           "clinic",
    //           "Pay " + money(hospitalCost()) + " and walk out",
    //           {},
    //           "pri",
    //         )
    //     : '<p class="mut" style="margin:0">You are not admitted. A Ward Salve cuts hospital time, and tonics restore life.</p>',
    // ) +
    
    // panel(
    //   "Jail office",
    //   playerStatus.jail
    //     ? '<p style="margin:0 0 8px">You are in jail for ' +
    //         until(playerState.jail) +
    //         ".</p>" +
    //         buttonHtml("bail", "Post bail " + money(bailCost()), {}, "pri")
    //     : '<p class="mut" style="margin:0">You are free. Forged Papers get you out of a cell for nothing.</p>',
    // ) +
    // panel(
    //   "Pawnbroker",
    //   '<p class="sm mut" style="margin:0">Select any item in your Stash and pawn it. Raw materials fetch half their street value, crafted goods about a third. Players pay more.</p>',
    // ) +
    // panel("Portrait studio", studio("portrait")) +
    careRoster("hospital") +
    careRoster("prison") +
    "</div>"   


  );
}

export { renderDowntown };
