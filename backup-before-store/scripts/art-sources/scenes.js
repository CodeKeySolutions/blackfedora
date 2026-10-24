// The district and building scenes: noir sepia illustrations of Marrow Bay, 1930 to 1960.
// Every name, sign and vehicle is invented for the game; no real brands, places or people.
import {
  C, n, rect, circ, ell, path, line, poly, g, at, text, rand,
  sedan, truck, man, woman, seated, lamp, pendant, windows, tower, rain, cloud, wisp, fireEscape, reflections, frame,
} from "./kit.js";

// Low, hazy towers along a horizon line.
const farCity = (groundY, seed, o = 0.75, fill = C.bark) =>
  g('opacity="' + o + '"', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => {
    const w = 18 + rand(seed + i) * 22, h = 20 + rand(seed + i * 2.3) * 50;
    return tower(i * 34 - 6, groundY, w, h, { seed: seed + i, fill, tiers: 1 + (i % 2), lit: 0.18, rim: C.ochre, spire: i % 4 === 1 });
  }).join(""));

const stars = (seed, count, maxY) =>
  Array.from({ length: count }, (_, i) => circ(rand(seed + i) * 400, rand(seed + i * 1.7) * maxY, 0.35 + rand(i) * 0.4, C.cream, 0.4 + rand(i * 3) * 0.4)).join("");

function freighter(x, y) {
  let s =
    path("M0 0 L8 18 L196 18 L210 -2 L190 -4 L176 -4 L176 -12 L40 -12 L40 -4 L14 -4 Z", C.ink) +
    line("M8 16 H196", C.tan, 0.6, 0.6) + rect(10, 6, 190, 2, C.ox, 0.8) +
    rect(70, -34, 64, 22, C.shadow) + rect(78, -46, 46, 12, C.shadow) + rect(84, -54, 30, 8, C.umber) +
    windows(74, -30, 11, 2, 3, 3, 5.6, 7, 9, { litRate: 0.55, frame: false }) +
    windows(82, -43, 7, 1, 3, 3, 5.6, 7, 4, { litRate: 0.7, frame: false }) +
    path("M92 -54 L94 -82 L106 -82 L108 -54 Z", C.shadow) + rect(93.4, -78, 13.2, 4, C.cream, 0.7) +
    path("M120 -46 L121.5 -70 L131.5 -70 L133 -46 Z", C.shadow) + rect(121, -66, 11, 3.4, C.cream, 0.7) +
    line("M24 -4 V-70 M176 -12 V-62 M24 -66 L100 -84 L176 -60 M24 -66 L8 -4 M176 -60 L208 -2", C.ink, 0.6) +
    line("M24 -70 V-4 M14 -44 H34", C.ink, 1.2) + line("M176 -62 V-12 M168 -40 H184", C.ink, 1.2);
  for (let i = 0; i < 14; i++) s += circ(20 + i * 12.5, 0, 1.2, rand(i + 3) > 0.5 ? C.lamp : C.earth);
  s += rect(46, -20, 22, 8, C.earth) + rect(140, -20, 26, 8, C.earth) + line("M46 -16 H68 M140 -16 H166", C.ink, 0.5);
  return at(x, y, 1, s);
}

function crane(x, y) {
  let s = line("M-14 0 L-4 -96 M14 0 L4 -96 M-14 0 L14 0", C.ink, 2.4);
  for (let k = 0; k < 8; k++) {
    const y1 = -k * 12, y2 = -(k + 1) * 12, a = 14 - k * 1.25, b = 14 - (k + 1) * 1.25;
    s += line("M" + n(-a) + " " + y1 + " L" + n(b) + " " + y2 + " M" + n(a) + " " + y1 + " L" + n(-b) + " " + y2, C.ink, 0.6);
  }
  s += rect(-10, -110, 22, 16, C.ink) + rect(-6, -106, 6, 5, C.lamp, 0.9) +
    line("M-60 -100 L80 -112 M-60 -96 L80 -104 M-60 -100 V-96", C.ink, 2) +
    line("M-60 -98 L-50 -110 L-40 -98 L-30 -110 L-20 -98 L-10 -110 M20 -101 L30 -112 L40 -101 L50 -112 L60 -101 L70 -112", C.ink, 0.6) +
    line("M2 -128 L-60 -100 M2 -128 L80 -112 M2 -128 V-110", C.ink, 0.8) +
    rect(64, -112, 16, 12, C.ink) + line("M-48 -98 V-46", C.ink, 0.7) + rect(-50, -46, 4, 3, C.ink) +
    rect(-64, -43, 32, 18, C.earth) + line("M-64 -43 L-32 -25 M-32 -43 L-64 -25", C.ink, 0.8) + line("M-64 -43 L-48 -50 L-32 -43", C.ink, 0.5) +
    circ(4, -128, 1.2, C.hi) + circ(4, -128, 5, "url(#glow)");
  return at(x, y, 1, s);
}

function crate(x, y, w, h, label) {
  return rect(x, y, w, h, C.earth) + rect(x, y, w, 2, C.tan, 0.6) + rect(x + w - 2, y, 2, h, C.ink, 0.5) +
    line("M" + x + " " + y + " L" + (x + w) + " " + (y + h) + " M" + (x + w) + " " + y + " L" + x + " " + (y + h), C.umber, 1) +
    line("M" + x + " " + (y + h / 2) + " H" + (x + w), C.umber, 0.8) +
    (label ? text(x + w / 2, y + h / 2 + 2.2, label, 6, C.cream, ' opacity=".7" letter-spacing=".5"') : "");
}

