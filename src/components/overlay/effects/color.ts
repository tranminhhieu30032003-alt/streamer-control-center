export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, a: number) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, a))})`;
}

export function mix(a: string, b: string, t: number) {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  const c = x.map((v, i) => Math.round(v + (y[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function hexHue(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return 0;
  const d = max - min;
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h;
}

const spriteCache = new Map<string, HTMLCanvasElement>();

/** Pre-rendered radial glow sprite (much cheaper than shadowBlur). */
export function glowSprite(color: string, soft = false): HTMLCanvasElement {
  const key = `${color}|${soft}`;
  let c = spriteCache.get(key);
  if (c) return c;
  c = document.createElement("canvas");
  const size = soft ? 128 : 64;
  c.width = c.height = size;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  if (soft) {
    grad.addColorStop(0, rgba(color, 0.9));
    grad.addColorStop(0.5, rgba(color, 0.35));
    grad.addColorStop(1, rgba(color, 0));
  } else {
    grad.addColorStop(0, "rgba(255,255,255,1)");
    grad.addColorStop(0.18, rgba(color, 0.95));
    grad.addColorStop(0.45, rgba(color, 0.3));
    grad.addColorStop(1, rgba(color, 0));
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  spriteCache.set(key, c);
  return c;
}
