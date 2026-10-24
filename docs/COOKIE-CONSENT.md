# Optional analytics and advertising

The consent controls are implemented in `client/core/cookies.js`. Google Analytics
4 is supported directly or through Google Tag Manager. AdSense remains disabled
pending selection and integration of a certified consent platform. Do not paste
tracker scripts directly into the HTML.

## Your Google Tag Manager container

Your supplied ID is `GTM-W8SN84LF`. This is a container ID, not a GA4 measurement
ID. In the VPS production `.env`, set:

```dotenv
GTM_CONTAINER_ID=GTM-W8SN84LF
GA4_MEASUREMENT_ID=
```

Restart `blackfedora.service` afterward. GTM takes precedence if both IDs are set.
The container is never downloaded until analytics consent is granted. Accepting
advertising alone does not load GTM or ads. The application queues analytics
consent before loading GTM; all Google advertising consent signals remain denied.
Withdrawal clears accessible GA cookies and reloads the page, which blocks GTM
on the next load. Changes also apply across tabs.

### Required container configuration before publishing

The application cannot inspect or enforce arbitrary tags inside your private GTM
container. Keep this container for analytics only until the AdSense CMP is ready.
Do not include Custom HTML trackers, AdSense, remarketing, advertising tags, or
tags that ignore consent. Configure additional `analytics_storage` consent checks
for analytics tags and review every tag, including third-party templates.

1. Create the GA4 web data stream and Google tag in GTM using its `G-...` ID.
2. Create a Custom Event trigger named `blackfedora_analytics_ready` and use it
   for the Google tag; avoid an additional All Pages tag or duplicate page views.
3. Create Data Layer Variables for `blackfedora_page_location`,
   `blackfedora_page_referrer`, and `blackfedora_page_title`. Use those as the tag's
   `page_location`, `page_referrer`, and `page_title` configuration values.
4. Set `allow_google_signals=false`, `allow_ad_personalization_signals=false`,
   `cookie_domain=none`, `cookie_path=/`, `cookie_expires=15552000`, and
   `cookie_update=false` in the Google tag configuration.
5. Turn off Enhanced Measurement in the GA4 stream. It can collect additional
   URLs, form interactions, and other data beyond the single sanitized page view
   sent by this integration. Add reviewed custom events separately if needed.
6. Preview the container and confirm it sends no analytics request before opt-in
   or after rejection. Verify rejection, analytics-only consent, and withdrawal
   with the browser's Network and Cookies panels. Publish the reviewed container.

GTM can execute arbitrary code that changes independently of this repository.
Recheck consent and data handling whenever someone edits the container.

## Direct GA4 alternative

To skip GTM, leave `GTM_CONTAINER_ID` blank and set `GA4_MEASUREMENT_ID=G-...` in
the production `.env`, then restart. The direct adapter applies the settings
above, sends one sanitized page view after opt-in, and never enables Google
advertising signals. Disable Enhanced Measurement in the stream here as well.

## AdSense setup still needed

Your publisher ID is `ca-pub-2291100587432740`. The public `client/ads.txt` contains
`google.com, pub-2291100587432740, DIRECT, f08c47fec0942fa0`, following
[Google's ads.txt format](https://support.google.com/adsense/answer/12171612?hl=en).
The server allows anonymous GET/HEAD requests to `/ads.txt` so Google's crawler
can read it. Publishing this seller declaration does not load advertising scripts
or enable ads. After deploying, check `https://YOUR-DOMAIN/ads.txt` and use the
AdSense Sites page to request an ads.txt recheck.

Choose a Google-certified consent management platform (CMP). The existing custom checkbox is not a certified CMP.
Google requires a certified CMP integrated with the IAB TCF for personalized ads
in the EEA, UK, and Switzerland. Google's Privacy & messaging is one available
option; creating and publishing its message requires access to your AdSense account.
Keep advertising tags out of GTM until that integration is complete.

After a CMP is chosen, connect its consent and revocation APIs, update this policy
with the actual ad partners and cookies, bump the consent version, configure the
ad placements and any required `ads.txt`, and verify real ad requests against the
CMP's choices. A boolean environment variable claiming CMP readiness is not a
substitute for these working signals.

References: [Google's CMP requirement](https://support.google.com/adsense/answer/13554116?hl=en),
[Google Privacy & messaging setup](https://support.google.com/adsense/answer/10960768?hl=en),
[GA4 cookie configuration](https://developers.google.com/analytics/devguides/collection/ga4/reference/config),
and [Google's analytics opt-out control](https://developers.google.com/tag-platform/security/guides/privacy).

## Current behaviour

- Necessary storage is always available. Players can use the game after rejecting optional tracking.
- Analytics and advertising default to false, including for old acknowledgements, malformed records, expired choices, and unavailable storage.
- Accept all, Reject optional, and Save choices apply immediately.
- The footer has Cookie settings and a one-click withdrawal of both optional categories.
- Choices are stored under `BlackFedora.cookieConsent` with a policy version and timestamp, valid for up to 180 days.
- Saving in another tab or clearing site storage updates the current tab's consent state.
- A local choice record is a browser preference; it is not an independently verified server-side consent audit log.

## Connecting a provider

1. Choose the vendor and supply its public tracking or publisher ID. Do not expose secret API keys.
2. Document its identity, purposes, data, cookie names, lifetimes, and privacy controls in `client/cookies.html`.
3. Bump `CONSENT_VERSION` in `client/core/cookies.js` before enabling the integration. Old choices must not authorize a newly added vendor or purpose.
4. Integrate through `onCookieConsentChange` and check the required category before creating any script, iframe, image beacon, preconnect, or network request.
5. Implement the vendor's supported disable/withdrawal API, cancel pending initialization, stop timers and requests, remove removable cookies, and clean up its UI when the category becomes false. Removing a script element alone does not stop code that has already executed. Where safe teardown is impossible, persist the refusal before reloading and ensure the next page never loads that vendor.
6. Check consent again after asynchronous setup, so a withdrawal during loading cannot activate tracking afterward.
7. Test actual browser network activity and cookies before consent, after accepting each category independently, after rejection, and after withdrawal. Never send credentials, session tokens, chat content, payment details, or private player records as analytics events.

Available exports:

```js
import {
  getCookieConsent,
  hasCookieConsent,
  onCookieConsentChange,
} from './core/cookies.js';

// Returns a copy; unknown categories are denied.
const allowed = hasCookieConsent('analytics');

// Immediately supplies the current choice and every subsequent change.
// Connect a real provider only after implementing BOTH start and stop paths.
const unsubscribe = onCookieConsentChange((choice) => {
  // choice.necessary is true.
  // choice.analytics and choice.advertising are independent booleans.
  // Enable or disable your provider here according to its documented API.
});
```

Do not treat this hook alone as a complete third-party integration. Each vendor
needs its own consent enforcement and cleanup. Some advertising platforms also
require a certified consent management platform and their specified consent
signals; check the selected vendor's requirements before enabling ads.

References: [AP guidance on clear cookie banners](https://autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies/heldere-en-misleidende-cookiebanners),
[AP guidance on tracking cookies](https://autoriteitpersoonsgegevens.nl/themas/internet-slimme-apparaten/cookies/tracking-cookies),
and [Google's basic versus advanced consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode).
