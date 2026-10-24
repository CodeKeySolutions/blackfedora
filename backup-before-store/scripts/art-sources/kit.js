// Period props shared by every scene: sedans, men in fedoras, deco lamps, towers, rain and smoke.
// All drawn in the 400x240 scene space unless a scale is given. Gradients and filters live in definitions.js.

const C = {
  ink: "#0E0904",
  shadow: "#1E1509",
  umber: "#2E2110",
  bark: "#3A2A12",
  earth: "#4A3517",
  bronze: "#5E4520",
  tan: "#8A6A34",
  ochre: "#B08A45",
  straw: "#C9AA66",
  cream: "#E9D39A",
  lamp: "#F2D995",
  hi: "#FFF2C8",
  ox: "#5A2318",
};

const n = (v) => +(+v).toFixed(2);
const op = (o) => (o === undefined || o === null ? "" : ' opacity="' + o + '"');
const rect = (x, y, w, h, fill, o, extra) =>
  '<rect x="' + n(x) + '" y="' + n(y) + '" width="' + n(w) + '" height="' + n(h) + '" fill="' + fill + '"' + op(o) + (extra || "") + "/>";
const circ = (x, y, r, fill, o, extra) =>
  '<circle cx="' + n(x) + '" cy="' + n(y) + '" r="' + n(r) + '" fill="' + fill + '"' + op(o) + (extra || "") + "/>";
const ell = (x, y, rx, ry, fill, o, extra) =>
  '<ellipse cx="' + n(x) + '" cy="' + n(y) + '" rx="' + n(rx) + '" ry="' + n(ry) + '" fill="' + fill + '"' + op(o) + (extra || "") + "/>";
const path = (d, fill, o, extra) => '<path d="' + d + '" fill="' + fill + '"' + op(o) + (extra || "") + "/>";
const line = (d, stroke, w, o, extra) =>
  '<path d="' + d + '" fill="none" stroke="' + stroke + '" stroke-width="' + w + '"' + op(o) + (extra || "") + "/>";
const poly = (pts, fill, o, extra) => '<polygon points="' + pts + '" fill="' + fill + '"' + op(o) + (extra || "") + "/>";
const g = (attrs, inner) => "<g " + attrs + ">" + inner + "</g>";
const at = (x, y, s, inner, flip) =>
  g('transform="translate(' + n(x) + " " + n(y) + ") scale(" + n(flip ? -s : s) + " " + n(s) + ')"', inner);
const text = (x, y, str, size, fill, extra) =>
  '<text x="' + n(x) + '" y="' + n(y) + '" font-family="Inter Display, DejaVu Sans, sans-serif" font-weight="800" font-size="' + size +
  '" fill="' + fill + '" text-anchor="middle"' + (extra || "") + ">" + str + "</text>";

