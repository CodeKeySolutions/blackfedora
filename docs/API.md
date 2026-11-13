# BlackFedora HTTP API

This reference describes the API composed in [server/src/http.ts](../server/src/http.ts)
and implemented in the [feature routes](../server/src/routes/).
Routes are relative to the game origin (by default `http://localhost:8787`). There
is no version prefix. Gameplay rules and balances are enforced by the server.

## Request and response conventions

- Send POST bodies as JSON objects with `Content-Type: application/json`.
  Arrays, primitives, malformed JSON, and `null` are rejected. An empty body is
  treated as `{}`. The normal body limit is 64 KiB.
- JSON responses use `Content-Type: application/json; charset=utf-8`,
  `Cache-Control: no-store`, and `X-Server-Time` (Unix milliseconds).
- Times and deadlines are Unix milliseconds unless a field explicitly names a
  different unit. Game cash and gold are separate currencies; pack `cents` is
  real-money pricing in the smallest unit of the store currency.
- IDs are opaque strings. Use IDs returned by the server rather than building them.
- Optional response properties may be omitted. Examples below illustrate shapes;
  balances, messages, and IDs vary with game state.

### Browser and origin requirements

This is the game's browser API. Most routes, including artwork and public config,
require a browser-style User-Agent and a nonempty Accept header. The server rejects
recognized scripting clients with `403 browser_required`; ordinary curl/Postman
requests therefore do not work by default. Examples here run from a page on the
game's origin using browser `fetch`.

For `/api/` requests, supplied Fetch Metadata must have `Sec-Fetch-Site: same-origin`,
`Sec-Fetch-Mode: cors` or `same-origin`, and `Sec-Fetch-Dest: empty`. If Origin is
present, it must be an HTTP(S) origin whose host, including port, matches Host.
The server does not provide a cross-origin CORS integration. Duplicate singleton
headers and invalid metadata can return `400 invalid_headers`.

`GET /api/health` bypasses the browser/origin filter for monitoring (duplicate
singleton headers are still checked). The Stripe webhook bypasses that filter
and authenticates its raw body with a signature instead.

### Authentication

Registration and login return `{ "uid": "p_..." }` and set
`BlackFedora.session`. This cookie is HttpOnly, SameSite=Lax, scoped to `/api`,
and valid for 30 days. It is Secure in production or on a direct TLS connection,
unless overridden in server options. Login does not return the session token in JSON.

Authentication precedence is `Authorization: Bearer <token>`, then the session
cookie, then the `token` query parameter. Bearer/query authentication remains for
legacy compatibility. Browser clients should use cookies. Tokens do not bypass
the request-header filter. Protected requests also check player and IP bans.

### Errors and game outcomes

Transport/authentication errors generally return `{ "error": "code" }` with a
non-2xx status. Registration/login validation errors instead use a readable
message in `error`; banned responses can also include `msg`.

Gameplay and many other mutations return HTTP 200 even when the operation fails:

```json
{ "result": { "ok": false, "msg": "You need 5 energy." }, "state": {} }
```

Here `state` stands for the full current player state. Always inspect both the
HTTP status and `result.ok`. A failed game outcome can still consume resources
or change state, for example a botched crime. Treat `msg` as display text rather
than a stable error code.

| Status | Typical `error` values or meaning |
| --- | --- |
| 400 | `bad_json`, `invalid_headers`, `unknown_action`, `describe_it`, `invalid_art`, `bad_signature`; registration validation |
| 401 | `unauthorized`; login failure, including bans reported during login |
| 403 | `browser_required`, `forbidden_origin`, `banned`, `staff_only`; some staff/news denials use `result` instead |
| 404 | `not_found`, `no_player`, `no_account`; missing inspected player |
| 413 | `too_large` |
| 415 | `json_required` |
| 422 | `unusable` (generated art), `image_unavailable` (PNG rendering) |
| 429 | `slow_down` |
| 500 | `server_error` |
| 501 | `art_disabled` |
| 502 | `artist_failed` |
| 503 | `image_unavailable` when the renderer is busy |

### Default rate limits

Limits are token buckets in each server process, and can be replaced through
server options. A burst can be used immediately; refill describes sustained use.
No Retry-After header is supplied.

