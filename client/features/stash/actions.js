import { performAction } from "../../core/api.js";
import { playerState, uiCallbacks, viewState } from "../../core/state.js";
import { inputNumber } from "../../core/dom.js";
import { failureResult } from "../../core/results.js";
import { playerChoices, selectedEntity } from "../../components/entity-picker.js";
import { itemStackKey } from "../../core/rules.js";

const equip = (key) => performAction("equip", { key });

const unequip = (slot) => performAction("unequip", { slot });

const useItem = (key) => performAction("use", { key });

const pawn = (key, quantity) => performAction("pawn", { key, n: quantity });

const listItem = (key, quantity, price) =>
  performAction("list", { key, n: quantity, price });

const sendItem = (key, quantity, recipientId) =>
  performAction("send", { key, n: quantity, to: recipientId });

const stashActions = {
  sel: (actionData) => {
    viewState.selectedItemKey = actionData.key;
    uiCallbacks.render();
  },
  equip: (actionData) => {
    viewState.selectedItemKey = "";
    return equip(actionData.key);
  },
  unequip: (actionData) => unequip(actionData.slot),
  use: (actionData) => useItem(actionData.key),
  pawn: async () => {
    const result = await pawn(viewState.selectedItemKey, inputNumber("sq"));
    if (
      result.ok &&
      !playerState.inv.some(
        (item) => itemStackKey(item) === viewState.selectedItemKey,
      )
    )
      viewState.selectedItemKey = "";
    return result;
  },
  list: async () => {
    const result = await listItem(
      viewState.selectedItemKey,
      inputNumber("sq"),
      inputNumber("sp"),
    );
    if (
      result.ok &&
      !playerState.inv.some(
        (item) => itemStackKey(item) === viewState.selectedItemKey,
      )
    )
      viewState.selectedItemKey = "";
    return result;
  },
  send: async () => {
    const recipientId = selectedEntity("sto", playerChoices());
    if (!recipientId) return failureResult("Choose a player from the suggestions.");
    const result = await sendItem(
      viewState.selectedItemKey,
      inputNumber("sq"),
      recipientId,
    );
    if (
      result.ok &&
      !playerState.inv.some(
        (item) => itemStackKey(item) === viewState.selectedItemKey,
      )
    )
      viewState.selectedItemKey = "";
    return result;
  },
};

export { stashActions };
