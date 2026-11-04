# Architecture

```
 browser --HTTPS--> http.ts --> routes/ --> game/index.ts --> game/actions/ --> GameContext --> Store
    ^                  |
    '---- SSE (change events) <-- EventHub <-- topics touched by the action
```

* `shared/` has no I/O. It holds data tables and pure functions (formulas, turf maths, the art sanitizer). The server uses it to decide;
  the client uses it to preview (progress bars, button states, odds).
The [server development guide](SERVER.md) explains the framework, request lifecycle,
and how to add routes, actions, and storage adapters. The [API reference](API.md)
documents the browser-facing contract.

* `server/src/http.ts` constructs per-application services and registers feature routes. `http/` holds routing,
  JSON/error handling, session policy, SSE, and static file handling. `routes/` translates HTTP requests into service calls.
* `server/src/game/context.ts` is the unit of work. It lazily loads (and locks) the players, families, roster and turf an action touches,
  keeps their public cards in sync, and records which topics changed so the hub can notify clients.
* `server/src/game/actions/` groups rules by feature. `game/actions.ts` explicitly composes the groups and rejects duplicate commands.
  Actions never touch SQL; they use the `Tx` interface through `GameContext`. `game/index.ts` owns transaction execution and request deduplication.
* `server/src/game/players.ts` owns character creation and public-state filtering. Authentication uses these helpers without
  importing the game action registry. Session lookup belongs to `auth.ts`.
* `server/src/store/` has the storage adapters. The SQLite adapter also creates readable views per collection (`sqlite-views.ts`) for people browsing the file; the game never reads them. A transaction either fully applies or not at all.
* Public data (`pub`, `market`, `orders`, `bounties`, `families`, `roster`, `turf`, `feed`, `chat`) is readable by every signed-in player.
  Private state (`players`) is only returned to its owner, minus internal fields.

* `server/src/moderation.ts` exposes moderation's public API. `moderation/policy.ts` holds roles and sanctions,
  `moderation/actions.ts` owns audited mutations, and `moderation/queries.ts` builds staff views. Staff actions run through
  `POST /api/mod`, separate from game actions.
* `server/src/auth.ts` manages credentials, legacy account upgrades and expiring sessions. Passwords use salted scrypt hashes;
  sessions use hashed random tokens carried in HttpOnly cookies. Account creation and legacy upgrades are atomic with player storage.
* `client/main.js` starts `client/app.js`. The shell in `client/app/` renders the active feature and dispatches events.
* `client/features/<feature>/` owns its screen, action handlers, selectors and local components. Its `index.js` descriptor
  registers the feature ID, navigation label, render function, actions and optional DOM events.
* `client/components/` contains reusable UI and SVG art. `client/core/` contains state, API requests, clocks, shared rules,
  refresh scheduling and live updates. Core modules depend only on other core modules and the compiled shared rules.
* `client/features/index.js` composes the feature descriptors. It rejects duplicate action registrations. Startup explicitly
  binds the registered events and installs art definitions once; importing a module does not touch the DOM.
* Password login notifies the application through a configured callback, keeping feature modules independent of startup.
  The client keeps the current view in memory and reads authoritative account and player data from the server.

## Collections

| Collection | Key | Contents |
|---|---|---|
| `players` | uid | full private state |
| `pub` | uid | public card (name, level, cash, family tag, portrait ...) |
| `market`, `orders`, `bounties` | random id | open listings, requests, bounties |
| `families`, `roster`, `fnames` | id, `fid_uid`, name | families, memberships, unique names |
| `turf` | `district_uid` | turf points per player, decayed on read (36h half-life) |
| `feed`, `chat` | random id | the wire and street talk (pruned after 2 days / 6 hours) |
| `names` | normalized alias | unique character aliases |
| `accounts`, `accountOwners` | lowercase username, uid | salted password hashes and player-to-account mapping |
| `auth` | token hash | player session and expiry (legacy tokens have no expiry until upgraded) |
| `sanctions` | uid | active ban and mute (`until` 0 = permanent), with reason and who set it |
| `modlog` | random id | audit log of every staff action, never pruned |
| `ledger` | random id | trade history: every cash or goods move between players (kept 60 days), with any staff reversal |
| `ips`, `ipbans` | `ip\|uid`, ip | addresses each player used (first/last seen) and banned addresses |
| `reports` | random id | player reports (`open` or `closed`, with the staff note) |
| `settings` | name | game settings edited by staff; `filter` holds the word filter |

## Adding a client feature

Create a directory under `client/features/` with a view and any feature-specific actions or components. Export a descriptor
from its `index.js`, then add that descriptor to `client/features/index.js`. The descriptor can provide `id`, `label`,
`render`, `actions` and `events` (pairs of DOM event names and handlers). Labels add navigation entries; actions are dispatched
through `data-a` buttons. Keep API calls in action handlers and reusable markup in components. Use core state setters to
replace server-returned player state. Do not attach listeners or start timers at import time.