| Bucket | Burst | Refill | Shared by |
| --- | --- | --- | --- |
| Actions, per player | 20 | 8/second | `/api/act`, `/api/mod`, `/api/news`, `/api/store`, theme changes |
| Art, per player | 1 | 1/15 seconds | `/api/art/draw` |
| Registration | 5 | 1/30 seconds | Register and claim |
| Login | 10 | 1/15 seconds | Login, recovery, reset, email verification, non-theme settings |

Register/login/recovery/reset/verification use the resolved client IP. Claim and
non-theme settings use the socket remote address, which may be the proxy address.
Gameplay cooldowns and email/news cooldowns apply separately.

## Browser quick start

Run from a browser page on the game origin. Use a new request ID for each intended
game action; retain the same ID if retrying that action after a connection failure.

```js
async function api(path, body) {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', ...(body === undefined ? {} : {
      'Content-Type': 'application/json'
    }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) })
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.result?.msg || response.statusText);
  return data;
}

await api('/api/login', { username: 'example_player', password: 'your-password' });
const me = await api('/api/me');
const world = await api('/api/world?topics=market,players');
const request = { a: 'hustle', args: { d: 'docks' }, rid: crypto.randomUUID() };
const outcome = await api('/api/act', request);
console.log(outcome.result.ok, outcome.result.msg, outcome.state);
// If delivery was uncertain, retry using the same `request` object.
```

## Accounts and settings

Public means no session is needed; browser/header requirements still apply.
All successful account requests below use HTTP 200.

| Method and path | Auth | JSON body | Response |
| --- | --- | --- | --- |
| `POST /api/register` | Public | `{username, password, name?}` | `{uid}` plus session cookie |
| `POST /api/login` | Public | `{username, password}` | `{uid}` plus session cookie |
| `POST /api/logout` | Optional | `{}` | `{ok:true}`; revokes supplied session, clears cookie, closes that player's SSE connections |
| `POST /api/account/claim` | Player | `{username, password}` | `{uid}` plus new cookie; attaches credentials to a legacy player and revokes old sessions |
| `POST /api/account/recover` | Public | `{identifier}` | `{result:{ok,msg}}`; identifier is username or linked email |
| `POST /api/account/reset-password` | Public | `{uid, token, password}` | `{result:{ok,msg}}`; successful reset revokes all sessions and requires login |
| `GET /api/settings` | Player with account | None | `{username,email,verified,theme}` |
| `POST /api/settings` | Player with account | `{a,args}` | `{result:{ok,msg},settings?}` |
| `POST /api/email/verify` | Public | `{uid,token}` | `{result:{ok,msg}}` |

Usernames are case-insensitive, trimmed, and match `[a-z0-9_]{3,24}` after
normalization. Passwords need at least 10 characters and at most 256 UTF-8 bytes.
Character aliases match `[A-Za-z0-9 _'-]{3,16}` and must pass uniqueness and word
filters. If `name` is omitted, registration derives it from the first 16 characters
of the trimmed username. Username and character alias are separate identifiers.

Recovery always returns the same success message, including unknown accounts,
unavailable mail delivery, and delivery failures. Reset tokens expire after 30
minutes; requests for another email have a 60-second account cooldown. Verification
tokens expire after 24 hours and have their own 60-second resend cooldown. Both
token types are single-use 64-character lowercase hexadecimal strings.

Settings actions:

| `a` | `args` | Behavior |
| --- | --- | --- |
| `theme` | `{theme:"system" \| "light" \| "dark"}` | Saves theme |
| `email` | `{email,password}` | Requires current password; empty email removes it; linking sends verification if available |
| `password` | `{password,newPassword}` | Requires current password; keeps the current session and revokes other sessions |
| `resendVerification` | `{}` | Sends verification to linked unverified email if delivery is configured |

An unavailable verification service or invalid setting is reported in `result`.
The settings endpoint does not expose the internal `needsPassword` flag.

## Player and world state

### `GET /api/me`

Requires authentication. Refreshes regeneration, completed crafts, and other
time-based player state before returning:

