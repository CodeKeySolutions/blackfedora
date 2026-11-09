import { viewState } from "../../core/state.js";
import { escapeHtml } from "../../core/dom.js";
import { empty, panel } from "../../components/layout.js";
import { buttonHtml } from "../../components/button.js";
import { loadSettings } from "./actions.js";

const THEMES = [
  ["system", "Match my device"],
  ["light", "Light"],
  ["dark", "Dark"],
];

function renderSettings() {
  const { data, loading, error } = viewState.settings;
  if (!data && !loading && !error) setTimeout(loadSettings, 0);
  if (!data)
    return panel(
      "Settings",
      empty(error ? escapeHtml(error) : "Fetching your papers…"),
    );

  const appearance = panel(
    "Appearance",
    '<div class="seg" role="group" aria-label="Colour theme">' +
      THEMES.map(([value, label]) =>
        buttonHtml("settheme", label, { v: value }, data.theme === value ? "on" : ""),
      ).join("") +
      '</div><p class="mut sm">Saved to your account, so every device you sign in on uses it.</p>',
  );

  const email = panel(
    "Email",
    (data.email
      ? '<p>Linked: <b>' +
        escapeHtml(data.email) +
        "</b> " +
        (data.verified
          ? '<span class="good sm">verified</span>'
          : '<span class="mut sm">not verified yet</span>') +
        "</p>" + (!data.verified ? buttonHtml("resendverification", "Resend verification email") : "")
      : '<p class="mut">No email linked to this account.</p>') +
      '<form class="stack" onsubmit="return false">' +
      '<label>Email address<input id="setemail" type="email" maxlength="254" autocomplete="email" placeholder="you@example.com"></label>' +
      '<label>Current password<input id="setemailpw" type="password" maxlength="256" autocomplete="current-password"></label>' +
      '<div class="row">' +
      buttonHtml("setemail", data.email ? "Change email" : "Link email", {}, "pri") +
      (data.email ? buttonHtml("unsetemail", "Remove email") : "") +
      "</div></form>" +
      '<p class="mut sm">Verify your email to send private messages. You can receive messages without one. Your address is never shown to other players, and each address can be linked to one account.</p>',
  );

  const password = panel(
    "Password",
    '<form class="stack" onsubmit="return false">' +
      '<input type="text" autocomplete="username" value="' +
      escapeHtml(data.username) +
      '" hidden>' +
      '<label>Current password<input id="setoldpw" type="password" maxlength="256" autocomplete="current-password"></label>' +
      '<label>New password<input id="setnewpw" type="password" minlength="10" maxlength="256" autocomplete="new-password"></label>' +
      '<label>New password again<input id="setnewpw2" type="password" minlength="10" maxlength="256" autocomplete="new-password"></label>' +
      '<div class="row">' +
      buttonHtml("setpassword", "Change password", {}, "pri") +
      '</div></form><p class="mut sm">At least 10 characters. Changing it signs you out everywhere else.</p>',
  );

  return (
    panel(
      "Your account",
      '<p>Signed in as <b>' + escapeHtml(data.username) + "</b>.</p>",
    ) +
    '<div class="cols">' +
    appearance +
    email +
    "</div>" +
    password +
    panel("Cookies and browser storage", '<p>We use a necessary sign-in cookie and remember your appearance on this device.</p><p><a href="/cookies.html">Read the cookie policy and learn how to manage browser storage</a>.</p>')
  );
}

export { renderSettings };
