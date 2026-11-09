# BlackFedora: paid Reddit test campaign

Status: local draft. No campaign has been created in an ad account, published, or funded.
Confirmed scope: €200 total over ten days, targeting the Netherlands and United
Kingdom. No start date is assigned.

## Campaign settings

| Setting | Draft value |
| --- | --- |
| Campaign name | BlackFedora — Make your name — First Reddit test |
| Business | CODEKEYS LTD |
| Website | https://blackfedora.nl/ |
| Goal | Bring relevant players to the game; ultimately acquire returning players |
| Initial Reddit objective | Traffic, optimized for clicks |
| Structure | One campaign, one ad group, two image ads |
| Total budget | €200 across the entire campaign, including any additional billing charges |
| Schedule | Ten days from the selected start date |
| Average pace | Up to €20/day before reserving any billing charges; lifetime-budget delivery can vary by day |
| Currency / billing | EUR budget; check account currency and final billing charges before entering the media cap |
| Geography | Netherlands and United Kingdom in the same ad group |
| Language | English creative |
| Audience | Start with the closest available gaming/RPG interest options; verify the exact options and forecast in Ads Manager |
| Devices | Desktop and mobile |
| Placement | Feed, if selectable in the campaign flow |
| CTA | Play Now if offered; otherwise Learn More |
| Comments | Enable if someone can check and answer them each day |

Traffic supports click optimization. Sales can optimize for SignUp when suitable
measurement is configured; this draft does not claim that integration exists.
See [Reddit campaign objectives](https://business.reddithelp.com/articles/Knowledge/Ad-campaign-objectives).

Use one budget control for the total. Do not set €200 separately for each
ad or ad group. If the billing currency is not EUR, confirm a numerical limit in
that currency first. Set the media budget below €200 if additional billing
charges would take the final total over €200. Check the billing summary before
publishing. A daily budget alone is not the intended total-spend limit.
Reddit describes daily and lifetime budgets in its
[campaign setup guide](https://www.business.reddit.com/learning-hub/articles/how-reddit-ads-work-for-smbs).

Audience selection is a proposed strategy, not a platform requirement. Start
with available interest targeting, inspect the audience estimate, and avoid
adding numerous narrow filters. Reddit's
[audience documentation](https://business.reddithelp.com/articles/Knowledge/reddit-audiences)
describes interest and community targeting; community targeting is not a promise
that an ad will appear inside a particular subreddit.

## The two ads

Use the **same** image and audience for both ads to compare headline hooks.
Delivery may be uneven, so this is an exploratory test rather than a controlled
experiment with a guaranteed winner.

**Shared image:** [launch-square-1080.png](../assets/launch-square-1080.png)
(1080×1080 PNG, 284,892 bytes). This is promotional artwork, not a gameplay screenshot.
Both headlines are under 80 characters. The image is below Reddit's 3 MB limit;
square 1080×1080 is a listed format. Check the actual placement preview before
launch. [Official image specifications](https://business.reddithelp.com/articles/Knowledge/image-ad-specifications).

### Ad A — Atmosphere

**Headline:** Your next empire starts with $400 and a bad idea. Play BlackFedora free.

**Destination:** https://blackfedora.nl/?utm_source=reddit&utm_medium=paid_social&utm_campaign=make_your_name_test&utm_content=empire_a

### Ad B — Gameplay

**Headline:** Craft. Trade. Build a mafia family. Play BlackFedora in your browser.

**Destination:** https://blackfedora.nl/?utm_source=reddit&utm_medium=paid_social&utm_campaign=make_your_name_test&utm_content=gameplay_b

The $400 in Ad A is fictional starting game cash. It is not a prize or real-money
offer. Keep the game identity visible. Do not add claims about player numbers,
earnings, or an absence of paid advantages.

Image ads use a headline, image, and destination URL. The longer copy in
[the Reddit ad draft](08-reddit-ad.md) is reference copy for a format that
supports a body; do not expect a body-text field in an image ad.

## Setup worksheet

1. Open Reddit Ads Manager and select the correct business/ad account.
2. Use Netherlands and United Kingdom; verify billing details and select start/end dates ten days apart.
3. Create the named campaign with Traffic and click optimization.
4. Create one ad group with the selected location and gaming audience.
5. Set the lifetime media cap and schedule at the available budget level, keeping the final bill within €200.
6. Create Ad A and Ad B using the shared image and their individual tracked URLs.
7. Inspect desktop/mobile previews and verify each destination opens the registration page.
8. Save as a draft and review all settings before publishing.

The [ads worksheet](../copy/reddit-paid-ads.csv) is a copy/paste worksheet, not
a verified Reddit bulk-import format.

## Measurement: what is and is not ready

Reddit Ads Manager can supply spend, impressions, clicks, CTR, and CPC. Use these
for the initial traffic test. Export a report by ad and country so geography and
uneven ad delivery remain visible.

Repository inspection found no built-in Reddit Pixel/CAPI or completed-registration
event. Direct GA4 uses a page URL with query parameters removed, and the GTM
integration also supplies a sanitized page URL. **The UTM links above do not,
by themselves, provide verified signup attribution in the current implementation.**
A separately configured GTM container has not been inspected.

Before claiming cost per signup or optimizing for SignUp, implement and verify
campaign attribution and completed-registration measurement with the existing
consent controls. Do not send passwords, email addresses, account tokens, or
arbitrary URL parameters to analytics. Tracking implementation is a separate
task, not a feature delivered by this campaign draft. Reddit describes the
[Pixel/CAPI measurement setup](https://www.business.reddit.com/learning-hub/articles/how-reddit-ads-work-for-smbs).

Until attribution is verified, record campaign signups and returning players as
**unknown**, rather than treating all new accounts as ad conversions. Do not
report unavailable metrics as zero.

Use [the reporting worksheet](../copy/reddit-campaign-report.csv). Calculate:

- CTR = clicks / impressions × 100.
- CPC = spend / clicks, when clicks are greater than zero.
- Cost per signup = spend / attributed completed signups, only once measured.

## Ten-day operating plan

- **Before launch:** select start/end dates and verify billing; test registration and both
  landing URLs on desktop/mobile. Review the public contact page and payment copy.
- **Days 1–3:** check approval, delivery, spend, links, and comments. Fix broken
  destinations immediately. Keep the audience and headline test stable otherwise.
- **Days 4–7:** compare spend, clicks, CPC, and measured player quality if available.
  Do not declare a winner when one ad has barely delivered or results are sparse.
- **Days 8–10:** continue a useful test or pause it if visitors are irrelevant or
  the site is failing. Finish with an export of actual spend and results.
- **Afterwards:** choose whether to fund another test using observed results.
  Do not automatically renew or increase the €200 total budget.

The daily average is a planning figure, not a forecast. No click, signup, revenue,
or player-retention result is promised.

## Useful replies to ad comments

**What is it?** A persistent, text-based browser mafia RPG with jobs, crafting,
player trading, families, and turf competition.

**Is it free?** You can play for free. There is also an optional paid gold store
for cosmetics and conveniences, and players can trade gold for in-game cash.

**Is it a money-making game?** No. Cash in the game is fictional; this is not an
earnings opportunity.

**I found a bug.** Which screen and action caused it? You can contact
contact@blackfedora.nl. Please do not post credentials or private account details.
