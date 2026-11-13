# BlackFedora

A persistent, text-based mafia city in the spirit of Torn: one continuous world with no rounds, an economy made by the players
(they craft, price and trade everything), and 1930s sepia photograph art. This repo is the server/client split of the game.

```
shared/   the rules and data both sides use (TypeScript): items, recipes, districts, crimes, formulas, art sanitizer
server/   the authoritative game server (TypeScript): rules, storage, HTTP API, live updates, PNG rendering
client/   the browser app (static files; the shared code is compiled into client/shared/)
docs/     architecture and scaling notes
```

## Run it

Plan gameplay changes with the [fillable Game Design Document](docs/GAME-DESIGN.md).
Edit it locally and send the completed file back for implementation planning.

For combat approaches, defensive stances and scheduled family turf operations, see the [competitive gameplay rules](docs/COMPETITION.md).

For artwork and visual changes, follow the [art direction prompt](docs/ART-DIRECTION.md).

For server structure and extension examples, read the [server development guide](docs/SERVER.md).

For a Linux VPS with HTTPS, systemd, backups, and automatic deployments from GitHub,
follow [the VPS installation guide](docs/VPS-INSTALL.md).

Needs **Node 22.18 or newer**. Run `npm install` first (includes Sharp for PNG rendering).
The start, development and test scripts use `tsx` to load TypeScript, including on Linux
Node builds that omit native TypeScript support. Deploy with `npm start`; `tsx` is a runtime dependency.
`npm start` and `npm run dev` rebuild `client/shared/` automatically before launching the server.
If you serve static files with a reverse proxy, its document root must be the `client/` directory
so `/shared/index.js` resolves to `client/shared/index.js`; alternatively, proxy all requests to the Node server.
Copy `.env.example` to `.env` in the project root and edit your settings. The server loads it
automatically on startup; variables already set in the host environment take precedence.
Restart the server after changing `.env`.

```bash
npm start                     # http://localhost:8787 with the example .env (data in server/data/BlackFedora.sqlite)
npm test                      # rules, accounts, client modules, storage, HTTP, live updates and art sanitizer
npm run typecheck             # needs `npm install` first (TypeScript + @types/node)
npm run build:client          # only after you change anything in shared/src
npm run build:art             # rebuild SVG sources and PNGs after editing scripts/art-sources
```

Create an account with a username, password and optional character alias. Sign in from any browser to resume the same character.
Different players see each other live (market, wire, chat, turf). Accounts and progress persist in the server's SQLite database.

Optional: set `ANTHROPIC_API_KEY` to turn on the portrait and crest studio, where Claude draws players' portraits and family crests.
See `.env.example`.

Artwork is served as real PNG images. Prebuilt scenes, skyline, icons and paper texture live in
`client/assets/art/`; their hashed filenames allow long-lived browser caching. Original SVG generators
remain in `scripts/art-sources/` for rebuilding and are not loaded by the browser. Standalone editable
SVG files are exported to `artwork/`; see [the vector source guide](artwork/README.md). Icons use PNG masks
to follow the current theme colour. Portraits and crests are rasterized by `/art/figure.png`, with a bounded
server cache and browser caching. Existing saved drawings and the art studio keep their sanitized shape
data, so no player-data migration is needed. Sharp must also be installed on the deployed server.

## Gold store

Players buy **gold** with real money through Stripe Checkout and spend it in the Store tab on cosmetics (a gilded name,
titles under their name) and conveniences (an alias change, leaving jail or hospital at once). Gold adds no power,
cash, items or experience. Players can sell gold to each other for cash on the Market's Gold tab (actions `glist gbuy gunlist`,
collection and world topic `goldmkt`): gold bought with money is held for 14 days first (`GOLD_HOLD`, most card disputes arrive
by then), the house keeps 10% of the cash (`GOLD_FEE`), and every sale goes into the trade history so staff can reverse it.
Gold from staff grants or bought from other players can be resold right away. Gold never moves through `send`. Packs and prices are `GOLD_PACKS` and `STORE_ITEMS` in
`shared/src/data.ts` (run `npm run build:client` after changing them).