```ts
{
  uid: string;
  state: Omit<PlayerState, 'idem' | 'idemOrder'>;
  account: boolean;
  roles: string[]; // superadmin/admin/moderator, and newsagent when assigned
  theme: 'system' | 'light' | 'dark';
  messaging: { canSend: boolean; unread: number };
}
```

`state` contains cash/bank, xp, energy (`en`), nerve (`ne`), hp, heat, district
(`dist`), skill XP (`sk`), inventory (`inv`), equipment (`eq`), craft queue (`q`),
jail/hospital deadlines, cooldowns (`cd`), logs, stats (`st`), and portrait SVG
markup (`art`). Premium/optional fields include `gold`, `perks`, `title`, gold holds
(`gh`), gold freeze (`gfz`), and ignored player IDs (`ign`). See the complete
[PlayerState and related types](../shared/src/types.ts).

### `GET /api/messages?folder=inbox&before=<message-id>`

Requires authentication, but no linked email. `folder` is `inbox` (default) or `sent`.
Returns only the authenticated player's selected folder, newest first, in pages of 50:

```json
{
  "canSend": false,
  "unread": 1,
  "folder": "inbox",
  "messages": [
    { "id": "message-id", "from": "p_sender", "to": "p_recipient", "fn": "Sender", "tn": "Recipient", "text": "Meet at the docks.", "ts": 1800000000000, "read": false }
  ],
  "next": ""
}
```

Pass the returned `next` as `before` to fetch older messages; an empty string means
there are no more pages. Cursors must belong to the caller's selected folder;
otherwise the endpoint returns `400 invalid_cursor`. Invalid folders or oversized
cursors return `400 invalid_request`. Other players' email addresses are never
included. `GET /api/me` also includes `messaging: {canSend, unread}` for navigation.

Private-message actions use the normal `POST /api/act` envelope and retry ID:

| `a` | `args` | Effect |
| --- | --- | --- |
| `pmsend` | `{tid,text}` | Send to another player; only the sender needs a linked, verified email |
| `pmread` | `{id}` | Recipient marks own incoming message read; repeat calls are safe |
| `report` | `{pmid,why}` | Recipient shares this incoming private message with staff; existing report limits apply |

Send checks happen inside the transaction, including email verification, mutes,
bans, ignores in either direction and rate limits. Text must contain 1?1,000
characters. The existing word/link filter applies. Sending allows one message
per 10 seconds and 60 in an hour-long window starting with the first send. Changing or
removing the sender's email disables sending until a linked address is verified;
existing correspondence remains readable. No game resources are consumed.

Message bodies are stored in `privateMessages`, separate from public world topics,
profiles and activity logs. The recipient receives a private `me` invalidation over
SSE; clients should refetch their messaging status and inbox. Reporting stores an
authoritative copy of the message text in the existing staff report system with a
`pm:`-prefixed message reference. Unrelated players cannot read, mark or report it.

### `GET /api/world?topics=market,feed`

Private messages are never returned by this route. Use the authenticated `/api/messages` endpoint below.

Requires authentication. Returns an object keyed by the requested topics, without
an enclosing `world` property. Omit `topics` or leave it empty for all topics.
Unknown topics are ignored; a nonempty list consisting only of unknown topics
returns `{}`. Topic names are case-sensitive. There is no pagination interface.

| Topic | Shape / shared type | Returned window |
| --- | --- | --- |
| `players` | ID map of `PubPlayer` | All |
| `market` | ID map of `Listing` | All |
| `orders` | ID map of `Order` | All |
| `bounties` | ID map of `Bounty` | All |
| `fams` | ID map of `Family` | All |
| `roster` | ID map of `Roster` | All |
| `turf` | ID map of `TurfDoc` | All |
| `goldmkt` | ID map of `GoldListing` | All |
| `feed` | `FeedEntry[]` | Newest 60 |
| `chat` | `ChatMsg[]` | Newest 60 |
| `news` | `NewsPost[]` | Newest 12 |
| `deaths` | `Death[]` | Newest 200 |

Array topics include each document's `id` and sort newest first by `ts`. Map keys
are document IDs. Windows can contain fewer entries due to retention/pruning.
Ignored-player filtering of chat is a client responsibility.

### Items, keys, and catalogs

