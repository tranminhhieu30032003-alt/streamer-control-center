import type { BuiltinArtworkId } from "./frame";

/**
 * Built-in artwork library. Every scene is ORIGINAL vector art generated here (no third-party or
 * copyrighted characters), split into parallax layers so even the built-ins have real depth:
 *   bg  – sky, nebula, sun/moon, stars
 *   mid – mountains, buildings, silhouettes (hero / dragon / emblem)
 *   fg  – foreground terrain and mist
 * Canvas: 1080 × 1920 (portrait). The middle band is normally covered by the gameplay window, so
 * the compositions put their interest in the top ~560 px and the bottom ~750 px.
 */

export interface ArtworkLayers {
  bg: string;
  mid: string;
  fg: string;
}

const W = 1080;
const H = 1920;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const svg = (body: string, defs = "") =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid slice"><defs>${defs}</defs>${body}</svg>`;

export const svgUri = (s: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(s)}`;

// ───────────────────────────── building blocks ─────────────────────────────

function sky(id: string, stops: [number, string][]) {
  const g = `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("")}</linearGradient>`;
  return { defs: g, body: `<rect width="${W}" height="${H}" fill="url(#${id})"/>` };
}

function glow(id: string, cx: number, cy: number, r: number, color: string, a = 0.9) {
  return {
    defs: `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${a}"/><stop offset="0.35" stop-color="${color}" stop-opacity="${a * 0.35}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`,
    body: `<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${id})"/>`,
  };
}

function stars(seed: number, n: number, y0: number, y1: number, color = "#ffffff") {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const y = y0 + r() * (y1 - y0);
    const s = r() < 0.08 ? 2.6 : r() * 1.6 + 0.4;
    out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${s.toFixed(2)}" fill="${color}" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;
  }
  return out;
}

/** Jagged ridge polygon filled down to `bottom`. */
function ridge(seed: number, base: number, amp: number, bottom: number, color: string, steps = 18, opacity = 1) {
  const r = rng(seed);
  let d = `M0 ${bottom} L0 ${base}`;
  for (let i = 1; i <= steps; i++) {
    const x = (i / steps) * W;
    const peak = base - amp * (0.3 + r() * 0.7) * (i % 2 ? 1 : 0.55);
    d += ` L${x.toFixed(0)} ${peak.toFixed(0)}`;
  }
  d += ` L${W} ${bottom} Z`;
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
}

/** Smooth rolling hills. */
function hills(seed: number, base: number, amp: number, bottom: number, color: string, opacity = 1) {
  const r = rng(seed);
  let d = `M0 ${bottom} L0 ${base}`;
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x1 = ((i + 0.5) / n) * W;
    const x2 = ((i + 1) / n) * W;
    d += ` Q${x1.toFixed(0)} ${(base - amp * (0.4 + r() * 0.6)).toFixed(0)} ${x2.toFixed(0)} ${(base - amp * r() * 0.3).toFixed(0)}`;
  }
  d += ` L${W} ${bottom} Z`;
  return `<path d="${d}" fill="${color}" opacity="${opacity}"/>`;
}

function mist(id: string, y: number, h: number, color: string, a = 0.5) {
  return {
    defs: `<linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="0.5" stop-color="${color}" stop-opacity="${a}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`,
    body: `<rect x="0" y="${y}" width="${W}" height="${h}" fill="url(#${id})"/>`,
  };
}

const RIM = (id: string, color: string) =>
  `<filter id="${id}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="6" result="b"/><feFlood flood-color="${color}"/><feComposite in2="b" operator="in" result="g"/><feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;

/** Original cloaked warrior silhouette (100 × 200 box) with a raised blade. */
function warrior(x: number, y: number, scale: number, fill: string, rim: string, filter: string, flip = false) {
  const t = `translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})${flip ? " translate(-100 0)" : ""}`;
  return `<g transform="${t}" filter="url(#${filter})">
<path d="M70 62 L97 0 L100 3 L74 65 Z" fill="${rim}"/>
<path d="M64 57 L81 66 L79 70 L62 61 Z" fill="${fill}" stroke="${rim}" stroke-width="1"/>
<circle cx="50" cy="22" r="12" fill="${fill}" stroke="${rim}" stroke-width="1.5"/>
<path d="M36 38 Q50 31 64 38 L74 60 Q90 120 98 198 Q72 186 50 193 Q28 186 2 198 Q10 120 26 60 Z" fill="${fill}" stroke="${rim}" stroke-width="1.5"/>
<path d="M50 40 L50 150" stroke="${rim}" stroke-width="1" opacity="0.5"/></g>`;
}

/** Original stylised dragon silhouette (spread wings). */
function dragon(cx: number, cy: number, s: number, fill: string, rim: string, filter: string) {
  return `<g transform="translate(${cx} ${cy}) scale(${s})" filter="url(#${filter})" fill="${fill}" stroke="${rim}" stroke-width="1.2">
