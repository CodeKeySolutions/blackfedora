import type {
  Family,
  Item,
  PlayerState,
  PubPlayer,
  Result,
  Roster,
  Topic,
  TurfDoc,
} from '../../../shared/src/index.ts';
import {
  clamp,
  DAY,
  DIST,
  FEE,
  guard,
  HOUR,
  lvl,
  MAXEN,
  maxHp,
  MAXNE,
  MIN,
  netWorth,
  qm,
  REC,
  regenScalars,
  skey,
  skLvl,
  turfOwner,
} from '../../../shared/src/index.ts';
import type { Tx } from '../store/types.ts';

export const ok = (msg = ''): Result => ({ ok: true, msg });

export const no = (msg: string): Result => ({ ok: false, msg });

export function newState(name: string, now: number): PlayerState {
  return {
    v: 2,
    name,
    created: now,
    seen: now,
    cash: 400,
    bank: 0,
    xp: 0,
    en: MAXEN,
    ne: MAXNE,
    hp: 100,
    heat: 0,
    t: now,
    sk: {},
    inv: [],
    eq: { weapon: null, armor: null, style: null, tool: null },
    q: [],
    jail: 0,
    hosp: 0,
    cd: {},
    dist: 'docks',
    log: [],
    st: { made: 0, sold: 0, crimes: 0, wins: 0, earned: 0, bestQ: 0, bestK: '', mugged: 0 },
    lastHit: {},
    art: '',
    idem: {},
    idemOrder: [],
  };
}

export function giveStarter(player: PlayerState, now: number): void {
  for (const [k, n] of [
    ['scrap', 6],
    ['brass', 2],
    ['cloth', 5],
    ['corn', 3],
    ['herb', 1],
    ['leaf', 3],
    ['paper', 2],
  ] as const)
    addItem(player, k, 0, '', '', n, 0);
  player.log.unshift({
    t: now,
    x: 'You step off the night train into Marrow Bay with $400 and a bag of odds and ends.',
  });
}

export function addItem(
  player: PlayerState,
  kind: string,
  quality: number,
  makerId: string,
  makerName: string,
  quantity: number,
  uses: number,
): void {
  const item: Item = {
    k: kind,
    q: quality || 0,
    m: makerId || '',
    mn: makerName || '',
    n: quantity,
    u: uses || 0,
  };
  const key = skey(item);
  const existing = player.inv.find((stack) => skey(stack) === key);
  if (existing) existing.n += quantity;
  else player.inv.push(item);
}

export function takeKey(player: PlayerState, key: string, quantity: number): Item | null {
  const index = player.inv.findIndex((stack) => skey(stack) === key);
  if (index < 0 || player.inv[index].n < quantity) return null;
  const stack = player.inv[index];
  const taken: Item = { k: stack.k, q: stack.q, m: stack.m, mn: stack.mn, u: stack.u, n: quantity };
  stack.n -= quantity;
  if (stack.n <= 0) player.inv.splice(index, 1);
  return taken;
}

export function takeAny(
  player: PlayerState,
  kind: string,
  quantity: number,
  minimumQuality = 0,
): Item[] | null {
  const candidates = player.inv
    .filter((stack) => stack.k === kind && stack.q >= minimumQuality)
    .sort((a, b) => a.q - b.q || a.u - b.u);
  const available = candidates.reduce((total, stack) => total + stack.n, 0);
  if (available < quantity) return null;
  let remaining = quantity;
  const taken: Item[] = [];
  for (const stack of candidates) {
    if (remaining <= 0) break;
    const amount = Math.min(stack.n, remaining);
    taken.push({ k: stack.k, q: stack.q, m: stack.m, mn: stack.mn, u: stack.u, n: amount });
    stack.n -= amount;
    remaining -= amount;
  }
  player.inv = player.inv.filter((stack) => stack.n > 0);
  return taken;
}

/** One unit of work. Every action runs inside one of these, inside one store transaction. */
export class GameContext {
  transaction: Tx;
  uid: string;
  now: number;
  random: () => number;
  state!: PlayerState;
  topics = new Set<Topic>();
  users = new Set<string>();
  private players = new Map<string, PlayerState>();
  private dirty = new Set<string>();
  private familyCache?: Record<string, Family>;
  private rosterCache?: Record<string, Roster>;
  private turfCache?: Record<string, TurfDoc>;

