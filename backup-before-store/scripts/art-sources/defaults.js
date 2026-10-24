// Deterministic default portraits and family crests, drawn in a 120x140 space and rendered by the server.
import { C, rect, circ, ell, path, line, poly, g } from "./kit.js";

const seedHash = (seed) => {
  let hashValue = 7;
  for (const character of String(seed || ""))
    hashValue = (hashValue * 31 + character.charCodeAt(0)) >>> 0;
  return hashValue;
};

const PORTRAIT_DEFS =
  "<defs>" +
  '<radialGradient id="pbg" cx=".62" cy=".38" r=".8"><stop offset="0" stop-color="#B08A45"/><stop offset=".55" stop-color="#4A3517"/><stop offset="1" stop-color="#140D05"/></radialGradient>' +
  '<linearGradient id="pface" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#E9D39A"/><stop offset=".55" stop-color="#C9AA66"/><stop offset="1" stop-color="#5E4520"/></linearGradient>' +
  '<linearGradient id="psuit" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A3517"/><stop offset=".5" stop-color="#1E1509"/><stop offset="1" stop-color="#0E0904"/></linearGradient>' +
  '<pattern id="ppin" width="4" height="10" patternUnits="userSpaceOnUse"><path d="M2 0V10" stroke="#8A6A34" stroke-width=".35" opacity=".55"/></pattern>' +
  "</defs>";