* Set `STRIPE_SECRET_KEY` (test key `sk_test_...` first), `STRIPE_WEBHOOK_SECRET` and `PUBLIC_URL`. Without a key the store
  shows but buying is off.
  With `NODE_ENV=production`, startup refuses test keys and requires a live secret or restricted key (`sk_live_...` or `rk_live_...`).
* In the Stripe dashboard add a webhook endpoint `https://<your-domain>/api/stripe/webhook` with the events
  `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `charge.refunded`,
  `charge.dispute.created`, `charge.dispute.updated` and `charge.dispute.closed`. Locally: `stripe listen --forward-to localhost:8788/api/stripe/webhook`.
* A purchase is credited once, by the webhook or when the player returns from Checkout (the server asks Stripe), whichever is first.
  Refunds take the gold back (a balance can go below zero). Purchases, refunds and disputes go to the staff audit log;
  the player inspector shows each player's purchases and gold history, and admins can give or take gold.
* Fraud tracking: each purchase records the player's address at checkout, the card (Stripe fingerprint, brand, last 4,
  country) and Stripe Radar's risk level and score. The Mod tab's Payments panel lists every purchase with totals and
  warnings: one card used by several accounts, a card with a chargeback, elevated Stripe risk, an account under a day old,
  an address shared with other players, earlier refunds or chargebacks. Emails and addresses are shown to admins only.
* A chargeback freezes the player's gold (no gold market selling, no buying gold) and pulls their gold listings. If the
  chargeback is lost the gold from that purchase is taken back; the freeze lifts once no dispute is open. Staff can also
  freeze and unfreeze a player's gold from the inspector (`goldfreeze` mod action).
* Collections: `purchases` (one per checkout), `gold` (one row per change). SQLite views `store_purchases` and `gold_log`.

## How it works

* **The server decides everything.** The client sends intents (`{a:'buy', args:{id, qty}, rid}`); the server validates, applies them
  inside one storage transaction and returns the player's new state. Sales, muggings, bounties and street tax change several
  players at once, atomically. A modified client cannot give itself cash.
* **Time-based recovery.** Energy, nerve, life, heat and crafting are computed from timestamps when a player is read. Nothing ticks in the background.
* **Retry-safe.** Every action carries a request id. A retried request returns the original result instead of running twice.
* **Live updates.** The server pushes "market changed" style events over Server-Sent Events; clients refetch what changed.
* **Storage behind one small interface** (`server/src/store/types.ts`): JSON documents in collections, with transactions. SQLite and an in-memory
  store ship today. Postgres is the planned next adapter (see `docs/SCALING.md`).

## HTTP API

See the [complete API reference](docs/API.md) for authentication, request and response
formats, every gameplay action, live updates, account settings, payments, and staff endpoints.

| Method and path | What it does |
|---|---|
| `POST /api/register` `{username, password, name?}` | Creates an account and player, sets a session cookie, returns `{uid}` |
| `POST /api/login` `{username, password}` | Signs in to an existing character and sets a session cookie |
| `POST /api/logout` `{}` | Revokes the current session and clears its cookie |
| `POST /api/account/claim` `{username, password}` | Adds credentials to an authenticated legacy player, preserving progress |
| `GET /api/me` | The player's own state, brought up to date |
| `GET /api/messages?folder=inbox` | Own private inbox; use `folder=sent` for sent mail and `before` for older pages |
| `GET /api/world?topics=market,feed` | The shared city (players, market, orders, bounties, families, roster, turf, feed, chat) |
| `POST /api/act` `{a, args, rid}` | Performs an action, returns `{result, state}` |
| `POST /api/art/draw` `{kind, desc}` | Asks Claude for a portrait or crest (needs the API key) |
| `GET /api/events` | Server-sent events: `change` with the topics that changed |
| `GET /api/mod` | Staff only: active bans and mutes, staff list and the latest 100 audit log entries |
| `GET /api/mod/player?uid=` | Staff only: the player inspector |
| `POST /api/mod` `{a, args}` | Staff only: `ban mute unban unmute delchat rename famrename role resolve filter clearart clearcrest ipban ipunban adjust takeitem undo`. Every action needs `args.reason` |
| `GET /api/store` | Gold packs, store items, the player's gold and purchases |
| `POST /api/store` `{a:'checkout', args:{pack}}` / `{a:'confirm', args:{id}}` | Starts Stripe Checkout / credits a paid checkout on return |
| `POST /api/stripe/webhook` | Stripe events (signature checked; exempt from the browser header filter) |
| `GET /api/config`, `GET /api/health` | Feature flags, liveness |

Actions: `pmsend pmread report ignore hustle crime craft equip unequip use pawn list buy unlist order fill uncancel send mug bounty uncbounty fnew fapply fok fkick fhand fdis fmotto artuse artclear dep wd clinic bail chat shop title glist gbuy gunlist`.
Usernames are case-insensitive, with 3?24 letters, numbers or underscores. Passwords must contain at least 10 characters
and at most 256 bytes. The server stores salted scrypt password hashes and hashed session tokens. Sessions expire after
30 days and use HttpOnly, SameSite=Lax cookies. Set `NODE_ENV=production` behind HTTPS to enable Secure cookies.
POST requests require JSON and reject cross-origin browser requests.

All pages, artwork and game API routes filter request headers before doing work. Missing, oversized or
obvious script/automation User-Agent values (including Python clients, curl, Node and headless Chrome)
are rejected with `403 browser_required`; malformed or duplicate checked headers receive `400 invalid_headers`.
API requests with cross-origin browser fetch metadata or an invalid/different Origin receive
`403 forbidden_origin`. Fetch metadata remains optional for older browsers and development over HTTP.
External links and bookmarks can still open the website. `GET /api/health` remains open to uptime monitors.
This is a coarse browser filter: scripts can copy accepted browser headers, and browser automation can
still pass. Authentication and rate limits remain necessary. Unusual browsers or privacy tools that remove
User-Agent or Accept may be rejected.

The browser never writes account credentials, tokens or game progress to localStorage. Existing players are offered a one-time
upgrade using their old browser key; successful migration preserves their character, revokes the old key, and removes it from localStorage.
New sessions use cookies automatically, including live updates. Legacy bearer tokens remain accepted for compatibility.

The browser client uses native ES modules, organized by feature:

```text
client/
  main.js           browser entry point
  app.js            startup and session restoration
  app/              page rendering, navigation, event dispatch and HUD
  core/             in-memory state, API requests, shared-rule adapters and live updates
  components/       reusable buttons, panels, tables, item displays, timers, toasts and PNG art
  features/         home, streets, workshop, stash, market, players, family, wire, ranks, downtown, auth, art
