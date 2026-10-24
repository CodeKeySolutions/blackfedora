import { MAXEN, MAXNE, REC, FEE, MIN, DAY, HOUR, DIST, lvl, maxHp, netWorth, guard, regenScalars, skLvl, qm, ln, clamp, skey, turfOwner } from '../../../shared/src/index.ts';
import type { PlayerState, PubPlayer, Item, Family, Roster, TurfDoc, Result, Topic } from '../../../shared/src/index.ts';
import type { Tx } from '../store/types.ts';

export const ok = (msg = ''): Result => ({ ok: true, msg });
export const no = (msg: string): Result => ({ ok: false, msg });

export function newState(name: string, now: number): PlayerState {
  return {
    v: 2, name, created: now, seen: now, cash: 400, bank: 0, xp: 0, en: MAXEN, ne: MAXNE, hp: 100, heat: 0, t: now,
    sk: {}, inv: [], eq: { weapon: null, armor: null, style: null, tool: null }, q: [], jail: 0, hosp: 0, cd: {}, dist: 'docks',
    log: [], st: { made: 0, sold: 0, crimes: 0, wins: 0, earned: 0, bestQ: 0, bestK: '', mugged: 0 }, lastHit: {}, art: '',
    idem: {}, idemOrder: [],
  };
}

export function giveStarter(S: PlayerState, now: number): void {
  for (const [k, n] of [['scrap', 6], ['brass', 2], ['cloth', 5], ['corn', 3], ['herb', 1], ['leaf', 3], ['paper', 2]] as const) addItem(S, k, 0, '', '', n, 0);
  S.log.unshift({ t: now, x: 'You step off the night train into Marrow Bay with $400 and a bag of odds and ends.' });
}

export function addItem(S: PlayerState, k: string, q: number, m: string, mn: string, n: number, u: number): void {
  const it: Item = { k, q: q || 0, m: m || '', mn: mn || '', n, u: u || 0 }, key = skey(it), f = S.inv.find(s => skey(s) === key);
  if (f) f.n += n; else S.inv.push(it);
}
export function takeKey(S: PlayerState, key: string, n: number): Item | null {
  const i = S.inv.findIndex(s => skey(s) === key);
  if (i < 0 || S.inv[i].n < n) return null;
  const s = S.inv[i], out: Item = { k: s.k, q: s.q, m: s.m, mn: s.mn, u: s.u, n };
  s.n -= n;
  if (s.n <= 0) S.inv.splice(i, 1);
  return out;
}
export function takeAny(S: PlayerState, k: string, n: number, minQ = 0): Item[] | null {
  const c = S.inv.filter(s => s.k === k && s.q >= minQ).sort((a, b) => a.q - b.q || a.u - b.u);
  if (c.reduce((a, s) => a + s.n, 0) < n) return null;
  let need = n;
  const out: Item[] = [];
  for (const s of c) {
    if (need <= 0) break;
    const t = Math.min(s.n, need);
    out.push({ k: s.k, q: s.q, m: s.m, mn: s.mn, u: s.u, n: t });
    s.n -= t; need -= t;
  }
  S.inv = S.inv.filter(s => s.n > 0);
  return out;
}

/** One unit of work. Every action runs inside one of these, inside one store transaction. */
export class Ctx {
  tx: Tx;
  uid: string;
  now: number;
  rnd: () => number;
  S!: PlayerState;
  topics = new Set<Topic>();
  users = new Set<string>();
  private players = new Map<string, PlayerState>();
  private dirty = new Set<string>();
  private famCache?: Record<string, Family>;
  private rosterCache?: Record<string, Roster>;
  private turfCache?: Record<string, TurfDoc>;

  constructor(tx: Tx, uid: string, now: number, rnd: () => number = Math.random) {
    this.tx = tx; this.uid = uid; this.now = now; this.rnd = rnd;
  }

  ri = (a: number, b: number) => a + Math.floor(this.rnd() * (b - a + 1));
  touch(...t: Topic[]) { t.forEach(x => this.topics.add(x)); }

  async me(): Promise<PlayerState | undefined> {
    const S = await this.player(this.uid);
    if (S) this.S = S;
    return S;
  }

  /** Loads and locks a player, brings their timers up to date, and remembers them to save at the end. */
  async player(id: string): Promise<PlayerState | undefined> {
    const hit = this.players.get(id);
    if (hit) return hit;
    const raw = await this.tx.get<PlayerState>('players', id, { lock: true });
    if (!raw) return undefined;
    const S = migrate(raw);
    this.players.set(id, S);
    this.regen(S);
    return S;
  }
  /** Registers a brand-new player so flush() writes them. */
  adopt(id: string, S: PlayerState) { this.players.set(id, S); this.dirty.add(id); this.users.add(id); }
  mark(id: string) { this.dirty.add(id); this.users.add(id); }

  /** Time-based recovery plus finished crafts. */
  regen(S: PlayerState): void {
    regenScalars(S, this.now);
    const done = S.q.filter(j => j.done <= this.now);
    if (!done.length) return;
    S.q = S.q.filter(j => j.done > this.now);
    for (const j of done) {
      const r = REC[j.r];
      let best = 0;
      for (let i = 0; i < j.n; i++) {
        const q = clamp(Math.round(35 + 5 * skLvl(S, r.t) + this.ri(-15, 15) + (j.b || 0)), 5, 99);
        best = Math.max(best, q);
        addItem(S, j.r, q, this.idOf(S), S.name, 1, r.uses || 0);
      }
      S.st.made += j.n; S.sk[r.t] = (S.sk[r.t] || 0) + (6 + r.lvl * 2) * j.n; S.xp += 2 * j.n;
      if (best > S.st.bestQ) { S.st.bestQ = best; S.st.bestK = j.r; }
      this.note(S, 'Finished ' + j.n + '× ' + r.n + ' (best Q' + best + ').');
      if (best >= 90) void this.feed('craft', S.name + ' turned out a masterwork ' + r.n + ' (Q' + best + ').', S);
    }
    this.markByState(S);
  }
  private idOf(S: PlayerState): string { for (const [id, p] of this.players) if (p === S) return id; return this.uid; }
  private markByState(S: PlayerState) { this.mark(this.idOf(S)); }
  /** Call after changing any player's state. */
  save(S: PlayerState) { this.markByState(S); }

