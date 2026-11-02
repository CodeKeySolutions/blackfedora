const params = new URLSearchParams(location.hash.slice(1));
history.replaceState(null, "", location.pathname);
const button = document.getElementById("verify");
const message = document.getElementById("message");
if (!params.get("uid") || !/^[a-f0-9]{64}$/.test(params.get("token") || "")) {
  button.hidden = true;
  message.textContent = "This verification link is incomplete. Request a new email in Settings.";
}
button.addEventListener("click", async () => {
  button.disabled = true;
  message.textContent = "Verifying your email…";
  try {
    const response = await fetch("/api/email/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ uid: params.get("uid"), token: params.get("token") }),
    });
    if (!response.ok) throw new Error(response.status === 429 ? "Too many tries. Wait a minute and try again." : "Could not verify your email. Try again.");
    const { result } = await response.json();
    message.textContent = result.msg;
    button.hidden = true;
  } catch (error) {
    message.textContent = error.message || "Could not verify your email. Try again.";
    button.disabled = false;
  }
});