Inventory items use `{k,q,m,mn,u,n}`: item kind, quality, maker UID, maker name,
remaining uses, and quantity. Equipment has the same fields except `n`.
Actions that accept `key` identify an exact stack, including wear:

```js
const key = [item.k, item.q || 0, item.m || '', item.u || 0].join('|');
// Example for uncrafted scrap: "scrap|0||0"
```

Use the latest inventory when constructing a key. Slots are `weapon`, `armor`,
`style`, and `tool`. Craft queue entries are `{r,n,done,b}` (recipe, quantity,
completion time, quality bonus).

Static catalogs are in [shared/src/data.ts](../shared/src/data.ts); there is no
general catalog API. `GET /api/config` returns feature flags, not recipes.
District IDs are `docks`, `yards`, `quarter`, `rail`, `market`, `river`. Crime IDs
are `pick`, `shake`, `burg`, `boot`, `smoke`, `ware`, `bank`. Recipe and raw item
IDs come from `REC` and `RAW`. Store catalogs are also returned by `/api/store`.

## Gameplay actions: `POST /api/act`

Requires authentication. Send `{a:string,args:object,rid?:string}`. Omitted args
default to `{}`. Successful dispatch returns `{result:{ok,msg},state}` with the
complete refreshed player state, even for a rule failure. Unknown action names
return HTTP 400 `{error:"unknown_action"}`; missing players return HTTP 404.

`rid` provides bounded deduplication per player: the server truncates it to 60
characters and retains the most recent 30 distinct nonempty IDs and their results.
A repeated ID returns the original result with the current state, without
reapplying the action or broadcasting changes. The ID is not tied to the payload:
never reuse it for another action. Failed results are cached too, and retries
still pass authentication and rate limits. Once evicted, an ID can execute again.

All arguments below are fields inside `args`. Quantities and game prices should
be integers. Costs, levels, inventory, cooldowns, and permissions are checked on
the server; a valid request does not guarantee `result.ok`.

### Streets, workshop, and inventory

| `a` | `args` | Effect |
| --- | --- | --- |
| `hustle` | `{d}` | Work a district for materials, cash, XP, and turf influence; costs 5 energy |
| `crime` | `{id,d?}` | Attempt a crime; invalid/omitted district falls back to current district |
| `craft` | `{r,n?}` | Queue recipe; quantity defaults to 1 and is clamped to 1–10; maximum three queued jobs |
| `equip` | `{key}` | Equip one item in its recipe's slot |
| `unequip` | `{slot}` | Return equipped item to inventory |
| `use` | `{key}` | Consume one usable item, subject to effect cooldowns |
| `pawn` | `{key,n}` | Sell a quantity to the pawnshop |
| `send` | `{to,key,n}` | Transfer items to another player; cannot transfer gold this way |

### Market and buy orders

| `a` | `args` | Effect |
| --- | --- | --- |
| `list` | `{key,n,price}` | Escrow items; `price` is per item; maximum 25 listings |
| `buy` | `{id,qty}` | Buy quantity from a market listing; seller pays a 5% cash fee |
| `unlist` | `{id}` | Remove own listing and recover remaining items |
| `order` | `{k,n,price,minQ?}` | Escrow cash for a buy order; `price` per item, `minQ` clamped to 0–99 (raw materials use 0); maximum 10 orders |
| `fill` | `{id,n}` | Supply qualifying items to another player's order; capped at outstanding quantity; 3% cash fee |
| `uncancel` | `{id}` | Cancel own buy order and refund remaining escrow |
| `glist` | `{n,price}` | Escrow gold for cash sale; price per gold; maximum 10 listings |
| `gbuy` | `{id,n}` | Buy gold with game cash; seller pays a 10% cash fee |
| `gunlist` | `{id}` | Withdraw own gold listing |

Listing/order prices must be positive and at most 10,000,000. Bought premium
gold has a 14-day hold before it can be listed for sale. Account freezes and
available balances impose additional checks.

### Combat, bounties, and services

