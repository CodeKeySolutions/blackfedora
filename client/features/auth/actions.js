import { getElement, inputValue } from "../../core/dom.js";
import { failureResult, successResult } from "../../core/results.js";
import { requestApi } from "../../core/api.js";
import { setLegacyToken } from "../../core/state.js";
import { removeLegacyToken } from "./session.js";
import { showAccountGate } from "./view.js";
import { refreshPlayer, refreshWorld } from "../../core/refresh.js";

const AUTH_FORMS = {
  login: { formId: "login-form", prefix: "login-", path: "/api/login" },
  register: { formId: "register-form", prefix: "reg-", path: "/api/register" },
  claim: { formId: "claim-form", prefix: "reg-", path: "/api/account/claim" },
};

async function authenticate(mode) {
  const authForm = AUTH_FORMS[mode] || AUTH_FORMS.login;
  const formElement = getElement(authForm.formId);
  if (!formElement || !formElement.reportValidity()) return;
  const fieldValue = (name) => inputValue(authForm.prefix + name);
  const username = fieldValue("username").trim(),
    password = fieldValue("password");
  if (mode !== "login" && password !== fieldValue("confirm-password"))
    return failureResult("The passwords do not match.");
  try {
    await requestApi("POST", authForm.path, {
      username,
      password,
      ...(mode === "register"
        ? { name: fieldValue("alias").trim() || undefined }
        : {}),
    });
    setLegacyToken(null);
    removeLegacyToken();
    // Remove password fields immediately after success, even if loading the city fails.
    showAccountGate("load");
    try {
      await refreshPlayer();
      await refreshWorld();
      if (window.rdt) rdt('track', 'SignUp');
      onAuthenticated();
    } catch {
      showAccountGate("error");
    }
    return successResult("");
  } catch (error) {
    return failureResult(
      error.code === "slow_down"
        ? "Too many attempts. Please wait a moment."
        : error.message || "Could not sign in. Try again.",
    );
  }
}

const authActions = {
  auth: ({ mode }) => authenticate(mode || "login"),
  togglelogin: () => {
    const toggle = getElement("landing-login-toggle");
    if (!toggle) return;
    const expanded = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(expanded));
    toggle.textContent = expanded ? "Close sign in" : "Sign in";
    if (expanded) getElement("login-username")?.focus();
  },
  authmode: ({ to }) => {
    if (to !== "register") {
      const toggle = getElement("landing-login-toggle");
      toggle?.setAttribute("aria-expanded", "true");
      if (toggle) toggle.textContent = "Close sign in";
    }
    const firstField = getElement(
      to === "register" ? "reg-username" : "login-username",
    );
    if (!firstField) return;
    firstField.scrollIntoView({ behavior: "smooth", block: "center" });
    firstField.focus({ preventScroll: true });
  },
  logout: async () => {
    await requestApi("POST", "/api/logout", {});
    location.reload();
  },
};

const handleAccountSubmit = (event) => {
  if (event.target.classList?.contains("auth-form")) {
    event.preventDefault();
    event.target.querySelector('[data-a="auth"]')?.click();
  }
};

let onAuthenticated = () => {};
function configureAuthentication(callback) {
  onAuthenticated = callback;
}

export { configureAuthentication, authActions, handleAccountSubmit };
