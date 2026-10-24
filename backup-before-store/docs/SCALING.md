# Scaling plan (designed for, not built)

Today: one Node process, one SQLite file. That handles a first community comfortably. The design keeps the later steps cheap.

## What is already scale-friendly

* The server holds **no player state in memory**; every request loads what it needs. Any number of copies can run behind a load balancer.
* All rules go through the small `Store`/`Tx` interface. No rule contains SQL.
* Actions are **idempotent** (request ids) and **atomic** (one transaction each).
* Recovery over time is computed from timestamps, so there are no per-player background jobs.
* Rate limiting and the live-update hub are small interfaces (`RateLimiter`, `Hub`) with in-process implementations.

## Step 1: Postgres (when writes are the bottleneck)

Add `server/src/store/postgres.ts` implementing `Store`:

```sql
CREATE TABLE docs (coll text NOT NULL, id text NOT NULL, data jsonb NOT NULL, PRIMARY KEY (coll, id));
CREATE INDEX docs_data ON docs USING gin (data jsonb_path_ops);               -- list({where})
CREATE INDEX docs_ts   ON docs (coll, ((data->>'ts')::bigint) DESC);           -- feed, chat
```

* `tx(fn)` = `BEGIN` ... `COMMIT` on a pooled connection; roll back if `fn` throws.
* `get(coll, id, {lock: true})` = `SELECT data FROM docs WHERE coll=$1 AND id=$2 FOR UPDATE`.
* `list({where})` = `data @> $3::jsonb` (the rules only use shallow equality).
* Two players acting on each other can deadlock. Retry the whole transaction (3 times) on SQLSTATE `40P01` and `40001`.
* Remove the single-writer `Queue` (it is only there for SQLite and memory).

Later, promote hot collections (`players`, `market`, `turf`) to real tables with real columns and indexes. Only the adapter changes.

## Step 2: several server copies

* Live updates: publish `change` events through Redis pub/sub (or Postgres `LISTEN/NOTIFY`) and let every copy forward them to its own SSE clients.
* Rate limits: back `RateLimiter` with Redis.
* Serve `client/` from a CDN; the server then only answers `/api`.
* Cache `/api/world` per topic for a second or two; it is the same for every player.

## Step 3: heavy parts

* Art drawing already runs outside the transaction. Put it on a queue with a per-player budget when it gets busy.
* Chat and the wire can move to their own store (Redis streams) without touching the rules.
* If one world ever outgrows one database, shard by district: the rules read turf per district.

## Money (support packages)

Perks are a `perks` collection written only by a payment webhook handler on the server (verify the provider's signature),
read by the rules (extra crafting slot, badge). Keep them cosmetic or capped so paid players never change prices.
