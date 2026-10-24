import { authActions, handleAccountSubmit } from "./actions.js";

const authFeature = {
  id: "auth",
  actions: authActions,
  events: [["submit", handleAccountSubmit]],
};

export { authFeature };
