import { performAction } from "../../core/api.js";
import { inputNumber } from "../../core/dom.js";

const bankDeposit = (amount) => performAction("dep", { a: amount });

const bankWithdraw = (amount) => performAction("wd", { a: amount });

// const payHospital = () => performAction("clinic");

// const payBail = () => performAction("bail");
const treatHospital = (id) => performAction("hospital:treat", { tid: id });
// const bailOut = (id) => performAction("prison:bail", { tid: id });

const downtownActions = {
  dep: () => bankDeposit(inputNumber("bk")),
  wd: () => bankWithdraw(inputNumber("bk")),
  // clinic: () => payHospital(),
  // bail: () => payBail(),
  "hospital:treat": ({ id }) => performAction("clinic", { tid: id }),
  "prison:bail": ({ id }) => performAction("bail", { tid: id })
};

export { downtownActions };
