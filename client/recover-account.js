const params = new URLSearchParams(location.hash.slice(1));
const hasLink = !!location.hash;
history.replaceState(null, "", location.pathname);
const message = document.getElementById("message");
const requestForm = document.getElementById("request-form");
const resetForm = document.getElementById("reset-form");
if (hasLink) {
  requestForm.hidden = true;
  document.getElementById("new-link").hidden = false;
  if (params.get("uid") && /^[a-f0-9]{64}$/.test(params.get("token") || "")) {
    resetForm.hidden = false;
    message.textContent = "Choose a new password. This signs out all devices. You can then sign in again.";
  } else {
    message.textContent = "This recovery link is incomplete. Request a new email.";
  }
}

async function submit(form, path, body) {
  const button = form.querySelector("button");
  button.disabled = true;
  message.textContent = "Please wait…";
  try {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(response.status === 429 ? "Too many tries. Wait a minute and try again." : "Could not complete your request. Try again.");
    const { result } = await response.json();
    message.textContent = result.msg;
    if (result.ok && form === resetForm) {
      resetForm.reset();
      resetForm.hidden = true;
    }
  } catch (error) {
    message.textContent = error.message || "Could not complete your request. Try again.";
  } finally {
    button.disabled = false;
  }
}

requestForm.addEventListener("submit", event => {
  event.preventDefault();
  submit(requestForm, "/api/account/recover", { identifier: requestForm.elements.identifier.value });
});
resetForm.addEventListener("submit", event => {
  event.preventDefault();
  if (resetForm.elements.password.value !== resetForm.elements.confirmation.value) {
    message.textContent = "The new passwords do not match.";
    return;
  }
  submit(resetForm, "/api/account/reset-password", { uid: params.get("uid"), token: params.get("token"), password: resetForm.elements.password.value });
});