function locomotive(x, y) {
  const driver = (cx) => circ(cx, -12, 12, C.ink) + circ(cx, -12, 9.5, C.umber) + circ(cx, -12, 2.6, C.straw) +
    [0, 1, 2, 3, 4, 5, 6, 7].map((k) => line("M" + cx + " -12 l" + n(Math.cos(k * 0.785) * 9) + " " + n(Math.sin(k * 0.785) * 9), C.ink, 1)).join("");
  let s =
    poly("150,-30 400,-90 400,40 150,-14", "url(#beamx)", 0.5) +
    rect(-6, -60, 44, 48, C.ink) + rect(-2, -56, 14, 12, C.lamp, 0.9) + rect(18, -56, 14, 12, C.earth) +
    path("M-10 -60 H42 L40 -66 H-8 Z", C.ink) +
    path("M38 -48 H136 Q146 -48 146 -38 V-24 H38 Z", "url(#steel)") +
    line("M60 -48 V-24 M84 -48 V-24 M108 -48 V-24", C.ink, 0.6, 0.6) +
    path("M136 -50 H150 V-18 H136 Z", C.ink) + circ(150, -34, 5, C.hi) + circ(150, -34, 20, "url(#glow)") +
    rect(112, -66, 12, 18, C.ink) + rect(109, -68, 18, 4, C.ink) +
    path("M78 -48 Q78 -58 86 -58 Q94 -58 94 -48 Z", C.ink) + path("M54 -48 Q54 -55 60 -55 Q66 -55 66 -48 Z", C.ink) +
    rect(36, -24, 112, 6, C.ink) + rect(-8, -14, 160, 4, C.ink) +
    poly("146,-12 166,0 146,0", C.ink) + line("M148 -10 L160 0 M152 -10 L164 0", C.straw, 0.5, 0.6) +
    driver(60) + driver(88) + driver(116) + circ(18, -10, 8, C.ink) + circ(18, -10, 3, C.straw) +
    line("M60 -14 L116 -14", C.straw, 2) + line("M116 -14 L136 -22", C.straw, 1.4) +
    line("M38 -45 H136", C.tan, 0.6, 0.7);
  return at(x, y, 1, s);
}

function boxcar(x, y, w, label) {
  return rect(x, y - 46, w, 36, C.shadow) + rect(x, y - 48, w, 3, C.ink) +
    line("M" + (x + 6) + " " + (y - 44) + " V" + (y - 12) + " M" + (x + w - 6) + " " + (y - 44) + " V" + (y - 12), C.ink, 0.8) +
    rect(x + w / 2 - 12, y - 42, 24, 30, C.umber) + line("M" + (x + w / 2) + " " + (y - 42) + " V" + (y - 12), C.ink, 0.6) +
    text(x + w / 2, y - 22, label, 6, C.straw, ' opacity=".6" letter-spacing="1"') +
    rect(x, y - 10, w, 3, C.ink) + circ(x + 12, y - 5, 5, C.ink) + circ(x + 24, y - 5, 5, C.ink) + circ(x + w - 24, y - 5, 5, C.ink) + circ(x + w - 12, y - 5, 5, C.ink);
}

function cow(x, y, s, flip) {
  return at(x, y, s, path("M0 -14 Q0 -22 8 -22 L28 -22 Q33 -22 35 -26 L40 -26 Q44 -24 42 -18 L36 -16 Q34 -10 32 -8 L32 0 L29 0 L28 -8 L10 -8 L9 0 L6 0 L5 -9 Q0 -10 0 -14 Z M0 -14 L-3 -6", C.ink) + line("M36 -26 l-2 -3 M40 -26 l2 -3", C.ink, 0.8), flip);
}

function awning(x, y, w, stripes, dark) {
  let s = "";
  const sw = w / stripes;
  for (let i = 0; i < stripes; i++)
    s += poly(n(x + i * sw) + "," + y + " " + n(x + (i + 1) * sw) + "," + y + " " + n(x + (i + 1) * sw + 3) + "," + (y + 16) + " " + n(x + i * sw + 3) + "," + (y + 16), i % 2 ? dark : C.cream, i % 2 ? 1 : 0.85);
  for (let i = 0; i < stripes; i++) s += path("M" + n(x + i * sw + 3) + " " + (y + 16) + " q" + n(sw / 2) + " 5 " + n(sw) + " 0 Z", i % 2 ? dark : C.cream, i % 2 ? 1 : 0.85);
  return s + rect(x - 1, y - 2, w + 4, 2.4, C.ink);
}

function bulbs(x1, y1, x2, y2, count, sag) {
  let s = line("M" + x1 + " " + y1 + " Q" + n((x1 + x2) / 2) + " " + n(Math.max(y1, y2) + sag) + " " + x2 + " " + y2, C.ink, 0.5);
  for (let i = 1; i < count; i++) {
    const t = i / count, bx = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * ((x1 + x2) / 2) + t * t * x2;
    const by = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * (Math.max(y1, y2) + sag) + t * t * y2;
    s += circ(bx, by + 1.4, 1, C.hi) + circ(bx, by + 1.4, 3.5, "url(#glow)");
  }
  return s;
}

function trussBridge(x1, x2, deckY, h) {
  let s = rect(x1, deckY, x2 - x1, 4, C.ink) + line("M" + x1 + " " + (deckY - h) + " H" + x2, C.ink, 2.2);
  const step = 16;
  for (let x = x1; x < x2; x += step)
    s += line("M" + x + " " + deckY + " V" + (deckY - h) + " M" + x + " " + deckY + " L" + Math.min(x + step, x2) + " " + (deckY - h), C.ink, 1);
  return s;
}