| `a` | `args` | Effect |
| --- | --- | --- |
| `mug` | `{tid,approach?}` | Mug using `assault` (default), `ambush` or `intimidation`; result and activity logs include the combat report |
| `stance` | `{stance}` | Save a private defensive stance: `assault`, `ambush` or `intimidation` |
| `bounty` | `{tid,amt}` | Post a cash bounty, subject to broker fees and restrictions |
| `uncbounty` | `{id}` | Withdraw own unclaimed bounty; broker fee is retained |
| `dep` | `{a}` | Deposit cash; 2% handling fee rounded up; inner `a` is the amount |
| `wd` | `{a}` | Withdraw cash from bank |
| `clinic` | `{}` | Pay cash for early hospital discharge |
| `bail` | `{}` | Pay cash to leave jail |
| `shop` | `{id,name?}` | Spend gold on a store item; `papers` requires new alias in `name` |
| `title` | `{id}` | Show an owned title using its title key (e.g. `owl`); `""` hides title |

Example deposit body: `{ "a": "dep", "args": { "a": 100 }, "rid": "unique-id" }`.

### Families and artwork

| `a` | `args` | Effect / permission |
| --- | --- | --- |
| `fnew` | `{name,tag}` | Found family; level 3 and $5,000; name 3–22 characters, tag 2–4 alphanumeric characters |
| `fapply` | `{id}` | Apply to family ID |
| `fok` | `{id}` | Don accepts application; ID is a roster entry |
| `fkick` | `{id}` | Don removes roster entry, or player leaves; Don must hand over first |
| `fhand` | `{id}` | Don transfers leadership to a member's roster entry |
| `fdis` | `{}` | Don disbands family after other members are removed |
| `fmotto` | `{text}` | Don sets motto, up to 80 characters |
| `fpush` | `{start,role}` | Contribute 10 energy to the active family operation; `start` is the window timestamp in milliseconds, `role` is `muscle`, `supplies` or `intel` |
| `artuse` | `{kind,inner}` | Save sanitized SVG fragment as `portrait` or family `crest`; crest requires Don |
| `artclear` | `{kind}` | Clear portrait or family crest; crest requires Don |

Use `portrait` or `crest` explicitly for art kind. Generation at `/api/art/draw`
does not save the drawing; apply its returned `inner` with `artuse`.

### Chat and reports

| `a` | `args` | Effect |
| --- | --- | --- |
| `chat` | `{text}` | Post up to 200 characters; two-second cooldown, mute and content filters apply |
| `report` | `{why,tid?,mid?,pmid?}` | Report player, chat or own incoming private message; message ID determines target; reason 3–200 characters |
| `ignore` | `{tid,on}` | Add/remove player from own ignore list; maximum 200. Also blocks private messages between both players |

Reports have a 20-second cooldown, at most 10 open reports per author, and reject
duplicate open reports for the same target/message.

## Live updates: `GET /api/events`

Authenticated SSE stream using `text/event-stream`, with `Cache-Control: no-store`
and `X-Accel-Buffering: no`. Initial reconnect delay is 3,000 milliseconds;
comment heartbeats are sent every 25 seconds.

```text
retry: 3000

event: change
data: {"t":["market","players"],"me":true}

```

`t` names invalidated world topics; `me` says whether the connected player's own
state changed. Refetch the named topics and `/api/me` when needed. Events carry
invalidation hints rather than state snapshots. There are no event IDs or replay
history, so refresh state on reconnect to cover missed updates.

```js
const events = new EventSource('/api/events');
events.addEventListener('change', async event => {
  const { t, me } = JSON.parse(event.data);
  if (t.length) console.log(await api('/api/world?topics=' + encodeURIComponent(t.join(','))));
  if (me) console.log(await api('/api/me'));
});
events.addEventListener('open', async () => {
  console.log(await api('/api/me'), await api('/api/world'));
});
// Call events.close() when leaving the game or signing out.
```

## Generated and rendered art

### `POST /api/art/draw`

Authenticated, with a separate art rate limit. Body:
`{kind:"portrait"|"crest",desc:string}`. Description is cleaned and truncated to
140 characters and must contain at least four afterward. Kind defaults to
portrait unless exactly `crest`. Returns `{inner:string}`, a sanitized SVG
fragment, for preview/application. Errors include `501 art_disabled`,
`400 describe_it`, `502 artist_failed`, and `422 unusable`.