const rand = (seed) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// A 1930s four-door sedan in profile. Local space: 124 long, ground at y=0, nose at +x.
function sedan(x, y, s, opts = {}) {
  const { flip = false, lights = false, tone = "url(#carbody)", rim = C.straw } = opts;
  const wheel = (cx) =>
    circ(cx, -9, 9, C.ink) + circ(cx, -9, 6.4, C.cream, 0.85) + circ(cx, -9, 5, C.shadow) +
    circ(cx, -9, 2.6, "url(#chrome)") + line("M" + (cx - 6) + " -12 a7 7 0 0 1 9 -3", C.hi, 0.6, 0.5);
  let car = "";
  if (lights) car += poly("120,-30 260,-60 260,8 120,-24", "url(#beamx)", 0.55);
  car +=
    ell(62, 0.5, 64, 2.6, C.ink, 0.6) +
    ell(4, -20, 4, 8.5, C.ink) + ell(4, -20, 2.4, 6.4, C.umber) + line("M4 -28.5 a4 8.5 0 0 0 -4 8.5", C.tan, 0.5, 0.6) +
    path("M4 -13 Q1 -25 11 -29 L24 -31 Q31 -46 47 -47 L70 -47 Q79 -46 84 -33 L113 -30 Q120 -29 120 -21 L120 -13 Z", tone) +
    path("M30 -31 Q36 -43 47 -43 L56 -43 L56 -31 Z", C.tan, 0.75) +
    path("M59 -43 L69 -43 Q75 -42 79 -32 L59 -31 Z", C.tan, 0.6) +
    line("M30 -31 Q36 -43 47 -43 L69 -43 Q75 -42 79 -32", C.ink, 1.2) +
    line("M57.5 -43 V-14 M83 -32 V-14", C.ink, 0.7, 0.8) +
    line("M24 -31 Q31 -46 47 -47 L70 -47 Q79 -46 84 -33", rim, 0.9, 0.7) +
    line("M8 -27 L118 -25", "url(#chrome)", 0.9, 0.8) +
    rect(50, -24, 4, 1.2, C.cream, 0.8) + rect(76, -24, 4, 1.2, C.cream, 0.8) +
    path("M86 -11 Q89 -28 103 -29 Q117 -29 122 -13 L122 -9 L86 -9 Z", tone) +
    path("M5 -11 Q8 -28 22 -29 Q36 -29 40 -11 Z", tone) +
    line("M88 -14 Q92 -27 103 -27.5 Q115 -27.5 119 -14", rim, 0.8, 0.55) +
    line("M8 -14 Q11 -27 22 -27.5 Q33 -27.5 37 -14", rim, 0.8, 0.45) +
    rect(38, -12, 50, 2.2, C.shadow) + line("M38 -12 H88", C.tan, 0.5, 0.6) +
    rect(116, -31, 5, 19, C.ink) +
    line("M117 -30 V-13 M118.5 -30 V-13 M120 -30 V-13", C.straw, 0.4, 0.8) +
    rect(119, -9.5, 6, 2.2, "url(#chrome)") + rect(-2, -10.5, 6, 2, "url(#chrome)") +
    ell(110, -31, 3.4, 3, C.ink) + circ(112, -31, 2.4, lights ? C.hi : C.tan) +
    wheel(23) + wheel(104);
  if (lights) car += circ(114, -31, 10, "url(#glow)");
  return at(x, y, s, car, flip);
}

// A delivery truck of the period. Local space ~130 long.
function truck(x, y, s, opts = {}) {
  const { flip = false } = opts;
  const wheel = (cx) => circ(cx, -9, 9, C.ink) + circ(cx, -9, 4, C.bronze) + circ(cx, -9, 1.8, C.straw);
  const t =
    ell(65, 0.5, 66, 2.4, C.ink, 0.6) +
    rect(0, -50, 78, 38, C.earth) + rect(0, -50, 78, 3, C.bronze) +
    line("M10 -47 V-13 M24 -47 V-13 M38 -47 V-13 M52 -47 V-13 M66 -47 V-13", C.umber, 1.2) +
    g(flip ? 'transform="translate(78 0) scale(-1 1)"' : "", text(39, -26, "FRESH PRODUCE", 7, C.cream, ' letter-spacing="1"')) +
    path("M80 -12 L80 -42 Q80 -46 84 -46 L100 -46 Q105 -46 107 -38 L110 -30 L126 -28 Q130 -27 130 -20 L130 -12 Z", "url(#carbody)") +
    path("M86 -42 L99 -42 L103 -31 L86 -31 Z", C.tan, 0.7) +
    path("M104 -11 Q107 -27 117 -27 Q128 -27 132 -11 Z", C.shadow) +
    rect(126, -30, 5, 17, C.ink) + circ(124, -31, 2.2, C.straw) +
    rect(-2, -13, 134, 3, C.shadow) +
    wheel(18) + wheel(36) + wheel(116);
  return at(x, y, s, t, flip);
}