function marquee(x, y, w, h, title, sub) {
  let s = path("M" + x + " " + (y + h) + " L" + (x + 8) + " " + y + " H" + (x + w - 8) + " L" + (x + w) + " " + (y + h) + " Z", C.ink) +
    rect(x + 10, y + 4, w - 20, h - 8, C.cream, 0.95) +
    text(x + w / 2, y + h * 0.48, title, h * 0.32, C.ink, ' letter-spacing="2"') +
    text(x + w / 2, y + h * 0.8, sub, h * 0.17, C.earth, ' letter-spacing="1"');
  for (let i = 0; i <= 22; i++) s += circ(x + 6 + i * ((w - 12) / 22), y + h + 1.5, 0.9, C.hi);
  for (let i = 0; i <= 22; i++) s += circ(x + 6 + i * ((w - 12) / 22), y + 1.5, 0.9, C.hi);
  return s + circ(x + w / 2, y + h / 2, w * 0.5, "url(#glow)");
}

function column(x, y, w, h) {
  let s = rect(x - 3, y, w + 6, 6, C.straw) + rect(x - 2, y + 6, w + 4, 3, C.tan) + rect(x, y + 9, w, h - 18, "url(#marble)");
  for (let k = 3; k < w; k += 4) s += line("M" + (x + k) + " " + (y + 10) + " V" + (y + h - 10), C.bronze, 0.6, 0.55);
  return s + rect(x - 2, y + h - 9, w + 4, 3, C.tan) + rect(x - 3, y + h - 6, w + 6, 6, C.straw);
}

