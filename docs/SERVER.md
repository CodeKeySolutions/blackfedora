# Working on the server

The server is a small application framework built on Node HTTP and plain
TypeScript. Features register routes and game actions explicitly. Each running
application owns its services; there is no global service container, automatic
file discovery, decorator system, or runtime framework dependency.

Start with `server/src/http.ts` for application composition,
`server/src/routes/game.ts` for a request, and
`server/src/game/actions/services.ts` for a small gameplay rule.

## Where code belongs

```text
server/src/
  index.ts              load configuration, connect providers, listen, stop
  http.ts               compose one application and apply HTTP policy
  http/
    router.ts           exact method/path registration and dispatch
    protocol.ts         bounded body reads, JSON responses, HTTP errors
    session.ts          cookies, token lookup, player/IP ban checks
    events.ts           live change notifications
    static.ts           static file responses and cache headers
    services.ts         application options and injected dependencies
  routes/
    accounts.ts         registration, login, recovery, settings, email
    game.ts             player/world reads, gameplay commands, SSE
    art.ts              generated drawings and PNG rendering
    staff.ts            moderation and newspaper endpoints
    store.ts            checkout, confirmation, signed Stripe webhooks
    public.ts           health and public configuration
  game/
    index.ts            execute actions atomically, deduplicate, read world
    action.ts           action contract and duplicate-safe registry
    actions.ts          compose feature action groups
    actions/            streets, inventory, market, combat, families,
                        art, services, social, gold, and shared helpers
    context.ts          loaded players, timers, public cards, changes to save
    players.ts          create characters and filter private state
    ledger.ts           trade history
  moderation/
    policy.ts           account roles and sanctions
    actions.ts          audited staff mutations
    queries.ts          staff overview, inspector, payment review
  store/                Store/Tx contracts and memory/SQLite adapters
```

Account, email, recovery, payment, and art services remain named top-level
modules. A service handles business logic; its route handles HTTP. Shared pure
game formulas and catalogs live in `shared/src/`.

## Follow one request

1. `http.ts` checks browser/origin policy and JSON content type. Only the exact
   Stripe webhook POST bypasses browser policy; it verifies the raw signature.
2. `Router` dispatches an exact method/path match. Duplicate routes fail at startup.
3. The route explicitly authenticates, applies its rate limit, reads the body,
   and calls the relevant service. Staff authorization remains in the staff service.
4. For gameplay, `runAction` looks up a registered command and opens one
   `store.tx(...)` transaction. It loads the player and checks the request ID.
5. The action validates requirements and updates state through `GameContext`.
   The context saves affected players and their public cards before commit.
6. After commit, the route broadcasts invalidated world topics and returns
   the result and player state. Clients refetch invalidated topics.

An expected HTTP failure is an `HttpError`; unexpected exceptions are logged
and become `500 server_error`. A game rule outcome is `{ok,msg}`. An unsuccessful
game outcome can still commit changes, such as energy spent on a failed crime.
Throwing inside a transaction rolls back its writes.

## Add a game action

Put a handler in the existing feature module whenever it fits. This illustrative
action spends cash to reduce heat; it is not a currently registered command:

```ts
import type { Action } from '../action.ts';
import { no, ok } from '../context.ts';

const layLow: Action = async (context, args) => {
  const player = context.state;
  const amount = Number(args.amount);
  if (!Number.isSafeInteger(amount) || amount < 1) return no('Enter a whole amount.');
  if (player.cash < amount) return no('Not enough cash.');

  player.cash -= amount;
  player.heat = Math.max(0, player.heat - amount);
  return ok('You kept a low profile.');
};

export const exampleActions = { layLow };
```

Add a handler to its feature's exported action map. If creating a new feature
map, import it in `game/actions.ts` and pass it to `createActionRegistry`.
Duplicate command names fail at startup. A map can retain a short API command
while using a descriptive function name: `{dep: deposit}`.