```

Each feature has an `index.js` descriptor and a `view.js` where it renders a screen. Interactive features own their
`actions.js`, with `selectors.js` for derived data where needed. Workshop, stash and market panels are broken into
feature-local `components/`. The registry in `client/features/index.js` combines feature navigation, screens, actions
and DOM events. Imports are free of DOM setup; application startup binds events once.

## Moderation

Staff roles come from the `roles` list on each row of the `accounts` collection: `superadmin`, `admin` or `moderator`
(`banned` in that list is a permanent ban). Anyone with a staff role sees a **Mod** tab. Set the first superadmin in the database
(`UPDATE accounts SET roles = 'superadmin' WHERE username = 'yourname';`, see below); after that, admins can make moderators and superadmins can make admins from the Mod tab. Changes apply on the next request.

* **Ban** (hours, or 0 for permanent) signs the player out everywhere, closes their live connection and blocks login and every API call until it ends.
* **Mute** stops a player from posting street talk for a number of hours.
* **Remove** next to a street-talk line (staff only) deletes that message.
* **Rename** replaces an offensive player alias or family name (optionally clearing the motto) and frees the old name.
* Staff can only act on players below their own level. Admins grant or remove moderators; only superadmins grant or remove admins.
* **Reports**: players can report a street-talk message or a player (from their profile). Open reports appear at the top of the
  Mod tab with a count on the tab; staff close them with a note. Each player can have 10 open reports and send one every 20 seconds.
* **Word filter**: blocked words are starred out in street talk and refused in aliases, family names, tags and mottos, catching
  swaps like `0` for `o` and `$` for `s`. Links in street talk are refused. Admins edit the list (and allow links) on the Mod tab.
  A default list applies until then.
* **Ignore**: players can hide someone's street talk and block private messages between both players from their profile or inbox. It is saved on the server and follows them to any browser.
* **Inspect** a player from the Mod tab (or by clicking a name in reports and shared addresses): their account, cash, vault,
  stash, the last 60 days of trades (market buys, deliveries, items sent, muggings, bounties), addresses, reports and staff history.
* **Reverse a trade** from the inspector: cash and goods go back where they came from, as far as the receiver still has them,
  and the result says what was missing. Staff can also take cash or items directly; only admins can give cash.
* **Clear portrait / Clear crest** removes an offensive drawing.
* **Addresses**: the server remembers which address each player signs up, logs in and plays from. The Mod tab lists players who
  share an address. Admins see the addresses themselves and can ban one (or all of a player's addresses along with a ban), which
  blocks sign-ups, logins and play from it. Set `TRUST_PROXY=1` when the server runs behind a reverse proxy so the real address is used.
* Every staff action requires a reason and is written to the `modlog` collection, shown as the audit log on the Mod tab.

## Settings

The **Hospital** and **Prison** tabs list current patients and prisoners, their
remaining time, and the cost to help. Pay from your pocket cash to treat and
discharge a patient (restoring at least half life) or post a prisoner's bail.
You can help yourself or another player. Prices use the recipient's level and
remaining time, following the same rules as the Downtown clinic and jail office.
Recipients see who helped them in their activity log.

The **Messages** tab provides private inbox and sent folders, replies, unread indicators and older-message pages. A verified email is required **only to send**; anyone can receive, read, block and report messages. Link and verify your email in Settings. Changing or removing it disables sending until the new address is verified. Messages stay inside the game; email addresses are never shared with other players. Sending is limited to 1,000 characters, one message per 10 seconds and 60 per hour. Ignores and mutes apply, and recipients can report a message to share its text with staff. Private messages are stored separately from public world topics and are never posted to the public feed.

The public [cookie policy](client/cookies.html) documents the session cookie, theme
storage, legacy login migration, and Stripe-hosted Checkout. It is linked before
registration, in the site footer, in Settings, and in the Store. Update it when
adding storage, tracking, or hosting/security services that set additional cookies.
Cookie settings offer Accept all, Reject optional, and separate analytics and
advertising choices. Optional categories default to off; choices last up to 180
days and can be changed or withdrawn in the footer. Earlier notice acknowledgements
do not grant tracking permission. This does not accept separate Terms of Service.
Google Analytics 4 can be configured directly or through Tag Manager and loads
only after analytics consent. AdSense supports Google Privacy & messaging, with ad
requests gated by local opt-in and the CMP's live consent result. Its loader URL
defaults to blank; publish your message and follow [the tracking integration guide](docs/COOKIE-CONSENT.md) to enable it.

For a direct Google tag, set `GOOGLE_TAG_ID` to your `GT-...` or `G-...` ID.
It takes precedence over `GA4_MEASUREMENT_ID`; `GTM_CONTAINER_ID` takes precedence
over both. Only one analytics loader runs.

The **Settings** tab lets each player pick a colour theme (match the device, light or dark), link or remove an email address,
and change their password. The theme is saved on the account (`accounts.theme`) so it follows the player to every device.
Email and password changes need the current password and share the login rate limit. An address can be linked to one
account only (the `emails` collection maps each address to its username). A password change signs out every other session.

Verification emails use [Resend](https://resend.com/docs/api-reference/emails/send-email). Verify your sending domain
in Resend and add its required DNS records, then set `RESEND_API_KEY`, `EMAIL_FROM` (for example,
`"BlackFedora <noreply@blackfedora.nl>"`) and `PUBLIC_URL=https://blackfedora.nl` in the server's `.env` and restart.
The key stays on the server. Without it, email linking still works and delivery is disabled. When a key is configured,
startup requires a valid sender and public HTTPS origin (HTTP localhost is accepted in development).