function defaultPortrait(seed) {
  const hashValue = seedHash(seed),
    pick = (count, offset) => (hashValue >>> (offset || 0)) % count,
    hat = pick(4, 5),
    tie = [C.ox, C.ochre, C.bronze, C.cream][pick(4, 8)],
    pinstripe = pick(2, 11),
    whiskers = pick(4, 13),
    cigarette = pick(3, 16) === 0,
    square = pick(2, 18),
    jaw = [19, 20, 21][pick(3, 20)];
  let s = PORTRAIT_DEFS + rect(0, 0, 120, 140, "url(#pbg)") + circ(78, 46, 40, C.lamp, 0.12);
  // Shoulders, lapels, shirt and tie
  s += path("M4 140 Q8 104 42 96 L78 96 Q112 104 116 140 Z", "url(#psuit)");
  if (pinstripe) s += path("M4 140 Q8 104 42 96 L78 96 Q112 104 116 140 Z", "url(#ppin)");
  s += poly("46,96 74,96 60,128", C.cream) + poly("46,96 60,110 60,128", C.straw, 0.6);
  s += poly("56,102 64,102 66.5,124 60,132 53.5,124", tie) + poly("56,102 64,102 62.5,107 57.5,107", C.ink, 0.35);
  s += path("M42 96 L60 128 L50 132 L36 104 Z", C.ink) + path("M78 96 L60 128 L70 132 L84 104 Z", C.shadow);
  s += line("M78 96 L60 128 M84 104 L70 132", C.tan, 0.7, 0.6) + line("M108 120 Q112 128 114 140", C.tan, 0.8, 0.45);
  if (square) s += path("M88 116 l5 -4 l2 4 l-7 2 Z", C.cream, 0.9);
  // Neck, ears and face with hard light from the right
  s += rect(51, 80, 18, 20, "url(#pface)") + path("M51 92 Q60 98 69 92 V98 H51 Z", C.bronze, 0.6);
  s += ell(40.5, 66, 3.6, 6, C.bronze) + ell(79.5, 66, 3.6, 6, C.straw);
  s += ell(60, 64, jaw, 24, "url(#pface)");
  s += path("M41 64 Q42 86 60 88 Q50 80 50 64 Q50 50 58 42 Q42 46 41 64 Z", C.ink, 0.35);
  s += path("M47 59 Q52 56 56 58.5 M64 58.5 Q68 56 73 59", "none", 1, ' stroke="' + C.ink + '" stroke-width="1.6" stroke-linecap="round"');
  s += ell(52, 63, 2.6, 1.3, C.ink) + ell(68, 63, 2.6, 1.3, C.ink) + circ(68.6, 62.8, 0.5, C.hi);
  s += path("M60 62 L57 74 Q59 76 62 75", "none", 1, ' stroke="' + C.bronze + '" stroke-width="1.1"');
  s += path("M53 81 Q60 83 67 81", "none", 1, ' stroke="' + C.earth + '" stroke-width="1.3" stroke-linecap="round"');
  if (whiskers === 1) s += path("M52 78 Q60 75 68 78 Q60 79.5 52 78 Z", C.ink);
  else if (whiskers === 2) s += path("M55 78.2 Q60 76.8 65 78.2", "none", 1, ' stroke="' + C.ink + '" stroke-width="1"');
  else if (whiskers === 3) s += path("M42 70 Q44 88 60 89 Q76 88 78 70 Q74 84 60 84 Q46 84 42 70 Z", C.earth, 0.45);
  if (cigarette) s += line("M64 82 L79 86", C.cream, 2.2) + circ(79.6, 86.2, 1.3, C.hi) + circ(80, 86.4, 4, C.lamp, 0.35);
  // Hats and hair
  if (hat === 0)
    s += path("M24 52 Q60 40 96 52 L94 58 Q60 50 26 58 Z", C.ink) +
      path("M38 52 Q38 24 60 23 Q82 24 82 52 Z", C.shadow) + path("M52 26 Q60 31 68 26", "none", 1, ' stroke="' + C.ink + '" stroke-width="1.4"') +
      rect(38, 44, 44, 6, C.ink) + rect(38, 44, 44, 1, C.tan, 0.6) + path("M74 26 Q82 32 82 52", "none", 0.6, ' stroke="' + C.tan + '" stroke-width=".9"') +
      path("M38 56 Q60 50 82 56 L82 62 Q60 54 38 62 Z", C.ink, 0.45);
  else if (hat === 1)
    s += path("M28 52 Q60 46 92 52 Q94 56 90 57 Q60 51 30 57 Q26 56 28 52 Z", C.ink) +
      path("M40 52 Q40 30 60 29 Q80 30 80 52 Z", C.shadow) + rect(40, 45, 40, 5, C.ink) + line("M50 30 Q60 34 70 30", C.ink, 1.2) +
      path("M40 56 Q60 51 80 56 V61 Q60 55 40 61 Z", C.ink, 0.4);
  else if (hat === 2)
    s += path("M34 55 Q31 37 60 34 Q89 37 86 55 Q60 49 34 55 Z", C.earth) + circ(60, 35, 1.6, C.ink) +
      path("M40 55 Q60 49 80 55 Q78 60 60 60 Q42 60 40 55 Z", C.ink) +
      line("M40 44 Q60 38 80 44 M60 35 V50", C.ink, 0.7, 0.5) + line("M74 38 Q86 42 86 54", C.tan, 0.7, 0.55);
  else
    s += path("M39 62 Q37 38 60 36 Q83 38 81 62 Q78 48 66 46 Q54 47 46 52 Q42 56 39 62 Z", C.ink) +
      line("M48 44 Q60 40 74 44 M46 48 Q58 43 76 47", C.tan, 0.7, 0.55);
  s += rect(0, 0, 120, 140, "url(#pbg)", 0.12);
  return s;
}