const SCENE = {
  docks: () =>
    rect(0, 0, 400, 240, "url(#night)") + stars(3, 40, 90) +
    circ(318, 58, 46, "url(#moon)") + circ(318, 58, 120, "url(#glow)", 0.35) +
    farCity(146, 11, 0.55) +
    rect(0, 112, 400, 50, "url(#fogband)") +
    rect(0, 146, 400, 94, "url(#wtr)") +
    g('filter="url(#blur1)"', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => rect(306 - i * 1.6 + rand(i) * 6, 150 + i * 6, 24 - i * 1.2, 1.2, C.hi, 0.6 - i * 0.05)).join("")) +
    freighter(26, 150) + cloud(132, 52, 26, 10, 0.35) + cloud(170, 40, 30, 12, 0.25) +
    crane(316, 192) +
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => line("M" + (20 + i * 50) + " " + (166 + (i % 3) * 7) + " h" + (16 + rand(i) * 20), C.lamp, 0.6, 0.25)).join("") +
    rect(0, 186, 400, 54, "url(#planks)") + rect(0, 186, 400, 2.4, C.tan, 0.7) + rect(0, 188, 400, 52, C.ink, 0.35) +
    [12, 70, 128, 186, 244, 302, 360].map((x) => rect(x, 178, 6, 10, C.ink) + rect(x, 178, 6, 1.2, C.tan, 0.6)).join("") +
    crate(8, 160, 36, 28, "NO. 7") + crate(44, 170, 26, 18) + crate(18, 136, 28, 24, "MBP") +
    lamp(262, 196, 64) +
    sedan(108, 212, 0.86, { lights: true }) +
    man(228, 214, 1.05, { pose: "smoke", smoke: true }) + man(250, 216, 1.08, { flip: true }) +
    rect(276, 196, 5, 8, C.ink) + ell(278.5, 196, 4, 1.6, C.ink) + line("M281 200 q12 6 22 2", C.tan, 1.1) +
    rect(0, 120, 400, 70, "url(#fogband)", 0.6) + frame(),

  yards: () =>
    rect(0, 0, 400, 240, "url(#dusk)") + circ(84, 118, 34, "url(#moon)", 0.9) + circ(84, 118, 110, "url(#glow)", 0.35) +
    cloud(250, 34, 60, 14, 0.35, C.tan) + cloud(330, 24, 50, 10, 0.3, C.tan) +
    farCity(132, 21, 0.45, C.earth) +
    rect(0, 130, 400, 110, C.bark) +
    path("M150 132 V96 L170 82 V96 L190 82 V96 L210 82 V96 L230 82 V96 L250 82 V96 L270 82 V132 Z", "url(#brick)") +
    path("M150 96 L170 82 V96 L190 82 V96 L210 82 V96 L230 82 V96 L250 82 V96 L270 82", "none", 1, ' stroke="' + C.ink + '" stroke-width="1.6"') +
    [0, 1, 2, 3, 4, 5].map((i) => rect(156 + i * 20, 104, 8, 12, i % 2 ? C.lamp : C.shadow, 0.9)).join("") +
    rect(148, 112, 126, 8, C.ink) + text(211, 118.4, "MARROW BAY PACKING CO.", 6, C.cream, ' letter-spacing="1"') +
    rect(286, 44, 12, 90, "url(#brick)") + rect(284, 40, 16, 6, C.ink) + rect(306, 62, 10, 72, "url(#brick)") + rect(304, 58, 14, 5, C.ink) +
    cloud(298, 28, 22, 10, 0.6, C.straw) + cloud(318, 14, 32, 12, 0.45, C.straw) + cloud(312, 46, 14, 7, 0.5, C.straw) +
    path("M100 70 Q116 60 132 70 V96 H100 Z", C.ink) + rect(98, 94, 36, 3, C.ink) +
    line("M102 97 L96 134 M130 97 L136 134 M102 97 L134 134 M130 97 L98 134 M99 116 H133", C.ink, 1) +
    boxcar(20, 140, 70, "M.B. LINE") + boxcar(-56, 140, 70, "STOCK") +
    rect(0, 140, 400, 3, C.ink) +
    cow(170, 190, 0.9) + cow(214, 194, 1) + cow(262, 188, 0.85, true) + cow(122, 196, 1.05, true) + cow(320, 194, 0.95) +
    rect(0, 196, 400, 44, C.umber) +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((i) => rect(i * 33, 160, 4, 52, C.ink) + rect(i * 33, 160, 4, 1.2, C.tan, 0.6)).join("") +
    line("M0 170 H400 M0 184 H400 M0 198 H400", C.ink, 2.6) + line("M0 169 H400 M0 183 H400", C.tan, 0.5, 0.5) +
    truck(256, 228, 0.82) +
    man(70, 230, 1.15, { hat: "cap", coat: "short" }) + man(90, 232, 1.1, { flip: true, pose: "smoke" }) +
    rect(0, 120, 400, 40, "url(#fogband)", 0.5) + frame(),

  quarter: () =>
    rect(0, 0, 400, 240, "url(#night)") + circ(200, 30, 90, "url(#glow)", 0.5) +
    tower(166, 150, 30, 70, { seed: 8, fill: C.earth, lit: 0.3 }) + tower(196, 150, 34, 84, { seed: 12, fill: C.bark, lit: 0.3, spire: true }) +
    path("M0 0 H140 V176 H0 Z", "url(#brick)") + rect(0, 0, 140, 176, C.ink, 0.35) + rect(138, 0, 3, 176, C.tan, 0.35) +
    windows(10, 10, 4, 6, 18, 20, 32, 28, 3, { litRate: 0.5 }) +
    fireEscape(44, 38, 46, 5, 28) +
    path("M140 18 L166 40 V160 L140 176 Z", C.shadow) + windows(146, 50, 2, 4, 6, 12, 10, 24, 41, { litRate: 0.4 }) +
    path("M400 0 H260 V176 H400 Z", "url(#brick)") + rect(260, 0, 140, 176, C.ink, 0.4) + rect(260, 0, 2, 176, C.tan, 0.4) +
    windows(272, 10, 4, 6, 18, 20, 32, 28, 17, { litRate: 0.45 }) +
    fireEscape(300, 38, 46, 5, 28) +
    path("M260 18 L234 40 V160 L260 176 Z", C.shadow) + windows(240, 50, 2, 4, 6, 12, 10, 24, 77, { litRate: 0.4 }) +
    line("M0 54 Q70 70 140 58 M260 60 Q330 76 400 62", C.ink, 0.6) +
    [10, 26, 44, 60, 86, 104].map((x, i) => rect(x, 57 + (i % 3) * 2, 8, 10 + (i % 2) * 4, i % 2 ? C.cream : C.straw, 0.7)).join("") +
    [276, 294, 318, 340, 362].map((x, i) => rect(x, 64 + (i % 2) * 3, 9, 11, i % 2 ? C.straw : C.cream, 0.65)).join("") +
    rect(112, 112, 26, 54, C.lamp, 0.85) + rect(112, 112, 26, 54, "url(#beam)") + line("M125 112 V166", C.ink, 1) +
    rect(104, 104, 42, 8, C.ink) + rect(106, 92, 2, 12, C.ink) +
    rect(80, 92, 30, 12, C.ink) + text(95, 100.6, "CAFE", 7, C.lamp, ' letter-spacing="1.5"') + circ(95, 98, 22, "url(#glow)", 0.7) +
    rect(272, 84, 12, 48, C.ink) + ["H", "O", "T", "E", "L"].map((ch, i) => text(278, 93 + i * 8.6, ch, 7, C.lamp)).join("") + circ(278, 108, 20, "url(#glow)", 0.6) +
    rect(0, 176, 400, 64, "url(#cobble)") + rect(0, 176, 400, 64, "url(#wet)", 0.55) +
    poly("0,176 140,176 120,190 0,196", C.bark) + poly("400,176 260,176 280,190 400,196", C.bark) +
    reflections([[125, 20, 60], [95, 18, 40], [278, 10, 50], [210, 8, 40], [330, 6, 30]], 182, 0.35) +
    lamp(212, 186, 70) +
    sedan(372, 216, 1, { flip: true }) +
    man(184, 212, 1.12, { pose: "smoke", smoke: true }) +
    man(60, 198, 0.7, { flip: true }) +
    rain(220, 7, { o: 0.3 }) + frame(),

  rail: () =>
    rect(0, 0, 400, 240, "url(#night)") + stars(5, 30, 70) + circ(70, 50, 26, "url(#moon)", 0.8) +
    farCity(142, 31, 0.5) +
    rect(0, 140, 400, 100, C.umber) +
    rect(300, 60, 20, 84, C.ink) + rect(296, 56, 28, 6, C.ink) + rect(304, 72, 12, 8, C.lamp, 0.9) + rect(304, 88, 12, 8, C.shadow) +
    path("M280 40 Q310 26 340 40 V58 H280 Z", C.ink) +
    line("M20 100 H380 M30 100 V150 M370 100 V150", C.ink, 2) +
    [80, 160, 240].map((x) => rect(x - 3, 92, 6, 10, C.ink) + circ(x, 96, 1.6, C.hi) + circ(x, 96, 8, "url(#glow)")).join("") +
    boxcar(-40, 180, 66, "M.B. LINE") + boxcar(30, 180, 66, "FREIGHT") + boxcar(100, 180, 66, "No. 1934") +
    locomotive(176, 182) +
    cloud(290, 96, 26, 12, 0.7) + cloud(250, 80, 34, 14, 0.55) + cloud(200, 68, 42, 16, 0.4) + cloud(140, 62, 50, 14, 0.25) +
    cloud(340, 170, 30, 8, 0.45) +
    rect(0, 182, 400, 58, C.shadow) +
    line("M0 186 H400 M0 196 H400", C.tan, 1.4, 0.8) +
    [0, 1, 2, 3, 4, 5, 6, 7].map((i) => line("M" + (200 - i * 6) + " 200 L" + (-40 - i * 150) + " 240 M" + (200 + i * 6) + " 200 L" + (440 + i * 150) + " 240", C.tan, 1.2, 0.5)).join("") +
    [0, 1, 2, 3, 4].map((i) => line("M0 " + (204 + i * 8) + " H400", C.ink, 1.6 + i * 0.8, 0.8)).join("") +
    lamp(18, 232, 70, { cone: false }) +
    man(52, 230, 1.1, { hat: "cap", coat: "short", flip: true }) +
    frame(),

  market: () =>
    rect(0, 0, 400, 240, "url(#skyg)") + circ(320, 40, 90, "url(#glow)", 0.5) +
    tower(-10, 120, 80, 100, { seed: 1, fill: C.earth, lit: 0.25 }) + tower(330, 120, 80, 110, { seed: 2, fill: C.earth, lit: 0.25, crown: "fan" }) +
    rect(0, 50, 400, 120, "url(#brick)") + rect(0, 50, 400, 120, C.ink, 0.2) + rect(0, 48, 400, 4, C.ink) +
    windows(14, 60, 12, 1, 18, 14, 33, 20, 9, { litRate: 0.35 }) +
    [0, 1, 2, 3].map((i) => rect(10 + i * 98, 100, 84, 70, C.shadow) + rect(16 + i * 98, 106, 72, 40, C.lamp, 0.5) + rect(16 + i * 98, 106, 72, 40, "url(#beam)", 0.6)).join("") +
    [["FRUIT", C.earth], ["FISH", C.bronze], ["BUTCHER", C.ox], ["DRY GOODS", C.earth]].map(([label, col], i) =>
      rect(10 + i * 98, 82, 84, 12, C.ink) + text(52 + i * 98, 90.6, label, 7, C.cream, ' letter-spacing="1.5"') + awning(10 + i * 98, 96, 84, 7, col)).join("") +
    bulbs(0, 74, 200, 70, 12, 12) + bulbs(200, 70, 400, 76, 12, 12) +
    rect(0, 166, 400, 74, "url(#cobble)") + rect(0, 166, 400, 12, C.bark) + rect(0, 166, 400, 1.6, C.tan, 0.6) +
    [[20, 150], [62, 152], [120, 150], [218, 151], [312, 150], [352, 152]].map(([x, y], i) =>
      rect(x, y, 30, 18, C.earth) + rect(x, y, 30, 2, C.tan, 0.6) +
      Array.from({ length: 6 }, (_, k) => circ(x + 4 + k * 4.4, y - 1.5, 2.6, i % 2 ? C.straw : C.ochre)).join("") +
      Array.from({ length: 5 }, (_, k) => circ(x + 6 + k * 4.4, y - 4.5, 2.6, i % 2 ? C.ochre : C.straw, 0.9)).join("")).join("") +
    truck(150, 206, 0.86, { flip: true }) +
    man(56, 210, 1.15, { hat: "cap", coat: "short", pose: "arms" }) + woman(86, 212, 1.15, { flip: true }) +
    man(250, 214, 1.2) + woman(276, 214, 1.15) + man(330, 218, 1.25, { flip: true, pose: "smoke", smoke: true }) + man(370, 212, 1.1, { hat: "cap" }) +
    frame(),

  river: () =>
    rect(0, 0, 400, 240, "url(#dusk)") + circ(110, 104, 30, "url(#moon)") + circ(110, 104, 120, "url(#glow)", 0.4) +
    farCity(112, 41, 0.6, C.umber) +
    rect(0, 110, 400, 60, "url(#wtr)") +
    g('filter="url(#blur1)"', [0, 1, 2, 3, 4, 5, 6].map((i) => rect(100 - i + rand(i) * 4, 114 + i * 7, 20 - i * 2, 1.2, C.hi, 0.55 - i * 0.06)).join("")) +
    rect(0, 110, 400, 18, "url(#fogband)", 0.7) +
    trussBridge(150, 400, 96, 22) +
    [170, 250, 330].map((x) => rect(x - 5, 100, 10, 30, C.ink)).join("") + path("M132 118 L150 92 H156 V120 Z", C.ink) +
    g('opacity=".35" transform="translate(0 232) scale(1 -1)"', trussBridge(150, 400, 96, 22)) +
    path("M0 150 Q120 140 220 150 T400 146 V240 H0 Z", C.bark) +
    path("M0 166 Q140 156 400 162 V240 H0 Z", "url(#corn)") + path("M0 166 Q140 156 400 162 V240 H0 Z", C.umber, 0.35) +
    path("M60 240 Q160 190 260 168 L276 168 Q190 200 120 240 Z", C.earth) +
    path("M28 150 V128 L44 116 L60 128 V150 Z", C.ink) + rect(36, 134, 6, 7, C.lamp) + circ(39, 137, 12, "url(#glow)") + rect(50, 112, 4, 10, C.ink) +
    [300, 340, 380].map((x) => rect(x, 120, 1.6, 48, C.ink) + rect(x - 6, 124, 13, 1.2, C.ink)).join("") +
    line("M300 125 Q320 130 340 125 Q360 130 380 125", C.ink, 0.5) +
    sedan(178, 204, 0.72, { lights: true, flip: true }) +
    man(330, 222, 1.15, { pose: "smoke", smoke: true, flip: true }) +
    frame(),

  backroom: () =>
    rect(0, 0, 400, 240, "url(#deco)") + rect(0, 0, 400, 240, "url(#wall)", 0.75) +
    g('transform="skewX(-24)" opacity=".18"', rect(300, 10, 100, 120, "url(#blinds)")) +
    rect(304, 34, 64, 70, C.ink) + rect(308, 38, 56, 62, C.umber) + path("M312 96 L330 62 L344 80 L352 70 L360 96 Z", C.bark) + circ(350, 52, 6, C.straw, 0.4) +
    rect(20, 44, 50, 70, C.ink) + rect(24, 48, 42, 62, "url(#steel)") + circ(45, 74, 9, C.ink) + circ(45, 74, 6, "url(#brass)") + rect(56, 72, 6, 2, C.straw) +
    text(45, 102, "SAFE CO.", 5, C.straw, ' opacity=".6"') +
    rect(0, 150, 400, 90, "url(#floor)") + rect(0, 150, 400, 2, C.tan, 0.5) +
    pendant(200, 64, 30, 120, 200) +
    seated(132, 178, 1.25) + seated(268, 178, 1.25, { flip: true }) +
    ell(200, 176, 104, 18, C.ink) + ell(200, 172, 100, 16, "url(#felt)") + ell(200, 172, 100, 16, "url(#pool)") +
    rect(180, 186, 6, 40, C.ink) + rect(214, 186, 6, 40, C.ink) +
    [[160, 170], [176, 166], [222, 168], [238, 172], [196, 174]].map(([x, y], i) => path("M" + x + " " + y + " l6 -1 l1.4 3.4 l-6 1 Z", C.hi, 0.9)).join("") +
    [[208, 164], [212, 165], [210, 162]].map(([x, y]) => ell(x, y, 3, 1.2, C.ox) + ell(x, y - 0.6, 3, 1.2, C.straw, 0.8)).join("") +
    rect(246, 150, 5, 18, C.ink) + rect(247.4, 144, 2.2, 6, C.ink) + rect(246, 156, 5, 5, C.straw, 0.6) +
    path("M150 160 h5 l-.6 7 h-3.8 Z", C.cream, 0.5) + path("M256 164 h5 l-.6 7 h-3.8 Z", C.cream, 0.5) +
    ell(184, 174, 5, 1.6, C.ink) + wisp(184, 172, 50, 0.5) +
    seated(200, 222, 1.7, { hat: true }) +
    man(372, 222, 1.6, { pose: "arms", flip: true }) +
    cloud(200, 92, 70, 14, 0.18) + cloud(150, 120, 40, 10, 0.12) +
    frame(),

  newsroom: () =>
    rect(0, 0, 400, 240, "url(#wall)") +
    rect(220, 24, 150, 110, C.ink) + rect(226, 30, 138, 98, "url(#night)") +
    tower(232, 128, 22, 70, { seed: 51, fill: C.shadow, lit: 0.4 }) + tower(258, 128, 30, 86, { seed: 52, fill: C.ink, lit: 0.4, spire: true, crown: "arch" }) +
    tower(296, 128, 26, 60, { seed: 53, fill: C.shadow, lit: 0.4 }) + tower(326, 128, 34, 76, { seed: 54, fill: C.ink, lit: 0.4, crown: "fan" }) +
    rect(226, 30, 138, 98, "url(#blinds)", 0.18) + line("M295 30 V128 M226 79 H364", C.ink, 3) +
    man(300, 156, 1.6, { pose: "smoke", smoke: true }) +
    circ(120, 44, 18, C.ink) + circ(120, 44, 15, C.cream) + line("M120 44 V34 M120 44 L127 47", C.ink, 1.4) +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((k) => circ(120 + Math.cos(k * 0.5236) * 12.5, 44 + Math.sin(k * 0.5236) * 12.5, 0.6, C.ink)).join("") +
    rect(20, 30, 74, 56, C.earth) + rect(22, 32, 70, 52, C.bronze) +
    [[26, 36, 22, 16], [52, 38, 18, 22], [74, 35, 14, 18], [30, 58, 26, 20], [62, 64, 24, 16]].map(([x, y, w, h]) => rect(x, y, w, h, C.cream, 0.85) + line("M" + (x + 2) + " " + (y + 4) + " h" + (w - 4) + " M" + (x + 2) + " " + (y + 7) + " h" + (w - 6), C.earth, 0.6)).join("") +
    rect(0, 150, 400, 90, C.bark) + rect(0, 150, 400, 6, C.earth) + rect(0, 150, 400, 1.4, C.straw, 0.5) +
    path("M40 150 L44 132 L150 132 L154 150 Z", C.ink) + rect(46, 118, 102, 16, C.shadow) +
    rect(52, 104, 90, 16, C.ink) + rect(60, 96, 74, 10, C.shadow) + rect(64, 86, 66, 12, C.cream) +
    line("M68 90 h56 M68 93 h44", C.earth, 0.6) + rect(54, 102, 86, 4, "url(#chrome)") +
    Array.from({ length: 4 }, (_, r) => Array.from({ length: 11 - r }, (_, k) => circ(60 + r * 3 + k * 7.6, 124 + r * 3.6 - 6, 1.6, C.cream, 0.85)).join("")).join("") +
    rect(170, 104, 3, 46, C.ink) + ell(171.5, 150, 9, 2.4, C.ink) + ell(171.5, 104, 5, 3, C.ink) + path("M164 116 Q160 124 168 124 L170 116 Z", C.ink) + line("M168 120 q10 10 8 30", C.ink, 0.6) +
    path("M186 150 L196 124 L212 124 L222 150 Z", C.ink) + line("M204 124 L210 96 L230 92", C.ink, 2) +
    path("M222 84 L246 98 L236 110 L216 94 Z", C.ink) + poly("236,104 290,150 196,150", "url(#beam)", 0.45) + circ(234, 104, 26, "url(#glow)") +
    rect(256, 140, 70, 12, C.cream) + rect(258, 132, 66, 10, C.straw) + text(291, 150, "EXTRA", 8, C.ink, ' letter-spacing="2"') +
    rect(340, 136, 12, 16, C.cream, 0.8) + ell(346, 136, 6, 1.6, C.earth) + wisp(346, 134, 30, 0.35) +
    ell(30, 148, 12, 3, C.ink) + wisp(36, 146, 40, 0.4) +
    frame(),

  pawn: () =>
    rect(0, 0, 400, 240, "url(#night)") +
    rect(0, 0, 400, 196, "url(#brick)") + rect(0, 0, 400, 196, C.ink, 0.35) +
    windows(30, 12, 6, 1, 28, 26, 60, 30, 61, { litRate: 0.4 }) +
    rect(20, 54, 360, 22, C.ink) + rect(24, 58, 352, 14, C.umber) +
    text(200, 70, "PAWN  ·  LOANS  ·  JEWELRY", 11, C.lamp, ' letter-spacing="3"') + rect(24, 58, 352, 14, "url(#glow)", 0.3) +
    rect(30, 84, 200, 104, C.ink) + rect(36, 90, 188, 92, C.lamp, 0.82) + rect(36, 90, 188, 92, "url(#beam)") +
    text(130, 108, "WE BUY · WE SELL", 8, C.earth, ' letter-spacing="2" opacity=".8"') +
    rect(36, 160, 188, 4, C.earth) + rect(36, 140, 188, 3, C.earth) +
    path("M54 160 Q46 140 56 130 Q50 118 60 116 Q70 118 64 130 Q74 140 66 160 Z", C.umber) + rect(58, 92, 4, 26, C.umber) +
    circ(96, 128, 10, C.umber) + circ(96, 128, 7, C.cream) + line("M96 128 V122 M96 128 L100 130", C.umber, 1) + rect(88, 136, 16, 4, C.umber) +
    path("M120 160 L124 146 L156 146 L160 160 Z", C.umber) + rect(126, 148, 12, 8, C.straw, 0.7) + circ(146, 152, 3, C.straw, 0.7) +
    path("M176 138 L180 128 Q192 118 206 124 L212 126 L210 134 L192 134 L188 140 Z", C.umber) +
    [0, 1, 2, 3, 4].map((k) => circ(180 + k * 8, 152, 3, "none", 1, ' stroke="' + C.umber + '" stroke-width="1"')).join("") +
    line("M36 90 L80 182 M140 90 L190 182", C.hi, 0.6, 0.25) +
    rect(250, 84, 60, 112, C.ink) + rect(256, 90, 48, 60, C.lamp, 0.65) + rect(256, 152, 48, 40, C.shadow) + circ(298, 160, 1.6, C.straw) +
    text(280, 124, "OPEN", 9, C.ink, ' letter-spacing="1.5" opacity=".8"') +
    rect(318, 84, 56, 104, C.ink) + rect(322, 88, 48, 96, C.shadow) + windows(326, 92, 2, 3, 18, 24, 22, 30, 71, { litRate: 0.5 }) +
    line("M340 12 V30 H360", C.ink, 1.8) + line("M360 30 V36 M352 30 L346 40 M368 30 L374 40", C.ink, 0.8) +
    circ(360, 42, 6, "url(#brass)") + circ(346, 46, 6, "url(#brass)") + circ(374, 46, 6, "url(#brass)") + circ(360, 44, 20, "url(#glow)", 0.5) +
    rect(0, 188, 400, 8, C.earth) + rect(0, 188, 400, 1.4, C.tan, 0.6) +
    rect(0, 196, 400, 44, "url(#wet)") +
    reflections([[130, 120, 30], [280, 40, 30], [200, 280, 6]], 198, 0.3) +
    lamp(232, 196, 76) +
    man(204, 210, 1.15, { flip: true }) +
    sedan(270, 236, 1.05, { flip: true }) +
    rain(220, 13, { o: 0.28 }) + frame(),

  street: () =>
    rect(0, 0, 400, 240, "url(#dusk)") +
    poly("90,240 160,0 190,0 120,240", "url(#beamup)", 0.5) + poly("300,240 250,0 278,0 330,240", "url(#beamup)", 0.4) +
    farCity(120, 61, 0.6, C.umber) +
    tower(0, 196, 80, 150, { seed: 71, fill: C.shadow, lit: 0.45, crown: "arch" }) +
    tower(320, 196, 84, 170, { seed: 72, fill: C.ink, lit: 0.45, spire: true }) +
    rect(110, 70, 180, 126, C.bark) + rect(110, 70, 180, 126, "url(#deco)", 0.35) +
    path("M110 70 L130 52 H270 L290 70 Z", C.shadow) + windows(124, 80, 8, 2, 12, 14, 20, 20, 81, { litRate: 0.55 }) +
    marquee(120, 124, 160, 34, "THE PALACE", "TONIGHT · CITY OF SHADOWS") +
    rect(150, 162, 100, 34, C.lamp, 0.7) + line("M175 162 V196 M200 162 V196 M225 162 V196", C.ink, 1) +
    line("M0 104 H400 M0 108 H400", C.ink, 0.6, 0.8) +
    rect(0, 196, 400, 44, "url(#wet)") + rect(0, 196, 400, 1.6, C.tan, 0.6) +
    reflections([[200, 160, 24], [60, 6, 30], [356, 6, 30]], 198, 0.3) +
    lamp(80, 206, 82) + lamp(352, 206, 82) +
    sedan(14, 238, 0.92) + sedan(300, 238, 0.86, { flip: true, lights: true }) +
    man(132, 226, 0.95) + woman(150, 228, 0.92, { flip: true }) + man(170, 225, 0.92, { pose: "smoke", smoke: true }) +
    woman(222, 226, 0.9) + man(240, 228, 0.96, { flip: true }) + man(264, 225, 0.9, { pose: "arms" }) +
    frame(),

  bank: () =>
    rect(0, 0, 400, 240, C.bark) + rect(0, 0, 400, 240, "url(#wall)", 0.6) +
    rect(0, 0, 400, 22, C.ink) + rect(0, 18, 400, 4, "url(#brass)") +
    [40, 120, 200, 280, 360].map((x) => poly((x - 26) + ",22 " + (x + 26) + ",22 " + x + ",40", C.shadow) + line("M" + x + " 22 V40", C.straw, 0.6, 0.6)).join("") +
    poly("120,0 280,0 250,22 150,22", C.shadow) +
    [0, 1, 2, 3, 4, 5, 6].map((k) => line("M200 22 L" + (130 + k * 23) + " 0", C.straw, 0.5, 0.5)).join("") +
    line("M200 22 V40", C.ink, 0.8) + path("M186 40 H214 L208 52 H192 Z", C.ink) + path("M188 52 H212 L200 60 Z", C.lamp) + circ(200, 52, 30, "url(#glow)", 0.9) +
    column(30, 40, 22, 156) + column(100, 40, 22, 156) + column(278, 40, 22, 156) + column(348, 40, 22, 156) +
    rect(132, 44, 136, 152, C.ink) + rect(136, 48, 128, 148, C.shadow) +
    circ(200, 122, 60, "url(#steel)") + circ(200, 122, 60, "none", 1, ' stroke="' + C.ink + '" stroke-width="3"') +
    circ(200, 122, 50, C.umber) + circ(200, 122, 50, "none", 0.6, ' stroke="' + C.straw + '" stroke-width=".8"') +
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15].map((k) => circ(200 + Math.cos(k * 0.3927) * 55, 122 + Math.sin(k * 0.3927) * 55, 2, "url(#brass)")).join("") +
    circ(200, 122, 22, "url(#brass)") + circ(200, 122, 16, C.umber) + circ(200, 122, 5, "url(#brass)") +
    [0, 1, 2, 3, 4, 5].map((k) => line("M" + n(200 + Math.cos(k * 1.047) * 6) + " " + n(122 + Math.sin(k * 1.047) * 6) + " L" + n(200 + Math.cos(k * 1.047) * 36) + " " + n(122 + Math.sin(k * 1.047) * 36), C.straw, 3) + circ(200 + Math.cos(k * 1.047) * 36, 122 + Math.sin(k * 1.047) * 36, 3, "url(#brass)")).join("") +
    rect(254, 112, 18, 30, C.ink) + rect(257, 116, 12, 22, "url(#brass)") +
    text(200, 60, "MARROW BAY SAVINGS", 7, C.straw, ' letter-spacing="2"') +
    rect(0, 196, 400, 44, C.shadow) +
    Array.from({ length: 6 }, (_, r) => Array.from({ length: 22 }, (_, k) => (k + r) % 2 ? "" : poly(n(200 + (k - 11) * (18 + r * 4)) + "," + (196 + r * 7.4) + " " + n(200 + (k - 10) * (18 + r * 4)) + "," + (196 + r * 7.4) + " " + n(200 + (k - 10) * (18 + (r + 1) * 4)) + "," + (196 + (r + 1) * 7.4) + " " + n(200 + (k - 11) * (18 + (r + 1) * 4)) + "," + (196 + (r + 1) * 7.4), C.straw, 0.35)).join("")).join("") +
    ell(200, 206, 120, 12, "url(#pool)") +
    man(78, 222, 1.35, { pose: "arms" }) + man(326, 224, 1.4, { flip: true, pose: "smoke", smoke: true }) +
    frame(),
};