// A man in a fedora and long overcoat. Feet at y=0, about 62 tall at s=1.
function man(x, y, s, opts = {}) {
  const { flip = false, pose = "stand", fill = C.ink, rim = C.lamp, coat = "long", smoke = false, hat = "fedora" } = opts;
  let m = ell(0, 0.5, 10, 1.6, C.ink, 0.5);
  m += path("M-6 -10 L-5.2 -0.6 L-1.6 -0.6 L-1 -10 Z M1 -10 L1.8 -0.6 L5.2 -0.6 L6 -10 Z", fill);
  m += path("M-6.4 -1.4 Q-7.6 0 -4 0.2 L-1.4 0.2 L-1.4 -1.4 Z M6.4 -1.4 Q7.6 0 4 0.2 L1.4 0.2 L1.4 -1.4 Z", fill);
  const hem = coat === "long" ? -9 : -20;
  if (coat === "short") m += path("M-5.6 -22 L-6 -10 L6 -10 L5.6 -22 Z", fill);
  m += path("M" + -8.2 + " " + hem + " L-11.5 -36 Q-12 -44 -4.5 -45.5 L4.5 -45.5 Q12 -44 11.5 -36 L8.2 " + hem + " Q0 " + (hem + 1.5) + " -8.2 " + hem + " Z", fill);
  if (pose === "arms")
    m += path("M-11 -40 Q-15 -30 -12 -20 L-9 -20 Q-10 -30 -8 -38 Z M11 -40 Q15 -30 12 -20 L9 -20 Q10 -30 8 -38 Z", fill);
  m += poly("-2.4,-45.5 0,-39.5 2.4,-45.5", C.cream, 0.55) + poly("-.8,-44.5 .8,-44.5 .5,-39.8 -.5,-39.8", fill);
  m += line("M-4.5 -45.5 L-1.5 -36 L-3 -30 M4.5 -45.5 L1.5 -36 L3 -30", rim, 0.45, 0.35);
  m += rect(-2, -49, 4, 4, fill) + ell(0, -52, 4.1, 4.9, fill);
  if (hat === "fedora")
    m += ell(0, -54.6, 8.6, 1.7, fill) + path("M-5.2 -54.6 Q-5.4 -61.8 -1.2 -62 Q0 -60.8 1.2 -62 Q5.4 -61.8 5.2 -54.6 Z", fill) +
      rect(-5.2, -57, 10.4, 1.6, C.bronze, 0.8);
  else if (hat === "cap") m += path("M-4.6 -55 Q-4 -60 1 -60 Q6 -59.5 5 -55 L9 -54 L-4.6 -54 Z", fill);
  if (pose === "smoke") {
    m += path("M8 -38 Q13 -44 6 -50.5 L3.8 -49.5 Q9 -44 6.4 -39 Z", fill);
    m += circ(4.6, -50.2, 0.9, C.hi) + circ(4.6, -50.2, 3, "url(#glow)");
  }
  if (smoke) m += path("M5 -51 Q3 -58 7 -62 Q11 -66 8 -72", "none", 0.5, ' stroke="' + C.cream + '" stroke-width="1.4" filter="url(#blur1)"');
  m += line("M11.5 -36 L8.2 -9 M4.5 -45.5 Q11 -44.5 11.5 -36", rim, 0.8, 0.5);
  m += line("M5 -55 Q5.4 -61.4 1.4 -61.8", rim, 0.6, 0.5) + line("M3.8 -50 Q4.3 -53 3.2 -55.6", rim, 0.5, 0.45);
  return at(x, y, s, m, flip);
}

// A woman in a cloche hat and belted coat. Feet at y=0, about 56 tall at s=1.
function woman(x, y, s, opts = {}) {
  const { flip = false, fill = C.ink, rim = C.lamp, bag = true } = opts;
  let m = ell(0, 0.5, 8, 1.4, C.ink, 0.5) +
    path("M-3.6 -12 L-3 -0.6 L-1.6 -0.6 L-1.2 -12 Z M1.2 -12 L1.6 -0.6 L3 -0.6 L3.6 -12 Z", fill) +
    path("M-8 -11 L-6.5 -26 L-8.5 -38 Q-8.5 -42 -3.5 -42.5 L3.5 -42.5 Q8.5 -42 8.5 -38 L6.5 -26 L8 -11 Q0 -9.6 -8 -11 Z", fill) +
    rect(-6.8, -27, 13.6, 1.6, C.bronze, 0.7) +
    path("M-8 -40 Q-11 -30 -8 -22 L-6 -23 Q-8 -30 -6 -38 Z", fill) +
    rect(-1.6, -46, 3.2, 4, fill) + ell(0, -48.6, 3.6, 4.4, fill) +
    path("M-5 -48 Q-5.4 -55.6 0 -55.8 Q5.4 -55.6 5 -48 Q6.4 -47 5.6 -46.4 L-4.4 -46.6 Q-6 -47.2 -5 -48 Z", fill) +
    rect(-4.6, -50.2, 9.2, 1.2, C.bronze, 0.8);
  if (bag) m += path("M8 -26 h5 l1 6 h-7 Z", fill) + line("M8.6 -26 q2 -4 4 0", fill, 0.6);
  m += line("M3.5 -42.5 Q8.5 -42 8.5 -38 L6.5 -26 L8 -11", rim, 0.8, 0.5) + line("M3 -47 Q4 -50 2.6 -52.6", rim, 0.5, 0.45);
  return at(x, y, s, m, flip);
}