Linking an address sends a verification email automatically. Existing players can use **Resend verification email**
in Settings. Links expire after 24 hours, work once, and open a confirmation page that also works while signed out.
Resends have a persistent one-minute cooldown, including failed deliveries and address changes. Sending a new link,
changing the address or removing it invalidates the previous link. Only a token hash is stored on the account;
the raw token travels in the email link's fragment, which the confirmation page removes from browser history.
Delivery errors leave the email linked and unverified, with a message to retry.

**Forgot username or password?** on the sign-in form opens account recovery. Enter a username or linked email address
(case-insensitive). The linked mailbox receives the username and a password reset link, valid for 30 minutes and one use.
An email does not need to be verified beforehand: completing recovery proves access and marks it verified.
Requests always show the same message, including unknown accounts, accounts without an email and delivery failures.
Requests share the login IP rate limit and have a persistent one-minute account cooldown across both lookup methods.
Changing/removing the email, changing the password or requesting a new link invalidates earlier reset links.
A successful reset ends all sessions and live connections; the player signs in again. Recovery does not remove bans.
Recovery uses the same Resend configuration as verification; accounts without a linked email cannot use it.

## Today's deaths

The home page lists everyone knocked out cold since midnight (on the viewer's clock) and what did it: mugged by a player
(with the weapon they used), beaten by the player they tried to mug, or a botched job (with the job's name). Nobody
dies for good: a "death" is the knockout that sends a player to hospital. Each one is stored in the `deaths` collection
(readable as the `deaths` view) and sent live as the `deaths` world topic; entries older than two days are pruned.

## The Marrow Bay Ledger (news)

The home page opens with a newspaper. Players with `newsagent` in their account `roles` (reporters) see **Write an article** on the
masthead; staff (moderator and up) can write too. Admins make or remove reporters from the Mod tab, or set the role in the database
(`UPDATE accounts SET roles = 'newsagent' WHERE username = 'theirname';`). Headlines are 4 to 90 characters and copy 20 to 3000;
the word filter refuses blocked words and links, muted players cannot publish, and each reporter can publish once a minute.
Reporters can pull their own articles and staff can pull anyone's. Publishing and pulling are written to the audit log.
Articles live in the `news` collection (readable as the `news` view); the paper keeps the latest 30 and shows 12.

## Looking at the database

The game keeps everything in one table, `docs`, as JSON rows (one row per document, grouped by `coll`). That keeps the storage
adapter tiny, but it is hard to read. So on every start the server also creates read-only **views** in the SQLite file, one per
collection, with named columns and readable UTC dates: `accounts`, `players`, `families`, `family_members`, `market_listings`,
`buy_orders`, `bounties`, `turf`, `wire_feed`, `chat`, `sessions`, `bans_and_mutes`, `mod_log`, `reports`, `word_filter`, `trade_history`, `addresses` and `banned_addresses`
(empty until an admin first saves the filter). Open the file in a tool such as
DB Browser for SQLite and browse those instead of `docs`. Password hashes are left out of `accounts`.

The views are for looking. The one exception is the `roles` column of `accounts`, which can be edited as a comma-separated list:

```sql
UPDATE accounts SET roles = 'superadmin' WHERE username = 'yourname';
```

Make other changes through the game, and stop the server before editing the file by hand.

## Known limits

* Account recovery requires access to the linked mailbox and configured email delivery. Players without a linked email must keep their username and password.
* Keep backups of the server SQLite database: accounts and progress depend on that data. `STORE=memory` is for disposable testing only.
* SQLite runs one write at a time. That is fine for a first community; move to Postgres when concurrency grows.
* The Postgres adapter and Redis pub/sub are designed for, not built.
* Tests, the type-check and a two-browser run were done against Node 22 here; the Claude art studio was tested with a stub artist, not against the live API.
