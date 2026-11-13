# Optional analytics and advertising

The consent controls are implemented in `client/core/cookies.js`. Google Analytics
4 is supported directly or through Google Tag Manager. AdSense uses Google
Privacy & messaging and requires both the player's local advertising choice and
the CMP's live consent result. Leave the CMP script URL empty to keep ads disabled.
Do not paste additional tracker or AdSense tags directly into the HTML or GTM.

## Your Google Analytics 4 measurement ID

Your GA4 measurement ID is `G-FDQT2E4HGL`. For the direct, consent-gated
integration, use these production `.env` settings:

```dotenv
GA4_MEASUREMENT_ID=G-FDQT2E4HGL
GTM_CONTAINER_ID=
```

Restart `blackfedora.service` after changing the environment. Keeping the GTM
setting blank selects the direct GA4 adapter, which loads only after analytics
opt-in. Turn off Enhanced Measurement in the GA4 web stream as described below.
AdSense and Google Privacy & messaging use their separate settings.

## Google Tag Manager alternative

For a direct [Google tag](https://developers.google.com/tag-platform/gtagjs),
set `GOOGLE_TAG_ID` to your `GT-...` or `G-...` ID and leave `GTM_CONTAINER_ID`
blank. `GOOGLE_TAG_ID` overrides the legacy `GA4_MEASUREMENT_ID` setting.
The precedence is `GTM_CONTAINER_ID`, then `GOOGLE_TAG_ID`, then
`GA4_MEASUREMENT_ID`; only one loader runs. Restart after changing settings.
Use a tag connected only to your reviewed analytics destination, with Enhanced
Measurement disabled as below. Advertising destinations and `AW-`/`DC-` IDs
are outside this analytics integration. Consent gating, sanitized page data,
cookie settings, and withdrawal follow the direct GA4 rules below.

For compatibility, a `G-...` or `GT-...` ID placed in `GTM_CONTAINER_ID` is
treated as a direct Google tag, with no Tag Manager container loaded. An explicit
`GOOGLE_TAG_ID` overrides this fallback. Other malformed container IDs are rejected
before deployment switches releases. In the VPS setup, edit
`/var/lib/blackfedora/.env` to move direct tag IDs to `GOOGLE_TAG_ID` and leave
`GTM_CONTAINER_ID` blank, then rerun `sudo systemctl start blackfedora-update.service`.

Your supplied GTM ID is `GTM-W8SN84LF`. If you prefer to manage GA4 through that
container instead of the direct adapter, configure and publish the container as
described below, then use these alternative settings in the VPS production `.env`:

```dotenv
GTM_CONTAINER_ID=GTM-W8SN84LF
GA4_MEASUREMENT_ID=
```

Restart `blackfedora.service` afterward. GTM takes precedence if both IDs are set.
The container is never downloaded until analytics consent is granted. Accepting
advertising alone does not load GTM. The application queues analytics
consent before loading GTM; its Google advertising consent-mode signals remain denied.
AdSense is handled separately through the CMP and TCF.
Withdrawal clears accessible GA cookies and reloads the page, which blocks GTM
on the next load. Changes also apply across tabs.

### Required container configuration before publishing

The application cannot inspect or enforce arbitrary tags inside your private GTM
container. Keep this container for analytics only until the AdSense CMP is ready.
Do not include Custom HTML trackers, AdSense, remarketing, advertising tags, or
tags that ignore consent. Configure additional `analytics_storage` consent checks
for analytics tags and review every tag, including third-party templates.

1. Create the Google tag in GTM using your GA4 measurement ID `G-FDQT2E4HGL`.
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

To skip GTM, leave `GTM_CONTAINER_ID` blank and set `GA4_MEASUREMENT_ID=G-FDQT2E4HGL` in
the production `.env`, then restart. The direct adapter applies the settings
above, sends one sanitized page view after opt-in, and never enables Google
advertising signals. Disable Enhanced Measurement in the stream here as well.

## Google Privacy & messaging and AdSense

Your publisher ID is `ca-pub-2291100587432740`. The public `client/ads.txt` contains
`google.com, pub-2291100587432740, DIRECT, f08c47fec0942fa0`, following
[Google's ads.txt format](https://support.google.com/adsense/answer/12171612?hl=en).
The server allows anonymous GET/HEAD requests to `/ads.txt` so Google's crawler
can read it. Publishing this seller declaration does not load advertising scripts
or enable ads. After deploying, check `https://YOUR-DOMAIN/ads.txt` and use the
AdSense Sites page to request an ads.txt recheck.

The selected CMP is **Google Privacy & messaging**. The application's checkbox
does not replace its consent dialog. Publishing a message needs access to your
AdSense account; it cannot be completed from this repository.

1. In AdSense, open **Privacy & messaging → European regulations → Create**
   (or **Manage**, then create/edit the message).
2. Select your production site and languages. Provide your actual privacy policy
   URL; the cookie policy alone does not document all account, security, or payment
   processing. Select the ad partners and review their purposes.
3. Turn **Do not consent** on so refusal is available on the first screen. Keep
   choices freely accessible and publish the message.
4. This application manages GA4 consent separately. Leave Google's optional
   consent-mode integration off for this setup, so the CMP does not overwrite the
   independent analytics category. AdSense reads the CMP's TCF signals directly.
5. For Auto ads, enable and review placements in **Ads → By site → Edit**. Avoid
   formats that obscure navigation, account forms, or gameplay controls. The
   integration loads the Auto ads publisher script, not manually placed ad units.
6. Set the following in the production `.env`, then restart the service:

```dotenv
ADSENSE_PUBLISHER_ID=ca-pub-2291100587432740
GOOGLE_CMP_SCRIPT_URL=https://fundingchoicesmessages.google.com/i/pub-2291100587432740?ers=1
```

The publisher-specific Google loader above returned HTTP 200 with JavaScript
during setup. This verifies the loader endpoint, not message publication, account
approval, ad eligibility, or the production site's consent behaviour. The
European regulations screen may not expose a separate tagging field. Google
normally deploys messages through publisher tags; a standalone messaging tag is
also available via **Ad blocking recovery → Tagging**, without needing to publish
an ad-blocking-recovery message. Do not enable a recovery wall for players who
reject optional advertising.

The application loads the messaging script only when a player opts into the
local advertising category or opens **Google privacy settings**. It subscribes to
the live TCF API using `CONSENT_API_READY` and `addEventListener`; unknown, failed,
loading, or refused states keep ads off. Applicable consent requires Google as a
permitted vendor, device-storage consent, and the bases needed for basic ads.
Personalized ads additionally require the corresponding personalization choices.
Google's ad tag still validates the full TC string, restrictions, and eligibility.
Outside the applicable region, explicit local advertising opt-in is still required
and the integration requests non-personalized ads.

While the CMP dialog is open, new ad requests pause. Withdrawing the local choice
or changing the CMP to refuse ads pauses requests, removes accessible first-party
ad cookies, and reloads the page. A prior CMP grant cannot override a local refusal.
The Google consent record is not silently erased: use **Google privacy settings**
to change the vendor record, and **Reject optional cookies** to stop this site's
optional services immediately. Third-party cookies require browser controls to remove.

### Verify on the live HTTPS domain

- With cleared site data, confirm neither the CMP nor AdSense loads before any choice.
- Reject optional cookies: the game must remain usable with no ad requests.
- Allow advertising: the Google message should appear, while AdSense stays blocked until a valid decision is received.
- Refuse Google consent and reload: no ads should load despite the local advertising category being selected.
- Grant eligible consent: check AdSense requests and your intended Auto ads placements.
- Open Google privacy settings, refuse, and verify ads stop. Also test the one-click local withdrawal.
- Test CMP blocking/network failure: ads must remain off.

To preview a published European message, use
`https://YOUR-DOMAIN/?fc=alwaysshow&fctype=gdpr`, then opt into advertising or open
Google privacy settings so the messaging script loads. Do not infer successful
production integration from the mocked automated tests; live CMP and ad serving
depend on your published account settings and domain approval.

References: [Google's CMP requirement](https://support.google.com/adsense/answer/13554116?hl=en),
[Google Privacy & messaging setup](https://support.google.com/adsense/answer/10960768?hl=en),
[GA4 cookie configuration](https://developers.google.com/analytics/devguides/collection/ga4/reference/config),
and [Google's analytics opt-out control](https://developers.google.com/tag-platform/security/guides/privacy).
See also the [Google Privacy & messaging API](https://developers.google.com/funding-choices/fc-api-docs)
and [AdSense request pausing and personalization](https://support.google.com/adsense/answer/7670312?hl=en).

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