  constructor(transaction: Tx, uid: string, now: number, random: () => number = Math.random) {
    this.transaction = transaction;
    this.uid = uid;
    this.now = now;
    this.random = random;
  }

  randomInt = (minimum: number, maximum: number) =>
    minimum + Math.floor(this.random() * (maximum - minimum + 1));

  invalidate(...topics: Topic[]) {
    topics.forEach((topic) => this.topics.add(topic));
  }

  async loadSelf(): Promise<PlayerState | undefined> {
    const player = await this.loadPlayer(this.uid);
    if (player) this.state = player;
    return player;
  }

  /** Loads and locks a player, brings their timers up to date, and remembers them to save at the end. */
  async loadPlayer(id: string): Promise<PlayerState | undefined> {
    const hit = this.players.get(id);
    if (hit) return hit;
    const raw = await this.transaction.get<PlayerState>('players', id, { lock: true });
    if (!raw) return undefined;
    const player = migrate(raw);
    this.players.set(id, player);
    this.refreshTimers(player);
    return player;
  }

  /** Registers a brand-new player so flush() writes them. */
  adopt(id: string, player: PlayerState) {
    this.players.set(id, player);
    this.dirty.add(id);
    this.users.add(id);
  }

  markChanged(id: string) {
    this.dirty.add(id);
    this.users.add(id);
  }

  /** Time-based recovery plus finished crafts. */
  refreshTimers(player: PlayerState): void {
    regenScalars(player, this.now);
    const done = player.q.filter((j) => j.done <= this.now);
    if (!done.length) return;
    player.q = player.q.filter((j) => j.done > this.now);
    for (const j of done) {
      const r = REC[j.r];
      let best = 0;
      for (let i = 0; i < j.n; i++) {
        const q = clamp(
          Math.round(35 + 5 * skLvl(player, r.t) + this.randomInt(-15, 15) + (j.b || 0)),
          5,
          99,
        );
        best = Math.max(best, q);
        addItem(player, j.r, q, this.idOf(player), player.name, 1, r.uses || 0);
      }
      player.st.made += j.n;
      player.sk[r.t] = (player.sk[r.t] || 0) + (6 + r.lvl * 2) * j.n;
      player.xp += 2 * j.n;
      if (best > player.st.bestQ) {
        player.st.bestQ = best;
        player.st.bestK = j.r;
      }
      this.note(player, 'Finished ' + j.n + '× ' + r.n + ' (best Q' + best + ').');
      if (best >= 90)
        void this.feed(
          'craft',
          player.name + ' turned out a masterwork ' + r.n + ' (Q' + best + ').',
          player,
        );
    }
    this.markByState(player);
  }

  private idOf(player: PlayerState): string {
    for (const [id, p] of this.players) if (p === player) return id;
    return this.uid;
  }

  private markByState(player: PlayerState) {
    this.markChanged(this.idOf(player));
  }

  /** Call after changing any player's state. */
  save(player: PlayerState) {
    this.markByState(player);
  }

  note(player: PlayerState, x: string): void {
    player.log.unshift({ t: this.now, x });
    if (player.log.length > 30) player.log.length = 30;
  }

  /** Records a knockout for the day's death list. */
  async death(
    victim: PlayerState,
    k: 'mug' | 'fight' | 'job',
    cause: {
      by?: PlayerState;
      w?: string;
      x?: string;
    } = {},
  ): Promise<void> {
    const by = cause.by;
    await this.transaction.put('deaths', this.transaction.newId(), {
      u: this.idOf(victim),
      n: victim.name,
      k,
      by: by ? this.idOf(by) : '',
      byn: by ? by.name : '',
      w: cause.w || '',
      x: cause.x || '',
      ts: this.now,
    });
    this.invalidate('deaths');
  }

  async feed(k: string, x: string, by?: PlayerState, id?: string): Promise<void> {
    const doc = { ts: this.now, k, x, u: by ? this.idOf(by) : this.uid };
    await this.transaction.put('feed', id || this.transaction.newId(), doc);
    this.invalidate('feed');
  }

  /* ---- families, roster, turf: loaded on first use, kept in sync by the writers below ---- */
  async families() {
    if (!this.familyCache)
      this.familyCache = Object.fromEntries(
        (await this.transaction.list<Family>('families')).map((r) => [r.id, r.doc]),
      );
    return this.familyCache;
  }