function defaultCrest(seed) {
  const hashValue = seedHash(seed),
    pick = (count, offset) => (hashValue >>> (offset || 0)) % count,
    field = [C.earth, C.ox, C.bronze][pick(3)],
    shape = pick(3, 3),
    emblem = pick(4, 6),
    division = pick(3, 9),
    laurel = pick(2, 12);
  let s = rect(0, 0, 120, 140, C.cream) + circ(60, 64, 60, C.straw, 0.5);
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    s += line("M60 64 L" + (60 + Math.cos(a) * 70).toFixed(1) + " " + (64 + Math.sin(a) * 70).toFixed(1), C.tan, k % 2 ? 0.6 : 1.4, 0.35);
  }
  if (laurel)
    for (const side of [-1, 1])
      for (let k = 0; k < 7; k++) {
        const y = 108 - k * 11, x = 60 + side * (44 - Math.abs(k - 3) * 1.6);
        s += g('transform="translate(' + x.toFixed(1) + " " + y + ") rotate(" + side * (30 + k * 6) + ')"', ell(0, 0, 3, 7, C.bronze));
      }
  const outline = [
    "M18 16 H102 V70 Q102 112 60 130 Q18 112 18 70 Z",
    "M18 16 H44 L48 10 H72 L76 16 H102 V84 L82 112 L60 130 L38 112 L18 84 Z",
    "M60 12 A54 54 0 1 1 59.9 12 Z",
  ][shape];
  const inner = [
    "M25 23 H95 V70 Q95 106 60 122 Q25 106 25 70 Z",
    "M25 23 H47 L50 17 H70 L73 23 H95 V82 L77 107 L60 122 L43 107 L25 82 Z",
    "M60 20 A46 46 0 1 1 59.9 20 Z",
  ][shape];
  s += path(outline, C.ink) + path(outline, "none", 0.7, ' stroke="' + C.straw + '" stroke-width="1"');
  s += '<defs><clipPath id="field"><path d="' + inner + '"/></clipPath></defs>' + path(inner, field);
  const parts = [rect(0, 0, 60, 140, C.ink, 0.28), rect(0, 0, 120, 44, C.ink, 0.3), poly("0,60 60,98 120,60 120,74 60,112 0,74", C.ink, 0.28)][division];
  let flutes = "";
  for (let k = 0; k < 9; k++) flutes += line("M" + (24 + k * 9) + " 10 V40", C.straw, 0.8, 0.3);
  s += g('clip-path="url(#field)"', parts + flutes);
  if (emblem === 0) {
    let star = "";
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 8 : 20;
      star += (60 + Math.cos(a) * r).toFixed(1) + "," + (72 + Math.sin(a) * r).toFixed(1) + " ";
    }
    s += poly(star.trim(), C.cream) + poly(star.trim(), "none", 1, ' stroke="' + C.ink + '" stroke-width=".8"');
  } else if (emblem === 1) {
    s += circ(60, 72, 13, C.cream) + [0, 1, 2, 3, 4].map((k) => circ(60 + Math.cos(k * 1.2566) * 7, 72 + Math.sin(k * 1.2566) * 7, 6, C.straw)).join("") +
      circ(60, 72, 5, C.ox) + path("M60 85 Q56 98 60 108", "none", 1, ' stroke="' + C.cream + '" stroke-width="2"') + ell(54, 96, 5, 2.4, C.cream);
  } else if (emblem === 2) {
    s += path("M40 98 L78 50 L82 54 L44 102 Z", C.cream) + path("M80 98 L42 50 L38 54 L76 102 Z", C.cream) +
      rect(38, 96, 10, 4, C.ink) + rect(72, 96, 10, 4, C.ink) + circ(60, 74, 6, C.straw);
  } else {
    s += poly("60,50 80,72 60,96 40,72", C.cream) + poly("60,56 74,72 60,90 46,72", C.straw) + line("M46 72 H74 M60 56 V90", C.ink, 0.8, 0.6);
  }
  s += path("M14 112 L28 106 H92 L106 112 L98 118 L106 124 H90 L86 118 H34 L30 124 H14 L22 118 Z", C.cream) +
    path("M14 112 L28 106 H92 L106 112 L98 118 L106 124 H90 L86 118 H34 L30 124 H14 L22 118 Z", "none", 1, ' stroke="' + C.ink + '" stroke-width="1"') +
    line("M36 112 H84", C.bronze, 1.2, 0.8);
  return s;
}

export { defaultCrest, defaultPortrait };
