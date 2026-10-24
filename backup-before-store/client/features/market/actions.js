import { performAction } from "../../core/api.js";
import { uiCallbacks, viewState } from "../../core/state.js";
import { inputNumber, inputValue } from "../../core/dom.js";

const buy = (listingId, quantity) =>
  performAction("buy", { id: listingId, qty: quantity });

const cancelListing = (listingId) => performAction("unlist", { id: listingId });

const postOrder = (itemKind, minimumQuality, quantity, price) =>
  performAction("order", {
    k: itemKind,
    minQ: minimumQuality,
    n: quantity,
    price,
  });

const fillOrder = (orderId, quantity) =>
  performAction("fill", { id: orderId, n: quantity });

const cancelOrder = (orderId) => performAction("uncancel", { id: orderId });

const marketActions = {
  sub: (actionData) => {
    viewState.marketTab = actionData.v;
    uiCallbacks.render();
  },
  buy: (actionData) => buy(actionData.id, inputNumber("bq-" + actionData.id)),
  unlist: (actionData) => cancelListing(actionData.id),
  uncancel: (actionData) => cancelOrder(actionData.id),
  fill: (actionData) =>
    fillOrder(actionData.id, inputNumber("fq-" + actionData.id)),
  order: async () => {
    const result = await postOrder(
      inputValue("ok"),
      inputNumber("oq"),
      inputNumber("on"),
      inputNumber("op"),
    );
    return result;
  },
};

const handleMarketFilterChange = (event) => {
  if (event.target.id === "mf") {
    viewState.marketFilter = event.target.value;
    uiCallbacks.render();
  }
};

export { marketActions, handleMarketFilterChange };