  note(S: PlayerState, x: string): void {
    S.log.unshift({ t: this.now, x });
    if (S.log.length > 30) S.log.length = 30;
  }

  /** Records a knockout for the day's death list. */
  async death(victim: PlayerState, k: 'mug' | 'fight' | 'job', cause: { by?: PlayerState; w?: string; x?: string } = {}): Promise<void> {
    const by = cause.by;
    await this.tx.put('deaths', this.tx.newId(), { u: this.idOf(victim), n: victim.name, k, by: by ? this.idOf(by) : '', byn: by ? by.name : '', w: cause.w || '', x: cause.x || '', ts: this.now });
    this.touch('deaths');
  }

  async feed(k: string, x: string, by?: PlayerState, id?: string): Promise<void> {
    const doc = { ts: this.now, k, x, u: by ? this.idOf(by) : this.uid };
    await this.tx.put('feed', id || this.tx.newId(), doc);
    this.touch('feed');
  }

  /* ---- families, roster, turf: loaded on first use, kept in sync by the writers below ---- */
  async fams() {
    if (!this.famCache) this.famCache = Object.fromEntries((await this.tx.list<Family>('families')).map(r => [r.id, r.doc]));
    return this.famCache;
  }
  async roster() {
    if (!this.rosterCache) this.rosterCache = Object.fromEntries((await this.tx.list<Roster>('roster')).map(r => [r.id, r.doc]));
    return this.rosterCache;
  }
  async turf() {
    if (!this.turfCache) this.turfCache = Object.fromEntries((await this.tx.list<TurfDoc>('turf')).map(r => [r.id, r.doc]));
    return this.turfCache;
  }
  async world() { return { fams: await this.fams(), turf: await this.turf() }; }

  async famOf(uid: string): Promise<string> {
    const [R, F] = [await this.roster(), await this.fams()];
    const m = Object.values(R).filter(r => r.uid === uid && r.st === 'm' && F[r.fid]).sort((a, b) => a.ts - b.ts);
    return m[0] ? m[0].fid : '';
  }
  async putFam(id: string, f: Family) { (await this.fams())[id] = f; await this.tx.put('families', id, f); this.touch('fams'); }
  async delFam(id: string) { delete (await this.fams())[id]; await this.tx.del('families', id); this.touch('fams'); }
  async putRoster(id: string, r: Roster) { (await this.roster())[id] = r; await this.tx.put('roster', id, r); this.touch('roster'); }
  async delRoster(id: string) { delete (await this.roster())[id]; await this.tx.del('roster', id); this.touch('roster'); }

  async addTurf(d: string, gain: number): Promise<void> {
    const fid = await this.famOf(this.uid);
    if (!fid) return;
    const W = await this.world(), before = turfOwner(W, d, this.now), id = d + '_' + this.uid, old = W.turf[id];
    const decayedOld = old ? old.p * Math.pow(0.5, (this.now - old.t) / (36 * HOUR)) : 0;
    const doc: TurfDoc = { d, uid: this.uid, fid, p: Math.round((decayedOld + gain) * 100) / 100, t: this.now };
    W.turf[id] = doc;
    await this.tx.put('turf', id, doc);
    this.touch('turf');
    const after = turfOwner(W, d, this.now);
    if (after && (!before || before.fid !== after.fid)) {
      const f = W.fams[after.fid];
      await this.feed('turf', f.name + ' [' + f.tag + '] now runs ' + DIST[d].n + '.', undefined, 'turf_' + d + '_' + after.fid + '_' + Math.floor(this.now / HOUR));
    }
  }

  async pubOf(id: string, S: PlayerState): Promise<PubPlayer> {
    const fid = await this.famOf(id), F = await this.fams();
    return {
      name: S.name, lvl: lvl(S), cash: Math.floor(S.cash), nw: netWorth(S), fam: fid, ft: fid ? F[fid].tag : '',
      made: S.st.made, sold: S.st.sold, wins: S.st.wins, bq: S.st.bestQ, bk: S.st.bestK, hosp: S.hosp, jail: S.jail,
      grd: Math.round(guard(S)), joined: S.created, art: S.art || '', seen: S.seen,
      ...(S.perks?.includes('gild') ? { gild: true } : {}), ...(S.title ? { ttl: S.title } : {}),
    };
  }

  /** Writes every player this action touched, plus their public card. */
  async flush(): Promise<void> {
    for (const id of this.dirty) {
      const S = this.players.get(id);
      if (!S) continue;
      await this.tx.put('players', id, S);
      await this.tx.put('pub', id, await this.pubOf(id, S));
    }
    if (this.dirty.size) this.touch('players');
  }
}

export function migrate(o: any): PlayerState {
  const b = newState(o.name || 'Stranger', o.created || Date.now());
  const s: PlayerState = Object.assign(b, o);
  s.st = Object.assign(b.st, o.st || {});
  s.eq = Object.assign({ weapon: null, armor: null, style: null, tool: null }, o.eq || {});
  s.log = o.log || []; s.q = o.q || []; s.inv = o.inv || []; s.idem = o.idem || {}; s.idemOrder = o.idemOrder || [];
  return s;
}

export { FEE, MIN, DAY, HOUR, qm, maxHp };