// A seated man seen from behind or the side at a card table. Seat at y=0.
function seated(x, y, s, opts = {}) {
  const { flip = false, fill = C.ink, rim = C.lamp, hat = true } = opts;
  let m =
    path("M-9 0 L-11 -26 Q-11 -33 -4 -34 L4 -34 Q11 -33 11 -26 L9 0 Z", fill) +
    rect(-2, -38, 4, 4, fill) + ell(0, -41, 4, 4.8, fill) +
    path("M9 -28 Q16 -20 18 -10 L15 -9 Q12 -18 8 -22 Z", fill);
  if (hat)
    m += ell(0, -43.4, 8.2, 1.6, fill) + path("M-5 -43.4 Q-5.2 -50.4 -1 -50.6 Q0 -49.4 1 -50.6 Q5.2 -50.4 5 -43.4 Z", fill) + rect(-5, -45.6, 10, 1.4, C.bronze, 0.8);
  m += line("M4 -34 Q11 -33 11 -26 L9 0", rim, 0.9, 0.55) + line("M3.6 -38 Q4.4 -41 3.4 -44", rim, 0.6, 0.5);
  return at(x, y, s, m, flip);
}

// An art deco lamppost with its pool of light. Base at (x, y).
function lamp(x, y, h, opts = {}) {
  const { lit = true, cone = true, pool = true, glow = 1 } = opts;
  const top = y - h;
  let l = "";
  if (lit && cone) l += poly(n(x - 3) + "," + n(top + 6) + " " + n(x + 3) + "," + n(top + 6) + " " + n(x + h * 0.42) + "," + y + " " + n(x - h * 0.42) + "," + y, "url(#beam)", 0.45);
  if (lit && pool) l += ell(x, y + 1, h * 0.5, h * 0.07, "url(#pool)");
  l +=
    path("M" + n(x - 4) + " " + y + " L" + n(x - 2.6) + " " + n(y - 7) + " L" + n(x + 2.6) + " " + n(y - 7) + " L" + n(x + 4) + " " + y + " Z", C.ink) +
    rect(x - 1.1, top + 8, 2.2, h - 14, C.ink) + rect(x - 1.8, y - 18, 3.6, 2, C.ink) + rect(x - 1.6, top + 12, 3.2, 1.4, C.ink) +
    path("M" + n(x - 4.5) + " " + n(top + 9) + " L" + n(x - 3) + " " + n(top + 1.5) + " L" + n(x + 3) + " " + n(top + 1.5) + " L" + n(x + 4.5) + " " + n(top + 9) + " Z", lit ? C.lamp : C.earth) +
    line("M" + n(x - 3.8) + " " + n(top + 7) + " H" + n(x + 3.8) + " M" + x + " " + n(top + 1.5) + " V" + n(top + 9), C.ink, 0.6) +
    path("M" + n(x - 5) + " " + n(top + 1.8) + " L" + x + " " + n(top - 3) + " L" + n(x + 5) + " " + n(top + 1.8) + " Z", C.ink) +
    rect(x - 0.5, top - 6, 1, 3.4, C.ink) +
    line("M" + n(x + 1.1) + " " + n(top + 10) + " V" + n(y - 8), C.tan, 0.4, 0.6);
  if (lit) l += circ(x, top + 5, 18 * glow, "url(#glow)") + circ(x, top + 5, 7 * glow, "url(#glow)");
  return l;
}

