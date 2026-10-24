// The Marrow Bay skyline banner: deco towers at dusk, searchlights, the elevated line and a sedan on the river drive.
import { C, rect, circ, ell, line, path, poly, g, rand, tower, sedan, man, lamp, cloud, reflections } from "./kit.js";

function heroSvg() {
  let s = rect(0, 0, 1000, 230, "url(#dusk)");
  s += circ(780, 70, 22, "url(#moon)") + circ(780, 70, 110, "url(#glow)", 0.4);
  s += poly("150,230 300,0 340,0 210,230", "url(#beamup)", 0.45) + poly("640,230 560,0 600,0 700,230", "url(#beamup)", 0.4) +
    poly("880,230 940,0 975,0 920,230", "url(#beamup)", 0.3);
  s += cloud(420, 40, 120, 10, 0.25, C.straw) + cloud(700, 24, 90, 8, 0.2, C.straw);
  // Far range
  s += g('opacity=".5"', Array.from({ length: 30 }, (_, i) =>
    tower(i * 34 - 10, 175, 20 + rand(i + 4) * 16, 20 + rand(i * 2.1) * 34, { seed: 200 + i, fill: C.bronze, tiers: 1, lit: 0.12, rim: C.straw })).join(""));
  // Mid range: the deco towers
  const towers = [
    [10, 46, 92, 0, "step"], [64, 38, 120, 1, "fan"], [110, 54, 80, 0, "step"], [176, 40, 150, 1, "arch"],
    [226, 58, 100, 0, "step"], [296, 44, 176, 1, "step"], [350, 62, 112, 0, "fan"], [424, 48, 196, 1, "arch"],
    [484, 66, 124, 0, "step"], [562, 46, 164, 1, "step"], [620, 58, 104, 0, "fan"], [690, 44, 140, 1, "arch"],
    [746, 64, 96, 0, "step"], [822, 46, 158, 1, "fan"], [880, 56, 110, 0, "step"], [946, 50, 132, 1, "arch"],
  ];
  towers.forEach(([x, w, h, sp, crown], i) => {
    s += tower(x, 190, w * 0.85, h * 0.62, { seed: 300 + i * 7, fill: i % 2 ? C.shadow : C.ink, tiers: 2 + (i % 2), spire: !!sp, crown, lit: 0.4, rim: C.ochre });
  });
  // Elevated line across the city
  s += rect(0, 150, 1000, 5, C.ink) + rect(0, 148, 1000, 1.2, C.tan, 0.6);
  for (let x = 10; x < 1000; x += 60) s += rect(x, 155, 4, 40, C.ink) + line("M" + x + " 158 L" + (x + 30) + " 155 L" + (x + 64) + " 158", C.ink, 0.8);
  s += g("", [0, 1, 2, 3].map((k) => {
    const x = 520 + k * 46;
    return rect(x, 130, 44, 18, C.ink) + rect(x + 1, 128, 42, 3, C.shadow) +
      [0, 1, 2, 3, 4].map((w) => rect(x + 4 + w * 8, 134, 5, 6, C.lamp, 0.9)).join("") + circ(x + 10, 148, 2, C.ink) + circ(x + 34, 148, 2, C.ink);
  }).join("")) + circ(706, 140, 3, C.hi) + poly("706,140 790,128 790,152", "url(#beamx)", 0.4);
  // River drive and water
  s += rect(0, 190, 1000, 12, C.ink) + rect(0, 190, 1000, 1.4, C.tan, 0.6);
  s += rect(0, 202, 1000, 28, "url(#wtr)");
  s += reflections(Array.from({ length: 24 }, (_, i) => [20 + i * 42 + rand(i) * 20, 4 + rand(i * 3) * 6, 10 + rand(i * 5) * 16]), 203, 0.3);
  s += lamp(90, 190, 56) + lamp(300, 190, 56) + lamp(700, 190, 56) + lamp(910, 190, 56);
  s += sedan(400, 190, 0.62, { lights: true }) + sedan(800, 190, 0.58, { flip: true });
  s += man(330, 190, 0.7, { pose: "smoke", smoke: true }) + man(345, 190, 0.7, { flip: true });
  s += rect(0, 0, 1000, 230, "url(#vignette)", 0.6);
  return (
    '<svg viewBox="0 0 1000 230" preserveAspectRatio="xMidYMax slice" role="img" aria-label="The Marrow Bay skyline at dusk, searchlights, the elevated line and a sedan on the river drive">' +
    s +
    "</svg>"
  );
}

export { heroSvg };
