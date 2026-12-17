// Hand-drawn Staunton paths, in shared artwork coordinates: x=0 center;
// y=257 foot. Only the gradient palette changes between armies.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const palettes = {
  white:  { ink: "#332d27", seam: "#777065", light: "#fffaf0", mid: "#eee6d6", shade: "#c4b9a7", deep: "#a29482", shine: "#fffef4", shadow: "#827361" },
  black:  { ink: "#1c1b1a", seam: "#252423", light: "#76736f", mid: "#514f4c", shade: "#383634", deep: "#272625", shine: "#a7a29a", shadow: "#141413" },
  red:    { ink: "#381a20", seam: "#6e3035", light: "#f5a49c", mid: "#d07670", shade: "#a0484b", deep: "#702c36", shine: "#ffe2cc", shadow: "#5a2634" },
  blue:   { ink: "#17263a", seam: "#325579", light: "#9cc7ed", mid: "#70a0cf", shade: "#426e9f", deep: "#2b4b74", shine: "#daf3ff", shadow: "#263d61" },
  yellow: { ink: "#3d2b16", seam: "#82612e", light: "#ffe8a1", mid: "#e9c16e", shade: "#b48a41", deep: "#87612c", shine: "#fff4c3", shadow: "#654a26" },
  green:  { ink: "#1d3024", seam: "#3c6348", light: "#aadcaa", mid: "#79b68b", shade: "#4c8564", deep: "#335c49", shine: "#def4cf", shadow: "#2a4e3b" },
  gray:   { ink: "#292a2c", seam: "#595b5d", light: "#c5c6c8", mid: "#9da0a3", shade: "#76797e", deep: "#595d61", shine: "#eeeff1", shadow: "#464b50" },
};
const stems = {
  k: { width: 1,    stem: 138, head: 124, collar: 131, radius: 39, shoulder: 200, core: 24 },
  q: { width: .984, stem: 138, head: 124, collar: 131, radius: 38, shoulder: 200, core: 24 },
  b: { width: .946, stem: 149, head: 136, collar: 144, radius: 37, shoulder: 201, core: 23 },
  n: { width: .996, shoulder: 201 },
  r: { width: .949, stem: 143, head: 128, collar: 136, radius: 38, shoulder: 201, core: 26 },
  p: { width: .854, stem: 163, head: 152, collar: 158, radius: 32, shoulder: 206, core: 20 },
};
const path = (d, fill, extra = "") => `<path d="${d}" fill="${fill}"${extra ? " " + extra : ""}/>`;
const detail = (d, s, w, o = 1) => path(d, "none", `stroke="${s}" stroke-width="${w}" opacity="${o}"`);
const url = id => `url(#${id})`;
const h = url("head");
const ball = (cx, cy, r) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${url("ball")}"/>`;

function gradients(p) {
  const stop = (offset, color, opacity) => `<stop offset="${offset}" stop-color="${color}"${opacity == null ? "" : ` stop-opacity="${opacity}"`}/>`;
  const linear = (id, x1, y1, x2, y2, stops) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(s => stop(...s)).join("")}</linearGradient>`;
  const radial = (id, cx, cy, r, stops) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(s => stop(...s)).join("")}</radialGradient>`;
  return `<defs>
${radial("head", ".36", ".18", ".78", [[0,p.light],[.48,p.mid],[.84,p.shade],[1,p.deep]])}
${radial("horse", ".39", ".33", ".79", [[0,p.light],[.58,p.mid],[.89,p.shade],[1,p.deep]])}
${radial("ball", ".34", ".28", ".76", [[0,p.light],[.52,p.mid],[.88,p.shade],[1,p.deep]])}
${linear("stem", 0, ".3", 1, ".5", [[0,p.shade],[.19,p.light],[.43,p.mid],[.73,p.shade],[1,p.deep]])}
${linear("rim", ".34", 0, ".55", 1, [[0,p.shade],[.28,p.light],[.59,p.mid],[1,p.deep]])}
${linear("foot", ".31", 0, ".44", 1, [[0,p.shade],[.27,p.mid],[.57,p.light],[.82,p.mid],[1,p.shade]])}
${linear("sole", 0, 0, 0, 1, [[0,p.deep],[.2,p.shade],[.48,p.light],[.74,p.mid],[1,p.shade]])}
${linear("shade", 0, 0, 0, 1, [[0,p.shadow,.48],[.9,p.shadow,0]])}
${linear("glint", ".15", 0, ".68", 1, [[0,p.shine,.48],[1,p.shine,0]])}
</defs>`;
}