// A pendant shade with a hard cone of light, for interiors.
function pendant(x, y, w, cone, floorY) {
  return (
    line("M" + x + " 0 V" + (y - 4), C.ink, 0.8) +
    (cone ? poly(n(x - w * 0.45) + "," + y + " " + n(x + w * 0.45) + "," + y + " " + n(x + cone) + "," + floorY + " " + n(x - cone) + "," + floorY, "url(#beam)", 0.5) : "") +
    path("M" + n(x - w / 2) + " " + y + " Q" + x + " " + n(y - w * 0.7) + " " + n(x + w / 2) + " " + y + " Z", C.ink) +
    path("M" + n(x - w / 2) + " " + y + " Q" + x + " " + n(y + 2) + " " + n(x + w / 2) + " " + y + " Z", C.hi) +
    line("M" + n(x - w / 2 + 2) + " " + n(y - 1) + " Q" + x + " " + n(y - w * 0.62) + " " + n(x + w / 2 - 2) + " " + n(y - 1), C.tan, 0.6, 0.7) +
    circ(x, y + 1, w * 0.9, "url(#glow)")
  );
}

// A grid of windows, some lit, some dark, a few with a figure or a blind drawn.
function windows(x, y, cols, rows, w, h, gx, gy, seed, opts = {}) {
  const { litRate = 0.45, frame = true } = opts;
  let s = "";
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const v = rand(seed + r * 13.1 + c * 7.7);
      const wx = x + c * gx, wy = y + r * gy;
      if (v < litRate) {
        s += rect(wx, wy, w, h, v < litRate * 0.35 ? C.hi : C.lamp, 0.92);
        if (v < litRate * 0.15) s += rect(wx, wy, w, h * 0.45, C.ochre, 0.8);
        else if (v > litRate * 0.85 && h > 5) s += ell(wx + w / 2, wy + h, w * 0.28, h * 0.4, C.umber, 0.85);
      } else s += rect(wx, wy, w, h, v > 0.85 ? C.earth : C.shadow, 0.9);
      if (frame && w > 4) s += line("M" + n(wx + w / 2) + " " + n(wy) + " V" + n(wy + h) + " M" + n(wx) + " " + n(wy + h * 0.45) + " H" + n(wx + w), C.ink, 0.4, 0.7);
    }
  return s;
}

// A stepped art deco tower with piers, setbacks and an optional needle spire. Base at groundY.
function tower(x, groundY, w, h, opts = {}) {
  const { seed = 1, fill = C.shadow, tiers = 2, spire = false, lit = 0.35, rim = C.tan, crown = "step", win = true } = opts;
  let s = "";
  let tx = x, tw = w, top = groundY - h;
  s += rect(tx, top, tw, h, fill);
  if (win) s += windows(tx + 3, top + 6, Math.max(1, Math.floor((tw - 4) / 5)), Math.floor((h - 10) / 7), 2.2, 3.6, 5, 7, seed, { litRate: lit, frame: false });
  for (let p = tx + 5; p < tx + tw - 2; p += 10) s += rect(p - 0.4, top, 0.8, h, C.ink, 0.5);
  s += rect(tx + tw - 1.2, top, 1.2, h, rim, 0.35);
  for (let t = 0; t < tiers; t++) {
    const nw = tw * 0.7, nh = h * (0.12 + 0.03 * t);
    tx += (tw - nw) / 2; tw = nw;
    s += rect(tx, top - nh, tw, nh, fill) + rect(tx, top - 1, tw, 1, C.ink, 0.6) + rect(tx + tw - 1, top - nh, 1, nh, rim, 0.35);
    if (win) s += windows(tx + 2, top - nh + 3, Math.max(1, Math.floor((tw - 3) / 5)), Math.max(1, Math.floor((nh - 5) / 7)), 2.2, 3.6, 5, 7, seed + 40 + t, { litRate: lit, frame: false });
    top -= nh;
  }
  if (crown === "arch") {
    s += path("M" + n(tx) + " " + n(top) + " Q" + n(tx + tw / 2) + " " + n(top - tw * 0.9) + " " + n(tx + tw) + " " + n(top) + " Z", fill);
    for (let k = 1; k < 4; k++) s += line("M" + n(tx + tw * 0.15 * k) + " " + n(top) + " Q" + n(tx + tw / 2) + " " + n(top - tw * (0.9 - 0.2 * k)) + " " + n(tx + tw - tw * 0.15 * k) + " " + n(top), C.lamp, 0.5, 0.55);
    top -= tw * 0.45;
  } else if (crown === "fan") {
    s += path("M" + n(tx) + " " + n(top) + " L" + n(tx + tw / 2) + " " + n(top - tw * 0.8) + " L" + n(tx + tw) + " " + n(top) + " Z", fill);
    for (let k = 0; k < 5; k++) s += line("M" + n(tx + tw / 2) + " " + n(top - tw * 0.8) + " L" + n(tx + tw * (0.1 + 0.2 * k)) + " " + n(top), C.ochre, 0.4, 0.5);
    top -= tw * 0.8;
  }
  if (spire) s += poly(n(tx + tw / 2 - 1.2) + "," + n(top) + " " + n(tx + tw / 2 + 1.2) + "," + n(top) + " " + n(tx + tw / 2) + "," + n(top - h * 0.3), fill) + circ(tx + tw / 2, top - h * 0.3, 1.1, C.hi, 0.9) + circ(tx + tw / 2, top - h * 0.3, 4, "url(#glow)");
  return s;
}

