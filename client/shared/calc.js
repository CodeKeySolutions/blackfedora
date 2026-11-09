import { RAW, REC, USE, MAXEN, MAXNE, MIN, SEC, HOUR, DAY, HALF, TURF_MIN } from "./data.js";
import { operationInfluence } from "./operations.js";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const qm = (q) => 0.5 + q / 100;
const money = (n) => "$" + Math.round(n).toLocaleString("en-US");
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const ln = (k) => (RAW[k] || REC[k] || { n: k }).n;
const vOf = (k) => (RAW[k] || REC[k] || { v: 0 }).v;
const skey = (s) => [s.k, s.q || 0, s.m || "", s.u || 0].join("|");
const label = (s) => ln(s.k) + (s.q ? " Q" + s.q : "");
function fmtDur(ms) {
  if (ms <= 0) return "0s";
  const s = Math.ceil(ms / 1e3), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return h ? h + "h " + m + "m" : m ? m + "m " + x + "s" : x + "s";
}
function ago(now, t) {
  const d = now - t;
  if (d < 45 * SEC) return "just now";
  if (d < HOUR) return Math.round(d / MIN) + "m ago";
  if (d < DAY) return Math.round(d / HOUR) + "h ago";
  return Math.round(d / DAY) + "d ago";
}
const lvl = (S) => 1 + Math.floor(Math.sqrt(S.xp / 40));
const xpFor = (l) => (l - 1) * (l - 1) * 40;
const maxHp = (S) => 100 + 10 * (lvl(S) - 1);
const skLvl = (S, t) => Math.min(10, 1 + Math.floor(Math.sqrt((S.sk[t] || 0) / 12)));
const statusOf = (S, now) => ({ jail: S.jail > now, hosp: S.hosp > now });
function gv(S, slot, key) {
  const it = S.eq[slot];
  return it ? (REC[it.k][key] || 0) * qm(it.q) : 0;
}
const guard = (S) => gv(S, "armor", "grd") + gv(S, "style", "grd");
const condOf = (s) => {
  const r = REC[s.k];
  return r && r.uses ? 0.4 + 0.6 * (s.u / r.uses) : 1;
};
function pawnPrice(s) {
  if (RAW[s.k]) return Math.max(1, Math.floor(RAW[s.k].v * 0.5));
  return Math.max(1, Math.floor(REC[s.k].v * 0.35 * qm(s.q) * condOf(s)));
}
function worth(s) {
  if (RAW[s.k]) return RAW[s.k].v;
  return Math.round(REC[s.k].v * qm(s.q) * condOf(s));
}
function netWorth(S) {
  let n = S.cash + S.bank;
  S.inv.forEach((s) => {
    n += worth(s) * s.n;
  });
  Object.values(S.eq).forEach((it) => {
    if (it) n += worth(it);
  });
  return Math.round(n);
}
const count = (S, k) => S.inv.filter((s) => s.k === k).reduce((a, s) => a + s.n, 0);
function info(k, q) {
  const r = REC[k];
  if (!r) return "";
  const m = qm(q || 50), a = [];
  if (r.pow) a.push("Power " + Math.round(r.pow * m));
  if (r.grd) a.push("Guard " + Math.round(r.grd * m));
  if (r.chm) a.push("Charm " + Math.round(r.chm * m));
  if (r.pick) a.push("Pick " + Math.round(r.pick * m));
  const u = USE[k];
  if (u) {
    if (u.en) a.push("+" + Math.round(u.en * m) + " energy");
    if (u.ne) a.push("+" + Math.round(u.ne * m) + " nerve");
    if (u.hp) a.push("+" + Math.round(u.hp * m) + " life");
    if (u.hosp) a.push("-" + Math.round(u.hosp * m) + " min hospital");
    if (u.jail) a.push("Walks you out of jail");
    if (u.heat) a.push("-" + Math.round(u.heat * m) + " heat");
  }
  if (r.uses) a.push(r.uses + " uses");
  return a.join(" \xB7 ");
}
function regenScalars(S, now) {
  const dt = (now - S.t) / 1e3;
  if (dt <= 0) return;
  if (S.en < MAXEN) S.en = Math.min(MAXEN, S.en + dt / 120);
  if (S.ne < MAXNE) S.ne = Math.min(MAXNE, S.ne + dt / 240);
  if (S.hp < maxHp(S)) S.hp = Math.min(maxHp(S), S.hp + dt * maxHp(S) / 3600);
  S.heat = Math.max(0, S.heat - dt / 180);
  S.t = now;
}
const decayed = (p, t, now) => p * Math.pow(0.5, (now - t) / HALF);
function turfScores(W, d, now) {
  const m = operationInfluence(W, d, now);
  for (const x of Object.values(W.turf)) {
    if (x.operation || x.d !== d || !x.fid || !W.fams[x.fid]) continue;
    m[x.fid] = (m[x.fid] || 0) + decayed(x.p, x.t, now);
  }
  return m;
}
function turfOwner(W, d, now) {
  let best = "", bp = 0;
  for (const [f, p] of Object.entries(turfScores(W, d, now))) if (p > bp) {
    best = f;
    bp = p;
  }
  return bp >= TURF_MIN ? { fid: best, pts: bp } : null;
}
function crimeBlock(S, c) {
  if (lvl(S) < c.lvl) return "Level " + c.lvl;
  if (c.gear && c.gear.weapon && gv(S, "weapon", "pow") < c.gear.weapon) return "Weapon power " + c.gear.weapon + "+";
  if (c.gear && c.tool && !S.eq.tool) return "Lockpick set";
  if (c.need) {
    for (const [k, q] of Object.entries(c.need)) if (count(S, k) < q) return q + "\xD7 " + ln(k);
  }
  return "";
}
function crimeP(S, W, myFam, c, d, now) {
  let p = c.base + 0.01 * gv(S, "style", "chm") + 6e-3 * (lvl(S) - 1) + 0.01 * gv(S, "tool", "pick") - S.heat * 2e-3;
  const o = turfOwner(W, d, now);
  if (o && myFam && o.fid === myFam) p += 0.05;
  return clamp(p, 0.05, 0.95);
}
function craftable(S) {
  return Object.entries(REC).filter(([, r]) => skLvl(S, r.t) >= r.lvl && Object.entries(r.in).every(([k, q]) => count(S, k) >= q)).map((x) => x[0]);
}
const heldGold = (S, now) => (S.gh || []).filter((h) => h.until > now).reduce((a, h) => a + h.g, 0);
const sellableGold = (S, now) => Math.max(0, Math.min(S.gold || 0, (S.gold || 0) - heldGold(S, now)));
export {
  ago,
  clamp,
  condOf,
  count,
  craftable,
  crimeBlock,
  crimeP,
  decayed,
  fmtDur,
  guard,
  gv,
  heldGold,
  info,
  label,
  ln,
  lvl,
  maxHp,
  money,
  netWorth,
  pawnPrice,
  qm,
  regenScalars,
  sellableGold,
  skLvl,
  skey,
  slug,
  statusOf,
  turfOwner,
  turfScores,
  vOf,
  worth,
  xpFor
};