function head(piece, p) {
  switch (piece) {
  case "k": return [
    path("M-12 64 C-11 57-8 53-7 47 C-12 46-16 50-21 49 C-25 48-25 43-25 39 C-25 34-24 29-20 30 L-8 33 C-7 30-9 26-10 22 C-12 16-8 14 0 14 C8 14 12 16 10 22 C9 26 7 30 8 33 L20 30 C24 29 25 34 25 39 C25 43 25 48 21 49 C16 50 12 46 7 47 C8 53 11 57 12 64Z", h),
    detail("M-19 37 C-14 36-10 39-5 38 M-5 20 Q0 17 5 20", p.shine, 2, .25),
    path("M-31 125 C-35 117-47 102-49 87 C-52 76-41 70-28 67 C-13 63 13 63 28 67 C41 70 52 76 49 87 C47 102 35 117 31 125Z", h),
    path("M-39 77 C-23 68 23 68 39 77 C39 80 27 82 1 82 C-24 82-39 80-39 77Z", url("glint"), 'stroke="none"'),
  ].join("");
  case "q": return [
    path("M-30 126 C-34 113-42 95-45 82 C-38 83-27 91-20 89 C-13 87-8 72-4 65 L4 65 C8 72 13 87 20 89 C27 91 38 83 45 82 C42 95 34 113 30 126Z", h),
    path("M-35 91 C-25 97-18 97-13 91 C-9 87-6 80-3 73 C-4 96-13 110-25 117 C-29 108-33 100-35 91Z", url("glint"), 'stroke="none"'),
    ball(-41,80,10.5), ball(0,61,11.5), ball(41,80,10.5),
  ].join("");
  case "b": return [
    path("M-21 139 C-36 130-41 117-37 102 C-34 88-23 75-11 68 C-4 64 3 62 9 67 L15 71 C12 84 6 96-3 108 C-8 113-6 117 0 114 C12 107 21 90 23 77 C34 86 40 101 38 114 C36 125 30 134 21 139Z", h),
    path("M-31 106 C-27 89-15 75 1 70 C-12 83-18 101-20 118 C-22 124-25 126-26 124 C-30 120-32 114-31 106Z", url("glint"), 'stroke="none"'),
    ball(0,55,13),
  ].join("");
  case "r": return [
    path("M-30 128 C-41 127-46 122-47 113 L-49 87 C-49 82-47 80-42 80 H-29 Q-24 80-24 85 V98 H-12 V85 Q-12 80-7 80 H7 Q12 80 12 85 V98 H24 V85 Q24 80 29 80 H42 C47 80 49 82 49 87 L47 113 C46 122 41 127 30 128Z", h),
    detail("M-43 86 H-31 V98 Q-31 103-26 103 H-11 Q-6 103-6 98 V86 H6 M16 103 H24 Q29 103 29 98 V87 H42", p.shine, 2.6, .34),
    path("M-44 111 Q0 118 44 111 Q42 122 29 124 H-29 Q-41 122-44 111Z", url("shade"), 'stroke="none"'),
  ].join("");
  case "p": return [
    ball(0,126,31),
    path("M-23 116 Q-19 105-9 104 Q-2 103-4 108 Q-11 113-15 120 Q-20 124-23 116Z", url("glint"), 'stroke="none"'),
  ].join("");
  }
}

function shaft(s) {
  const { stem:t, core:w, shoulder:b } = s;
  return [
    path(`M${-w} ${t-2} H${w} C${w} ${t+18} ${w+2} ${b-14} ${42*s.width} ${b+4} Q0 ${b+12} ${-42*s.width} ${b+4} C${-w-2} ${b-14} ${-w} ${t+18} ${-w} ${t-2}Z`, url("stem")),
    path(`M${-w+5} ${t+3} Q${-w+12} ${t-1} ${-w+19} ${t+3} C${-w+19} ${(t+b)/2} ${-w+12} ${b-8} ${-w+11} ${b} H${-w-8} C${-w+1} ${b-20} ${-w+4} ${t+24} ${-w+5} ${t+3}Z`, url("glint"), 'stroke="none"'),
    path(`M${-w+2} ${t} H${w-2} V${t+17} Q0 ${t+9} ${-w+2} ${t+17}Z`, url("shade"), 'stroke="none"'),
  ].join("");
}

function knight(p) {
  return [
    path("M-45 207 C-45 195-39 181-46 169 C-60 148-66 132-61 109 C-56 87-41 69-20 61 C-9 57-1 59 5 63 L6 80 C-15 95-23 119-20 146 C-19 167-11 184-20 205Z", url("stem")),
    detail("M-39 74 L-28 84 M-49 84 L-38 94 M-55 96 L-44 104 M-59 110 L-46 115 M-61 124 L-48 124 M-59 137 L-47 134 M-54 151 L-42 146 M-48 162 L-36 156 M-42 174 L-30 169 M-42 188 L-29 184", p.seam, 2.65, .85),
    path("M-22 75 C-16 64-7 54 4 51 C7 50 8 52 8 55 L7 76Z", url("head")),
    path("M-40 206 C-25 186-36 166-42 148 C-54 117-47 94-26 80 C-14 72-3 69 9 71 C20 72 25 80 39 84 L54 87 C60 88 63 92 63 99 L63 111 C63 117 59 120 53 122 C48 124 44 120 38 119 C31 116 26 117 21 121 C15 125 9 126 2 123 C10 135 25 146 34 162 C42 176 44 189 41 205 Q6 214-40 206Z", url("horse")),
    path("M-38 145 C-47 117-42 95-24 84 C-16 79-6 76 4 76 C-17 85-29 102-28 125 C-29 154-12 173-13 200 H-30 C-26 179-32 161-38 145Z", url("glint"), 'stroke="none"'),
    path("M-12 110 C-1 120 7 120 16 119 C20 119 25 117 32 116 C21 127 7 130 2 125 L12 140 C2 134-9 125-12 110Z", url("shade"), 'stroke="none"'),
    path("M7 87 C13 82 18 84 23 88 C19 92 13 92 7 87Z", p.seam, 'stroke="none"'),
    detail("M43 112 Q50 109 55 113", p.seam, 2.5, .8),
  ].join("");
}