<path d="M0 -10 C-30 -60 -90 -80 -160 -70 C-120 -55 -110 -40 -105 -25 C-130 -30 -150 -20 -170 0 C-130 -5 -110 5 -95 15 C-60 10 -30 10 -8 18 Z"/>
<path d="M0 -10 C30 -60 90 -80 160 -70 C120 -55 110 -40 105 -25 C130 -30 150 -20 170 0 C130 -5 110 5 95 15 C60 10 30 10 8 18 Z"/>
<path d="M-8 -20 C-6 -40 6 -40 8 -20 L10 30 C6 60 0 80 -12 100 C-4 70 -6 50 -10 30 Z"/>
<path d="M-4 -38 L0 -52 L4 -38 Z"/></g>`;
}

function castle(x: number, base: number, s: number, fill: string, light: string) {
  const r = rng(7);
  let out = `<g transform="translate(${x} ${base}) scale(${s})" fill="${fill}">`;
  const towers = [
    [-120, 120, 30],
    [-60, 190, 40],
    [0, 260, 50],
    [60, 180, 40],
    [120, 130, 30],
  ];
  out += `<rect x="-140" y="-90" width="280" height="90"/>`;
  for (const [tx, th, tw] of towers) {
    out += `<rect x="${tx - tw / 2}" y="${-th}" width="${tw}" height="${th}"/><path d="M${tx - tw / 2 - 6} ${-th} L${tx} ${-th - tw * 1.3} L${tx + tw / 2 + 6} ${-th} Z"/>`;
    for (let k = 0; k < 3; k++) if (r() > 0.3) out += `<rect x="${tx - 3}" y="${-th + 20 + k * 28}" width="6" height="12" fill="${light}" opacity="0.9"/>`;
  }
  return out + "</g>";
}

function city(seed: number, base: number, maxH: number, fill: string, win: string, win2: string, opacity = 1) {
  const r = rng(seed);
  let out = `<g opacity="${opacity}">`;
  let x = -10;
  while (x < W) {
    const w = 40 + r() * 70;
    const h = maxH * (0.35 + r() * 0.65);
    out += `<rect x="${x.toFixed(0)}" y="${(base - h).toFixed(0)}" width="${w.toFixed(0)}" height="${(h + 4).toFixed(0)}" fill="${fill}"/>`;
    for (let wy = base - h + 12; wy < base - 10; wy += 18)
      for (let wx = x + 8; wx < x + w - 8; wx += 14) if (r() > 0.62) out += `<rect x="${wx.toFixed(0)}" y="${wy.toFixed(0)}" width="6" height="8" fill="${r() > 0.5 ? win : win2}" opacity="${(0.5 + r() * 0.5).toFixed(2)}"/>`;
    if (r() > 0.75) out += `<rect x="${(x + w / 2 - 1).toFixed(0)}" y="${(base - h - 40).toFixed(0)}" width="2" height="40" fill="${fill}"/><circle cx="${(x + w / 2).toFixed(0)}" cy="${(base - h - 40).toFixed(0)}" r="3" fill="${win2}"/>`;
    x += w + 4;
  }
  return out + "</g>";
}

function trees(seed: number, base: number, n: number, hMin: number, hMax: number, fill: string) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const h = hMin + r() * (hMax - hMin);
    const w = h * 0.32;
    out += `<path d="M${(x - w).toFixed(0)} ${base} L${x.toFixed(0)} ${(base - h).toFixed(0)} L${(x + w).toFixed(0)} ${base} Z" fill="${fill}"/>`;
  }
  return out;
}

function crystals(seed: number, base: number, n: number, fill: string, edge: string) {
  const r = rng(seed);
  let out = "";
  for (let i = 0; i < n; i++) {
    const x = r() * W;
    const h = 120 + r() * 260;
    const w = 26 + r() * 40;
    const lean = (r() - 0.5) * 40;
    out += `<path d="M${(x - w).toFixed(0)} ${base} L${(x - w * 0.6 + lean).toFixed(0)} ${(base - h * 0.8).toFixed(0)} L${(x + lean).toFixed(0)} ${(base - h).toFixed(0)} L${(x + w * 0.6 + lean).toFixed(0)} ${(base - h * 0.75).toFixed(0)} L${(x + w).toFixed(0)} ${base} Z" fill="${fill}" stroke="${edge}" stroke-width="2" opacity="0.92"/>`;
  }
  return out;
}

function runeCircle(cx: number, cy: number, r: number, color: string) {
  const glyphs = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗ";
  let t = "";
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    t += `<text x="${(cx + Math.cos(a) * (r - 22)).toFixed(0)}" y="${(cy + Math.sin(a) * (r - 22)).toFixed(0)}" fill="${color}" font-size="26" text-anchor="middle" dominant-baseline="middle" transform="rotate(${((a * 180) / Math.PI + 90).toFixed(0)} ${(cx + Math.cos(a) * (r - 22)).toFixed(0)} ${(cy + Math.sin(a) * (r - 22)).toFixed(0)})">${glyphs[i]}</text>`;
  }
  return `<g opacity="0.8"><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="3"/><circle cx="${cx}" cy="${cy}" r="${r - 44}" fill="none" stroke="${color}" stroke-width="2"/><path d="M${cx} ${cy - r + 44} L${cx + (r - 44) * 0.866} ${cy + (r - 44) / 2} L${cx - (r - 44) * 0.866} ${cy + (r - 44) / 2} Z" fill="none" stroke="${color}" stroke-width="2"/>${t}</g>`;
}

function stageFloor(y: number, color: string) {
  let lines = "";
  for (let i = -12; i <= 12; i++) lines += `<line x1="${W / 2 + i * 30}" y1="${y}" x2="${W / 2 + i * 160}" y2="${H}" stroke="${color}" stroke-width="2" opacity="0.5"/>`;
  for (let k = 0; k < 9; k++) {
    const yy = y + Math.pow(k / 8, 1.8) * (H - y);
    lines += `<line x1="0" y1="${yy.toFixed(0)}" x2="${W}" y2="${yy.toFixed(0)}" stroke="${color}" stroke-width="2" opacity="${(0.2 + k * 0.05).toFixed(2)}"/>`;
  }
  return lines;
}

function beams(cx: number, cy: number, color: string, n: number, len: number, spread: number, a = 0.18) {
  let out = "";
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + ((i / (n - 1)) - 0.5) * spread;
    const x2 = cx + Math.cos(ang) * len;
    const y2 = cy + Math.sin(ang) * len;
    const x3 = cx + Math.cos(ang + 0.05) * len;
    const y3 = cy + Math.sin(ang + 0.05) * len;
    out += `<path d="M${cx} ${cy} L${x2.toFixed(0)} ${y2.toFixed(0)} L${x3.toFixed(0)} ${y3.toFixed(0)} Z" fill="${color}" opacity="${a}"/>`;
  }
  return out;
}

function combine(parts: { defs?: string; body: string }[]) {
  return svg(parts.map((p) => p.body).join(""), parts.map((p) => p.defs ?? "").join(""));
}

// ───────────────────────────── scenes ─────────────────────────────

type SceneFn = () => ArtworkLayers;

const SCENES: Record<BuiltinArtworkId, SceneFn> = {
  "fantasy-warrior": () => ({
    bg: combine([
      sky("s", [[0, "#1a0f3a"], [0.18, "#5b2a6e"], [0.28, "#e0794a"], [0.4, "#ffc46b"], [0.6, "#4a2a5e"], [0.75, "#2a1a4a"], [1, "#120a24"]]),
      glow("g", 640, 420, 420, "#FFD27A", 0.95),
      { body: stars(11, 90, 0, 260) + beams(640, 430, "#FFE2A0", 9, 700, 1.6, 0.08) },
    ]),
    mid: combine([
      { defs: RIM("r", "#FFB347"), body: ridge(3, 520, 180, 700, "#3a1f4f", 14) + ridge(4, 560, 110, 700, "#24143a", 22) + warrior(40, 200, 1.7, "#120a1f", "#FFC857", "r") },
      { body: ridge(5, 1360, 160, 1920, "#3a2456", 12, 0.9) + castle(760, 1430, 1.05, "#1c1030", "#FFC857") + hills(6, 1500, 80, 1920, "#24143a") },
    ]),
    fg: combine([mist("m", 1380, 260, "#FFB38A", 0.35), { body: hills(8, 1760, 120, 1920, "#0d0718") + ridge(9, 1860, 60, 1920, "#08040f", 30) }]),
  }),
  "galaxy-hero": () => ({
    bg: combine([
      sky("s", [[0, "#05031a"], [0.3, "#1a0b45"], [0.6, "#0a1840"], [1, "#03020f"]]),
      glow("n1", 300, 300, 520, "#A855F7", 0.55),
      glow("n2", 820, 1550, 560, "#00B4FF", 0.45),
      glow("n3", 760, 200, 300, "#FF3CAC", 0.35),
      { body: stars(21, 260, 0, 1920) },
    ]),
    mid: combine([
      glow("p", 780, 330, 170, "#C9A2FF", 0.9),
      {
        defs: RIM("r", "#00E5FF") + `<linearGradient id="pl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6b3bd6"/><stop offset="1" stop-color="#140a3a"/></linearGradient>`,
        body: `<circle cx="780" cy="330" r="120" fill="url(#pl)"/><ellipse cx="780" cy="330" rx="220" ry="40" fill="none" stroke="#B98CFF" stroke-width="6" opacity="0.7" transform="rotate(-18 780 330)"/>` + warrior(30, 200, 1.5, "#0b0820", "#00E5FF", "r"),
      },
      { body: `<circle cx="540" cy="2600" r="1300" fill="#120b38"/><circle cx="540" cy="2600" r="1300" fill="none" stroke="#7a5cff" stroke-width="4" opacity="0.7"/>` },
    ]),
    fg: combine([mist("m", 1300, 300, "#5a3cff", 0.25), { body: stars(22, 60, 1250, 1900, "#BFF3FF") }]),
  }),
  "dark-magic": () => ({
    bg: combine([
      sky("s", [[0, "#07020f"], [0.3, "#1d0838"], [0.55, "#120526"], [1, "#05010a"]]),
      glow("moon", 540, 260, 260, "#C68BFF", 0.8),
      { body: `<circle cx="540" cy="260" r="90" fill="#E8D4FF" opacity="0.92"/>` + stars(31, 120, 0, 500, "#E2B8FF") },
    ]),
    mid: combine([
      { body: trees(32, 560, 40, 120, 300, "#12061f") + runeCircle(540, 1560, 260, "#B14CFF") },
      glow("rc", 540, 1560, 360, "#B14CFF", 0.45),
      { body: trees(33, 1920, 30, 220, 480, "#0b0315") },
    ]),
    fg: combine([mist("m", 380, 220, "#7a3cff", 0.3), mist("m2", 1700, 260, "#7a3cff", 0.25)]),
  }),
  "neon-cyberpunk": () => ({
    bg: combine([
      sky("s", [[0, "#0a0620"], [0.25, "#2a0b4a"], [0.45, "#6b1060"], [0.6, "#1a0a3a"], [1, "#05030f"]]),
      glow("g", 540, 470, 520, "#FF3CAC", 0.55),
      { body: stars(41, 60, 0, 300) },
    ]),
    mid: combine([
      { body: city(42, 565, 380, "#140a2e", "#00E5FF", "#FF3CAC", 0.75) + city(43, 565, 260, "#0b0620", "#FF3CAC", "#FFD23F") },
      { body: city(44, 1920, 620, "#0d0824", "#00E5FF", "#FF3CAC") + `<rect x="0" y="1300" width="${W}" height="4" fill="#00E5FF" opacity="0.6"/>` },
    ]),
    fg: combine([mist("m", 1240, 300, "#FF3CAC", 0.22), { body: stageFloor(1700, "#00E5FF") }]),
  }),
  "ice-kingdom": () => ({
    bg: combine([
      sky("s", [[0, "#06142e"], [0.25, "#123a6b"], [0.45, "#5aa8d8"], [0.6, "#16365f"], [1, "#071326"]]),
      glow("g", 540, 380, 480, "#BFF3FF", 0.6),
      { body: stars(51, 110, 0, 320, "#E8FBFF") },
    ]),
    mid: combine([
      { body: ridge(52, 540, 260, 700, "#1d4f80", 10) + ridge(53, 565, 140, 700, "#123a63", 20) + castle(540, 470, 0.7, "#0d2a4a", "#BFF3FF") },
      { body: ridge(54, 1350, 180, 1920, "#2a6aa0", 12, 0.85) + crystals(55, 1650, 9, "#5fb8e8", "#E8FBFF") },
    ]),
    fg: combine([mist("m", 1500, 300, "#E8FBFF", 0.35), { body: hills(56, 1800, 90, 1920, "#dff6ff") }]),
  }),
  "fire-dragon": () => ({
    bg: combine([
      sky("s", [[0, "#120303"], [0.2, "#3a0a05"], [0.38, "#a3260b"], [0.5, "#ff7a18"], [0.62, "#4a0f06"], [1, "#0a0202"]]),
      glow("g", 540, 500, 520, "#FF7A18", 0.7),
      { body: stars(61, 40, 0, 220, "#FFD29A") },
    ]),
    mid: combine([
      { defs: RIM("r", "#FFB347"), body: ridge(62, 560, 200, 700, "#2a0703", 12) + dragon(540, 250, 1.9, "#1a0402", "#FF7A18", "r") },
      glow("lv", 540, 1500, 420, "#FF5A1F", 0.6),
      { body: ridge(63, 1450, 360, 1920, "#1f0503", 8) },
    ]),
    fg: combine([mist("m", 1600, 280, "#FF5A1F", 0.3), { body: ridge(64, 1840, 80, 1920, "#0a0101", 26) }]),
  }),
  "celestial-light": () => ({
    bg: combine([
      sky("s", [[0, "#2b2a6b"], [0.15, "#7a5fb0"], [0.3, "#f2a7c8"], [0.42, "#ffe1b0"], [0.58, "#f3b7d0"], [0.8, "#8a74c0"], [1, "#3a2f70"]]),
      glow("sun", 540, 430, 520, "#FFF1C9", 0.95),
      { body: beams(540, 440, "#FFFFFF", 13, 900, 2.4, 0.07) },
    ]),
    mid: combine([
      {
        body:
          `<g fill="#ffffff" opacity="0.85"><ellipse cx="220" cy="380" rx="200" ry="50"/><ellipse cx="330" cy="350" rx="150" ry="60"/><ellipse cx="860" cy="300" rx="220" ry="55"/><ellipse cx="760" cy="270" rx="120" ry="50"/></g>` +
          hills(72, 1420, 120, 1920, "#9a7fd0", 0.9) +
          `<g fill="#ffffff" opacity="0.6"><ellipse cx="300" cy="1320" rx="260" ry="50"/><ellipse cx="820" cy="1360" rx="220" ry="46"/></g>`,
      },
    ]),
    fg: combine([mist("m", 1550, 280, "#FFD6EC", 0.4), { body: hills(73, 1780, 100, 1920, "#5a4a9a") }]),
  }),
  "esports-neon": () => ({
    bg: combine([
      sky("s", [[0, "#020611"], [0.35, "#06173a"], [0.6, "#051230"], [1, "#010309"]]),
      glow("g1", 200, 120, 420, "#00E5FF", 0.4),
      glow("g2", 880, 120, 420, "#267BFF", 0.45),
    ]),
    mid: combine([
      { body: beams(200, 0, "#00E5FF", 5, 700, 0.7, 0.1) + beams(880, 0, "#267BFF", 5, 700, 0.7, 0.1) },
      {
        body:
          `<g transform="translate(540 300)" fill="none" stroke="#00E5FF" stroke-width="5" opacity="0.85"><path d="M-170 -110 L170 -110 L200 -70 L200 110 L-200 110 L-200 -70 Z"/><path d="M-120 -60 L120 -60 M-120 0 L120 0 M-120 60 L120 60" stroke-width="2" opacity="0.4"/></g>` +
          stageFloor(1250, "#00E5FF"),
      },
    ]),
    fg: combine([mist("m", 1200, 220, "#267BFF", 0.3)]),
  }),
  "minimal-neon": () => ({
    bg: combine([sky("s", [[0, "#06070d"], [1, "#0b0d18"]]), glow("g", 540, 280, 380, "#00E5FF", 0.25), glow("g2", 540, 1560, 420, "#FF3CAC", 0.22)]),
    mid: combine([
      {
        body:
          `<g fill="none" stroke-width="3"><circle cx="540" cy="280" r="150" stroke="#00E5FF" opacity="0.7"/><circle cx="540" cy="280" r="190" stroke="#A855F7" opacity="0.35"/>` +
          `<path d="M140 1560 H940" stroke="#FF3CAC" opacity="0.7"/><path d="M240 1610 H840" stroke="#00E5FF" opacity="0.4"/></g>`,
      },
    ]),
    fg: combine([{ body: "" }]),
  }),
};

const cache = new Map<string, ArtworkLayers>();

/** Layered SVG data URIs for a built-in artwork (generated once per page). */
export function builtinArtwork(id: string): ArtworkLayers | null {
  const hit = cache.get(id);
  if (hit) return hit;
  const fn = SCENES[id as BuiltinArtworkId];
  if (!fn) return null;
  const raw = fn();
  const out = { bg: svgUri(raw.bg), mid: svgUri(raw.mid), fg: svgUri(raw.fg) };
  cache.set(id, out);
  return out;
}