The runner has already loaded `context.state` for the acting player. Use
`await context.loadPlayer(uid)` for another player, and `context.save(player)`
after changing that player. The runner marks and saves the acting player.
Use `context.transaction` for collection reads/writes and
`context.invalidate('market')` when changing a public collection directly.
Family/roster writers invalidate their own topics. Await storage operations.

Do not open another `store.tx` inside an action. Store adapters serialize
transactions, so nested transactions can deadlock. Do not send HTTP responses
or call payment/email providers from inside a gameplay transaction.

Use `context.now`, `context.random()`, and `context.randomInt(min,max)` for
game decisions so tests can supply a fixed clock and random source through
the existing runner options. Validate all arguments; the generic action
argument object deliberately accepts legacy payloads and is not a schema validator.

## Add an HTTP route

Register it in the matching `routes/` module. A protected read looks like:

```ts
router.add('GET', '/api/example', async ({ request, url, json }) => {
  const uid = await sessions.requirePlayer(request, url);
  const result = await readExample(store, uid);
  json(200, result);
});
```

`router`, `sessions`, and `store` come from the route module's explicit
`Router` and `ServerServices` arguments. For a new route module, export a
registration function and call it from `createApp` in `http.ts`.

For mutations, choose the appropriate shared rate limiter, `await readJson()`,
validate the payload in the owning feature, and broadcast changes only after
its transaction completes. Existing browser-header checks do not replace
authentication or feature authorization. Registration alone does not make a
route authenticated: call `sessions.requirePlayer` explicitly where required.

## Storage and integrations

Rules depend on `Store` and `Tx`, not a database driver. SQLite is the persistent
adapter; memory is for tests and experiments. A new adapter must implement
atomic commit/rollback, isolation, read-your-writes, field filtering/order/limits,
and unique document IDs. `get(...,{lock:true})` declares intent to update a row.
For a database with concurrent writers, implement suitable locking and test
races involving multiple players. No PostgreSQL adapter is included today.

Keep provider access behind the existing injectable interfaces: `Payments`,
`ArtDrawer`, and `VerificationMailer`. `createApp` also accepts replacement
rate limiters. This allows tests to use deterministic local providers.
Multiple server processes would additionally need shared limits and a shared
event transport; moving the database alone does not provide those.

## Contracts and readability

The existing URLs, command names, JSON field names, session cookies, and stored
documents remain the public contract. Abbreviations in persisted/shared fields
such as `en`, `inv`, and `q` are retained for compatibility. Local names such as
`player`, `quantity`, `familyId`, and `transaction` should explain their purpose.
`PlayerState` in `shared/src/types.ts` is the player model; do not introduce a
second independent character schema.

Internal imports use the owning module directly. `game/ctx.ts` has been removed;
import `GameContext` and state helpers from `game/context.ts`. Player creation
and `publicState` come from `game/players.ts`; session lookup is
`getSessionPlayerId` in `auth.ts`. `game/index.ts` exports action execution and
state reads, without forwarding unrelated helpers. Runner options use
`RunOptions.random`, replacing `RunOpts.rnd`. These are intentional internal
breaking changes; update callers instead of adding compatibility wrappers.

Production registration always creates an account through `registerAccount`.
Legacy token creation exists only as `createLegacyPlayer` in test helpers to
exercise legacy login/claim behavior. Existing legacy tokens remain readable.

Keep a feature in one file until it has distinct responsibilities worth splitting.
Prefer ordinary functions and explicit imports. Add abstractions when more than
one real feature needs them. Use comments to explain transaction boundaries,
permissions, or unusual game rules.

Run `npm run format:server` to format server source. Prettier is development-only.
Run `npm run typecheck` and `npm test` before submitting changes. Existing tests
cover the HTTP contract, authentication, rules, payments, and both store adapters;
`server/test/framework.test.ts` covers registry conflicts, inherited action names,
request validation, and graceful shutdown.

`createApp` constructs a server without listening. The caller owns the injected
store. On shutdown, await `app.close()` to stop accepting requests, close SSE,
clear the heartbeat, and finish active requests, then await `store.close()`.
Repeated `app.close()` calls share the same completion promise.
