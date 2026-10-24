const COOKIE_NOTICE_KEY = "BlackFedora.cookiesAcknowledged";
const COOKIE_NOTICE_VERSION = "2026-10-24-v1";

function initializeCookieNotice() {
  const banner = document.getElementById("cookie-banner");
  const accept = document.getElementById("cookie-accept");
  const review = document.getElementById("cookie-review");
  if (!banner || !accept || !review) return;

  let acknowledged = false;
  try {
    acknowledged = localStorage.getItem(COOKIE_NOTICE_KEY) === COOKIE_NOTICE_VERSION;
  } catch {}
  banner.hidden = acknowledged;

  accept.addEventListener("click", () => {
    try {
      localStorage.setItem(COOKIE_NOTICE_KEY, COOKIE_NOTICE_VERSION);
    } catch {}
    banner.hidden = true;
    review.focus();
  });
  review.addEventListener("click", () => {
    banner.hidden = false;
    banner.scrollIntoView({ block: "nearest" });
    accept.focus();
  });
}

export { initializeCookieNotice };