  async roster() {
    if (!this.rosterCache)
      this.rosterCache = Object.fromEntries(
        (await this.transaction.list<Roster>('roster')).map((r) => [r.id, r.doc]),
      );
    return this.rosterCache;
  }

  async turf() {
    if (!this.turfCache)
      this.turfCache = Object.fromEntries(
        (await this.transaction.list<TurfDoc>('turf')).map((r) => [r.id, r.doc]),
      );
    return this.turfCache;
  }

  async world() {
    return { fams: await this.families(), turf: await this.turf() };
  }

  async familyOf(uid: string): Promise<string> {
    const [R, F] = [await this.roster(), await this.families()];
    const m = Object.values(R)
      .filter((r) => r.uid === uid && r.st === 'm' && F[r.fid])
      .sort((a, b) => a.ts - b.ts);
    return m[0] ? m[0].fid : '';
  }

  async putFam(id: string, f: Family) {
    (await this.families())[id] = f;
    await this.transaction.put('families', id, f);
    this.invalidate('fams');
  }

  async delFam(id: string) {
    delete (await this.families())[id];
    await this.transaction.del('families', id);
    this.invalidate('fams');
  }

  async putRoster(id: string, r: Roster) {
    (await this.roster())[id] = r;
    await this.transaction.put('roster', id, r);
    this.invalidate('roster');
  }

  async delRoster(id: string) {
    delete (await this.roster())[id];
    await this.transaction.del('roster', id);
    this.invalidate('roster');
  }

  async addTurf(d: string, gain: number): Promise<void> {
    const fid = await this.familyOf(this.uid);
    if (!fid) return;
    const W = await this.world();
    const before = turfOwner(W, d, this.now);
    const id = d + '_' + this.uid;
    const old = W.turf[id];
    const decayedOld = old ? old.p * Math.pow(0.5, (this.now - old.t) / (36 * HOUR)) : 0;
    const doc: TurfDoc = {
      d,
      uid: this.uid,
      fid,
      p: Math.round((decayedOld + gain) * 100) / 100,
      t: this.now,
    };
    W.turf[id] = doc;
    await this.transaction.put('turf', id, doc);
    this.invalidate('turf');
    const after = turfOwner(W, d, this.now);
    if (after && (!before || before.fid !== after.fid)) {
      const f = W.fams[after.fid];
      await this.feed(
        'turf',
        f.name + ' [' + f.tag + '] now runs ' + DIST[d].n + '.',
        undefined,
        'turf_' + d + '_' + after.fid + '_' + Math.floor(this.now / HOUR),
      );
    }
  }

  async publicProfile(id: string, player: PlayerState): Promise<PubPlayer> {
    const fid = await this.familyOf(id);
    const F = await this.families();
    return {
      name: player.name,
      lvl: lvl(player),
      cash: Math.floor(player.cash),
      nw: netWorth(player),
      fam: fid,
      ft: fid ? F[fid].tag : '',
      made: player.st.made,
      sold: player.st.sold,
      wins: player.st.wins,
      bq: player.st.bestQ,
      bk: player.st.bestK,
      hosp: player.hosp,
      jail: player.jail,
      grd: Math.round(guard(player)),
      joined: player.created,
      art: player.art || '',
      seen: player.seen,
      ...(player.perks?.includes('gild') ? { gild: true } : {}),
      ...(player.title ? { ttl: player.title } : {}),
    };
  }

  /** Writes every player this action touched, plus their public card. */
  async flush(): Promise<void> {
    for (const id of this.dirty) {
      const player = this.players.get(id);
      if (!player) continue;
      await this.transaction.put('players', id, player);
      await this.transaction.put('pub', id, await this.publicProfile(id, player));
    }
    if (this.dirty.size) this.invalidate('players');
  }
}

export function migrate(o: any): PlayerState {
  const b = newState(o.name || 'Stranger', o.created || Date.now());
  const s: PlayerState = Object.assign(b, o);
  s.st = Object.assign(b.st, o.st || {});
  s.eq = Object.assign({ weapon: null, armor: null, style: null, tool: null }, o.eq || {});
  s.log = o.log || [];
  s.q = o.q || [];
  s.inv = o.inv || [];
  s.idem = o.idem || {};
  s.idemOrder = o.idemOrder || [];
  return s;
}

export { DAY, FEE, HOUR, maxHp, MIN, qm };