### `GET /art/figure.png` / `HEAD /art/figure.png`

No session needed; browser header checks apply. Query parameters:

| Parameter | Meaning |
| --- | --- |
| `kind` | `crest` for a default crest; otherwise default portrait |
| `seed` | Seed for deterministic default drawing; maximum 140 characters |
| `art` | Optional URL-encoded SVG fragment; when supplied, replaces the default and must pass sanitization |

Returns a 240×280 PNG with a paper-coloured background. Supports ETag /
`If-None-Match` with HTTP 304 and `Cache-Control: public, max-age=86400`.
HEAD returns headers without the image body. Invalid inputs return
`400 invalid_art`; render failures return `422 image_unavailable`, or 503 when
busy. The accepted SVG subset is defined in [shared/src/art.ts](../shared/src/art.ts).

## Gold store and payments

### `GET /api/store`

Authenticated. Returns:

```ts
{
  enabled: boolean;
  mode: string;
  currency: string;
  packs: { id: string; n: string; gold: number; cents: number; tag?: string; price: string }[];
  items: Record<string, { n: string; gold: number; kind: 'cosmetic' | 'service'; tx: string }>;
  titles: Record<string, string>;
  gold: number;
  perks: string[];
  title: string;
  purchases: { id: string; pack: string; gold: number; price: string; st: string; ts: number }[];
}
```

Purchases contain the newest 20 entries excluding pending/expired purchases.
Use returned pack/item IDs and prices; `enabled:false` means checkout is unavailable.

### `POST /api/store`

Authenticated; shares the action limiter. This endpoint handles real-money
checkout; spending existing gold uses `/api/act` with `a:"shop"`.

| `a` | `args` | Response |
| --- | --- | --- |
| `checkout` | `{pack}` | `{result:{ok:true,msg:""},url}` or `{result:{ok:false,msg}}` |
| `confirm` | `{id}` | `{result:{ok,msg},store}` with refreshed store overview |

Redirect to `url` for payment. Confirm with the game's **purchase ID**, not the
Stripe Checkout Session ID. The checkout return URL carries it as
`?store=paid&purchase=<id>`. Confirmation checks ownership and payment status;
webhooks can also credit the purchase. Repeated confirmation does not credit twice.
An unknown store action returns HTTP 400 `unknown_action`.

### `POST /api/stripe/webhook`

Server-to-server endpoint. Requires a valid `Stripe-Signature` over the exact raw
request body; no player cookie or browser-header check. Maximum body size: 512 KiB.
Returns `{received:true}` after processing a verified JSON event. Bad signatures
return HTTP 400 `bad_signature`; invalid JSON returns 400 `bad_json`.

Handled event types are `checkout.session.completed`,
`checkout.session.async_payment_succeeded`, `checkout.session.expired`,
`charge.refunded`, `charge.dispute.created`, `charge.dispute.updated`, and
`charge.dispute.closed`. Other verified event types are acknowledged without a
game mutation. See [payments implementation](../server/src/payments.ts) for
credit, refund, and dispute rules.

## Newspaper: `POST /api/news`

Authenticated; shares the action limiter. Body `{a,args}`; response
`{result:{ok,msg}}`. Newsagents and staff can publish; muted writers cannot publish.
Permission denials use HTTP 403, while validation failures use HTTP 200.

| `a` | `args` | Rules |
| --- | --- | --- |
| `post` | `{title,body}` | Title 4–90 characters, body 20–3,000 after trimming/truncation; one article/minute; content filters apply |
| `remove` | `{id}` | Staff may remove any article; newsagents may remove their own |

Read articles through the `news` world topic. Changes invalidate `news` through
SSE. The server keeps the newest 30 articles and exposes the newest 12 in world state.

## Staff moderation

All routes require an authenticated staff role: `moderator`, `admin`, or
`superadmin`. A `newsagent` role alone is insufficient.

### Read endpoints

`GET /api/mod` returns `{roles,sanctions,staff,log,reports,filter,sharedIps,ipbans,payments}`.
It includes active sanctions, staff roster, newest 100 audit entries, newest 100
open reports, filter settings, and payment review information. Shared-IP groups
are capped at 50; actual addresses and IP bans are only exposed to admins and above.