function base(s, p) {
  const offset = s.shoulder - 200;
  return `<g transform="scale(${s.width} 1)">
${path("M-55 242 Q-63 243-63 250 Q-63 255-56 256 C-29 258 29 258 56 256 Q63 255 63 250 Q63 243 55 242Z", url("sole"))}
${path(`M-41 ${207+offset} H41 C43 ${213+offset} 50 220 56 224 C61 227 63 231 63 235 C63 241 59 243 53 244 C27 246-27 246-53 244 C-59 243-63 241-63 235 C-63 231-61 227-56 224 C-50 220-43 ${213+offset}-41 ${207+offset}Z`, url("foot"))}
${path(`M-39 ${204+offset} C-23 ${206+offset} 23 ${206+offset} 39 ${204+offset} C44 ${201+offset} 48 ${202+offset} 48 ${207+offset} C47 ${212+offset} 44 ${214+offset} 39 ${215+offset} C19 ${218+offset}-19 ${218+offset}-39 ${215+offset} C-45 ${214+offset}-48 ${211+offset}-48 ${207+offset} C-48 ${202+offset}-44 ${201+offset}-39 ${204+offset}Z`, url("rim"))}
${detail("M-48 232 Q-19 237 30 234", p.shine, 2.2, .21)}
${detail("M-53 249 Q0 252 47 249", p.shine, 1.7, .21)}
</g>`;
}

function collar(s, p) {
  const r=s.radius, t=s.collar;
  return path(`M${-r+8} ${t-7} Q0 ${t-9} ${r-8} ${t-7} Q${r} ${t-7} ${r} ${t} Q${r} ${t+8} ${r-8} ${t+8} Q0 ${t+9} ${-r+8} ${t+8} Q${-r} ${t+8} ${-r} ${t} Q${-r} ${t-7} ${-r+8} ${t-7}Z`, url("rim")) +
    detail(`M${-r+9} ${t-1} Q${-r*.15} ${t-5} ${r-10} ${t-2}`, p.shine, 2.1, .25);
}

function artwork(piece, p, transform) {
  const s = stems[piece];
  return `<g transform="${transform}" stroke="${p.ink}" stroke-width="4.25" stroke-linecap="round" stroke-linejoin="round">
${piece === "n" ? knight(p) : shaft(s) + head(piece, p)}
${base(s, p)}
${piece === "n" ? "" : collar(s, p)}
</g>`;
}
function svg(viewBox, body, p) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}">
${gradients(p)}
${body}
</svg>
`;
}

const root = new URL("../", import.meta.url);
const check = process.argv.includes("--check");
async function output(file, content) {
  const url = new URL(file, root);
  if (check) {
    if (await readFile(url, "utf8").catch(() => null) !== content) throw new Error(`Stale artwork: ${file}`);
  } else await writeFile(url, content);
}
if (!check) await mkdir(new URL("assets/pieces/", root), { recursive: true });
for (const [side, palette] of Object.entries(palettes)) {
  for (const piece of Object.keys(stems)) {
    await output(`assets/pieces/${side}-${piece}.svg`, svg("0 0 280 280", artwork(piece, palette, piece === "n" ? "translate(140 8) scale(-1 1)" : "translate(140 8)"), palette));
  }
}
const p = palettes.white;
await output("assets/favicon.svg", svg("0 0 80 80",
  '<rect x="2" y="2" width="76" height="76" rx="15" fill="#132d46" stroke="#8bbce1" stroke-width="2"/>\n' +
  '<path d="M15 7.5h50l7.5 7.5v50l-7.5 7.5H15L7.5 65V15Z" fill="#234967" stroke="#4d7fa2" stroke-width="1.25"/>\n' +
  '<path d="M16 9h48l7 7v10c-13 7-48 8.5-62 0V16Z" fill="#335d7c"/>\n' +
  '<path d="M16 68h48" stroke="#89b5d5" stroke-width="1.25" stroke-linecap="round"/>\n' +
  artwork("r", p, "translate(40 -14) scale(.324)"), p));
await output("assets/pieces/custom-game.svg", svg("0 0 80 80",
  artwork("r", p, "translate(43 -8) scale(.30)") +
  artwork("p", p, "translate(22 4) scale(.267)") +
  detail("M61 14H76M68.5 6.5V21.5", "#80bbdd", 3.3), p));
