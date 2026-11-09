import { performAction } from "../../core/api.js";
import { inputValue } from "../../core/dom.js";

const famCreate = (name, tag) => performAction("fnew", { name, tag });

const famApply = (familyId) => performAction("fapply", { id: familyId });

const famApprove = (membershipId) => performAction("fok", { id: membershipId });

const famRemove = (membershipId) =>
  performAction("fkick", { id: membershipId });

const famHandover = (membershipId) =>
  performAction("fhand", { id: membershipId });

const famDisband = () => performAction("fdis");

const famMotto = (text) => performAction("fmotto", { text });

const familyActions = {
  fpush: (data) => performAction("fpush", { role: data.role, start: Number(data.start) }),
  fnew: () => famCreate(inputValue("fn"), inputValue("ft")),
  fapply: (actionData) => famApply(actionData.id),
  fok: (actionData) => famApprove(actionData.id),
  fkick: (actionData) => famRemove(actionData.id),
  fhand: (actionData) => famHandover(actionData.id),
  fdis: () => famDisband(),
  fmotto: () => famMotto(inputValue("fm")),
};

export { familyActions };