// Slanted rain streaks over the whole frame.
function rain(count, seed, opts = {}) {
  const { o = 0.35, len = 9, slant = -2.4, color = C.cream, w = 0.45, top = 0, bottom = 240 } = opts;
  let d = "";
  for (let i = 0; i < count; i++) {
    const x = rand(seed + i * 3.3) * 420 - 10, y = top + rand(seed + i * 5.9) * (bottom - top);
    const l = len * (0.6 + rand(seed + i) * 0.8);
    d += "M" + n(x) + " " + n(y) + "l" + n(slant * l / len) + " " + n(l);
  }
  return line(d, color, w, o);
}

// A drifting bank of smoke or steam.
function cloud(x, y, w, h, o = 0.5, color = C.cream) {
  return g('filter="url(#smoke)"', ell(x, y, w, h, color, o) + ell(x + w * 0.5, y - h * 0.4, w * 0.6, h * 0.7, color, o * 0.8) + ell(x - w * 0.5, y + h * 0.1, w * 0.55, h * 0.6, color, o * 0.7));
}

// A wisp of rising smoke from a point (cigar, stack).
function wisp(x, y, hgt, o = 0.45, w = 1.6) {
  return line("M" + x + " " + y + " q-4 " + n(-hgt * 0.25) + " 1 " + n(-hgt * 0.45) + " t-2 " + n(-hgt * 0.35) + " t4 " + n(-hgt * 0.2), C.cream, w, o, ' filter="url(#blur1)" stroke-linecap="round"');
}

// Fire escape ladders and landings on a facade.
function fireEscape(x, y, w, levels, gap) {
  let s = "";
  for (let i = 0; i < levels; i++) {
    const ly = y + i * gap;
    s += rect(x, ly, w, 1.2, C.ink) + line("M" + x + " " + n(ly - 5) + " H" + (x + w) + " M" + x + " " + n(ly - 5) + " V" + ly + " M" + (x + w) + " " + n(ly - 5) + " V" + ly, C.ink, 0.6);
    for (let k = x + 3; k < x + w; k += 3) s += line("M" + k + " " + n(ly - 5) + " V" + ly, C.ink, 0.3, 0.8);
    if (i < levels - 1) s += line("M" + n(x + w * 0.2) + " " + ly + " L" + n(x + w * 0.65) + " " + n(ly + gap), C.ink, 0.9) + line("M" + n(x + w * 0.24) + " " + ly + " L" + n(x + w * 0.69) + " " + n(ly + gap), C.ink, 0.5);
  }
  return s;
}

// Reflections of lights on wet ground: vertical smears under each light source.
function reflections(list, baseY, o = 0.4) {
  return g('filter="url(#soft)"', list.map(([x, w, len]) => rect(x - w / 2, baseY, w, len, C.lamp, o)).join(""));
}

const frame = () => rect(0, 0, 400, 240, "url(#vignette)");

export {
  C, n, rect, circ, ell, path, line, poly, g, at, text, rand,
  sedan, truck, man, woman, seated, lamp, pendant, windows, tower, rain, cloud, wisp, fireEscape, reflections, frame,
};