`GET /api/mod/player?uid=<player-id>` returns player identity and balances,
inventory (including exact `key`), equipment, recent player log, account metadata,
sanctions, trade ledger, shared-address information, gold freeze, purchases,
gold log, reports, and moderation history. Limits are 150 ledger entries, 50
purchases/gold-log entries, 30 reports/history entries, and 15 player-log entries.
Moderators do not receive actual addresses or purchase email/IP details.

Non-staff reads return HTTP 403 `staff_only`. A missing inspected player returns
HTTP 404 with a readable `error` message. Full return shapes are in
[server/src/moderation.ts](../server/src/moderation.ts).

### `POST /api/mod`

Body `{a,args}`; shares the action limiter. Every action requires
`args.reason` of at least three characters (trimmed, capped at 200) and is audited
when applied. Returns `{result:{ok,msg}}`; non-staff calls return 403, while most
role/validation failures return 200 with `ok:false`.

The table lists arguments **in addition to `reason`**. Targeted player actions
generally forbid self-targeting and targeting staff of equal or higher rank.

| `a` | `args` | Rules |
| --- | --- | --- |
| `ban` | `{uid,hours,ips?}` | 0 for permanent, otherwise up to 8,760 hours; revokes sessions; admins can also ban recorded addresses with `ips:true` |
| `mute` | `{uid,hours}` | 0.01–8,760 hours |
| `unban`, `unmute` | `{uid}` | Remove corresponding sanction |
| `delchat` | `{id}` | Delete chat message |
| `rename` | `{uid,name}` | Replace player alias, subject to validation/uniqueness |
| `famrename` | `{fid,name,clearMotto?}` | Replace family name; optionally clear motto |
| `role` | `{uid,role,on}` | `moderator` or `newsagent` requires admin; `admin` requires superadmin |
| `resolve` | `{id}` | Close open report; reason is the resolution note |
| `filter` | `{words,links}` | Admin; `words` is whitespace/comma-separated text (up to 500 normalized entries); `links:false` allows links |
| `clearart` | `{uid}` | Remove player's portrait |
| `clearcrest` | `{fid}` | Remove family crest |
| `ipban`, `ipunban` | `{ip}` | Admin; additional shared-address/staff protections apply |
| `adjust` | `{uid,cash}` | Signed cash adjustment; positive grants require admin, negative takes cash then bank |
| `gold` | `{uid,gold}` | Admin; signed gold adjustment |
| `goldfreeze` | `{uid,on}` | Freeze/thaw premium checkout and gold listing permissions |
| `takeitem` | `{uid,key,n}` | Remove quantity of exact inventory stack |
| `undo` | `{id}` | Reverse a ledger trade where possible; cannot reverse own or equal/higher-staff trades |

Trade reversal can recover only assets still available and reports shortfalls;
it is not a rollback of every subsequent transaction. See the implementation for
action-specific permissions and restrictions.

## Public service endpoints

| Method and path | Response |
| --- | --- |
| `GET /api/health` | `{ok:true}`; liveness only, no browser/session required |
| `GET /api/config` | `{art,store,googleTagId,ga4MeasurementId,gtmContainerId,adsensePublisherId,googleCmpScriptUrl}`; browser headers required, no session |

`art` is a boolean. Config `store` is the enabled payment mode or an empty string
when disabled. Analytics/advertising values are configured IDs/URLs or empty strings.

## Implementation references

- [Application composition and HTTP policy](../server/src/http.ts)
- [Feature routes](../server/src/routes/), [session policy](../server/src/http/session.ts),
  [SSE](../server/src/http/events.ts), and [HTTP errors](../server/src/http/protocol.ts)
- [Request-header filter](../server/src/request-headers.ts)
- [Gameplay action registry](../server/src/game/actions.ts) and [feature rules](../server/src/game/actions/)
- [State refresh, world topics, and deduplication](../server/src/game/index.ts)
- [Shared response types](../shared/src/types.ts) and [game catalogs](../shared/src/data.ts)
- [Authentication](../server/src/auth.ts), [settings](../server/src/settings.ts), and [recovery](../server/src/recovery.ts)
