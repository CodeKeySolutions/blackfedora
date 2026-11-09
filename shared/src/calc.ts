// Pure rules that only read a player's state. Used by the server to decide and by the client to preview.
import { RAW, REC, USE, MAXEN, MAXNE, MIN, SEC, HOUR, DAY, HALF, TURF_MIN } from './data.ts';
import type { PlayerState, Item, Slot, Crime, World } from './types.ts';
import { operationInfluence } from './operations.ts';

export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const qm = (q: number) => 0.5 + q / 100;
export const money = (n: number) => '$' + Math.round(n).toLocaleString('en-US');
export const slug = (s: string) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');

export const ln = (k: string) => (RAW[k] || REC[k] || { n: k }).n;
export const vOf = (k: string) => (RAW[k] || REC[k] || { v: 0 }).v;
export const skey = (s: { k: string; q?: number; m?: string; u?: number }) => [s.k, s.q || 0, s.m || '', s.u || 0].join('|');
export const label = (s: { k: string; q?: number }) => ln(s.k) + (s.q ? ' Q' + s.q : '');

export function fmtDur(ms: number): string {
  if (ms <= 0) return '0s';
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return h ? h + 'h ' + m + 'm' : m ? m + 'm ' + x + 's' : x + 's';
}
export function ago(now: number, t: number): string {
  const d = now - t;
  if (d < 45 * SEC) return 'just now';
  if (d < HOUR) return Math.round(d / MIN) + 'm ago';
  if (d < DAY) return Math.round(d / HOUR) + 'h ago';
  return Math.round(d / DAY) + 'd ago';
}

export const lvl = (S: PlayerState) => 1 + Math.floor(Math.sqrt(S.xp / 40));
export const xpFor = (l: number) => (l - 1) * (l - 1) * 40;
export const maxHp = (S: PlayerState) => 100 + 10 * (lvl(S) - 1);
export const skLvl = (S: PlayerState, t: string) => Math.min(10, 1 + Math.floor(Math.sqrt((S.sk[t] || 0) / 12)));
export const statusOf = (S: PlayerState, now: number) => ({ jail: S.jail > now, hosp: S.hosp > now });

export function gv(S: PlayerState, slot: Slot, key: 'pow' | 'grd' | 'chm' | 'pick'): number {
  const it = S.eq[slot];
  return it ? (REC[it.k][key] || 0) * qm(it.q) : 0;
}
export const guard = (S: PlayerState) => gv(S, 'armor', 'grd') + gv(S, 'style', 'grd');
export const condOf = (s: { k: string; u: number }) => { const r = REC[s.k]; return r && r.uses ? 0.4 + 0.6 * (s.u / r.uses) : 1; };
export function pawnPrice(s: Item): number {
  if (RAW[s.k]) return Math.max(1, Math.floor(RAW[s.k].v * 0.5));
  return Math.max(1, Math.floor(REC[s.k].v * 0.35 * qm(s.q) * condOf(s)));
}
export function worth(s: { k: string; q: number; u: number }): number {
  if (RAW[s.k]) return RAW[s.k].v;
  return Math.round(REC[s.k].v * qm(s.q) * condOf(s));
}
export function netWorth(S: PlayerState): number {
  let n = S.cash + S.bank;
  S.inv.forEach(s => { n += worth(s) * s.n; });
  Object.values(S.eq).forEach(it => { if (it) n += worth(it); });
  return Math.round(n);
}
export const count = (S: PlayerState, k: string) => S.inv.filter(s => s.k === k).reduce((a, s) => a + s.n, 0);