const SCENE_ALT = {
  docks: "The Docks at night, a freighter in the fog, a crane and a sedan waiting on the pier",
  yards: "The Stockyards at dusk, smoke over the packing house, cattle in the pens and a truck",
  quarter: "A rain-slick street in the Old Quarter, fire escapes, a cafe sign and a man under a lamp",
  rail: "The Rail Yards at night, a steam locomotive pulling freight under a signal gantry",
  market: "Market Row under striped awnings, crates of produce and shoppers in hats",
  river: "Riverside Flats at dusk, a steel bridge over the river and cornfields",
  backroom: "A smoky back room, men in fedoras around a card table under one lamp",
  newsroom: "The wire office at night, a typewriter, a candlestick telephone and a city window",
  pawn: "A pawnshop front on a rainy night, three brass balls over a lit window of goods",
  street: "Main Street at dusk, a theatre marquee, searchlights and a crowd in hats",
  bank: "The marble hall of Marrow Bay Savings, a round vault door between columns",
};

const SCENE_CAP = {
  docks: "The Docks, 1931",
  yards: "Stockyards, 1930",
  quarter: "Old Quarter, 1932",
  rail: "Rail Yards, 1931",
  market: "Market Row, 1933",
  river: "Riverside Flats, 1930",
  backroom: "The Back Room, 1932",
  newsroom: "The Wire Office, 1931",
  pawn: "Pawn & Loan, 1930",
  street: "Main Street, 1932",
  bank: "Marrow Bay Savings, 1931",
};

const sceneSvg = (id) =>
  '<svg viewBox="0 0 400 240" preserveAspectRatio="xMidYMid slice" role="img" aria-label="' +
  SCENE_ALT[id] +
  '">' +
  SCENE[id]() +
  "</svg>";

export { sceneSvg, SCENE_CAP, SCENE_ALT };