export function info(k: string, q?: number): string {
  const r = REC[k];
  if (!r) return '';
  const m = qm(q || 50), a: string[] = [];
  if (r.pow) a.push('Power ' + Math.round(r.pow * m));
  if (r.grd) a.push('Guard ' + Math.round(r.grd * m));
  if (r.chm) a.push('Charm ' + Math.round(r.chm * m));
  if (r.pick) a.push('Pick ' + Math.round(r.pick * m));
  const u = USE[k];
  if (u) {
    if (u.en) a.push('+' + Math.round(u.en * m) + ' energy');
    if (u.ne) a.push('+' + Math.round(u.ne * m) + ' nerve');
    if (u.hp) a.push('+' + Math.round(u.hp * m) + ' life');
    if (u.hosp) a.push('-' + Math.round(u.hosp * m) + ' min hospital');
    if (u.jail) a.push('Walks you out of jail');
    if (u.heat) a.push('-' + Math.round(u.heat * m) + ' heat');
  }
  if (r.uses) a.push(r.uses + ' uses');
  return a.join(' · ');
}

/** Energy, nerve, life and heat recover with time. The server stores a timestamp and computes this on demand. */
export function regenScalars(S: PlayerState, now: number): void {
  const dt = (now - S.t) / 1000;
  if (dt <= 0) return;
  if (S.en < MAXEN) S.en = Math.min(MAXEN, S.en + dt / 120);
  if (S.ne < MAXNE) S.ne = Math.min(MAXNE, S.ne + dt / 240);
  if (S.hp < maxHp(S)) S.hp = Math.min(maxHp(S), S.hp + (dt * maxHp(S)) / 3600);
  S.heat = Math.max(0, S.heat - dt / 180);
  S.t = now;
}

/* ---- turf: points decay with a 36 hour half-life; the top family needs TURF_MIN to hold a district ---- */
export const decayed = (p: number, t: number, now: number) => p * Math.pow(0.5, (now - t) / HALF);
export function turfScores(W: Pick<World, 'turf' | 'fams'>, d: string, now: number): Record<string, number> {
  const m: Record<string, number> = operationInfluence(W, d, now);
  for (const x of Object.values(W.turf)) {
    if (x.operation || x.d !== d || !x.fid || !W.fams[x.fid]) continue;
    m[x.fid] = (m[x.fid] || 0) + decayed(x.p, x.t, now);
  }
  return m;
}
export function turfOwner(W: Pick<World, 'turf' | 'fams'>, d: string, now: number): { fid: string; pts: number } | null {
  let best = '', bp = 0;
  for (const [f, p] of Object.entries(turfScores(W, d, now))) if (p > bp) { best = f; bp = p; }
  return bp >= TURF_MIN ? { fid: best, pts: bp } : null;
}

export function crimeBlock(S: PlayerState, c: Crime): string {
  if (lvl(S) < c.lvl) return 'Level ' + c.lvl;
  if (c.gear && c.gear.weapon && gv(S, 'weapon', 'pow') < c.gear.weapon) return 'Weapon power ' + c.gear.weapon + '+';
  if (c.gear && c.tool && !S.eq.tool) return 'Lockpick set';
  if (c.need) for (const [k, q] of Object.entries(c.need)) if (count(S, k) < q) return q + '× ' + ln(k);
  return '';
}
export function crimeP(S: PlayerState, W: Pick<World, 'turf' | 'fams'>, myFam: string, c: Crime, d: string, now: number): number {
  let p = c.base + 0.01 * gv(S, 'style', 'chm') + 0.006 * (lvl(S) - 1) + 0.01 * gv(S, 'tool', 'pick') - S.heat * 0.002;
  const o = turfOwner(W, d, now);
  if (o && myFam && o.fid === myFam) p += 0.05;
  return clamp(p, 0.05, 0.95);
}
export function craftable(S: PlayerState): string[] {
  return Object.entries(REC).filter(([, r]) => skLvl(S, r.t) >= r.lvl && Object.entries(r.in).every(([k, q]) => count(S, k) >= q)).map(x => x[0]);
}

/** Gold still inside its purchase hold. */
export const heldGold = (S: PlayerState, now: number) => (S.gh || []).filter(h => h.until > now).reduce((a, h) => a + h.g, 0);
/** Gold the player may put on the gold market right now. */
export const sellableGold = (S: PlayerState, now: number) => Math.max(0, Math.min(S.gold || 0, (S.gold || 0) - heldGold(S, now)));
