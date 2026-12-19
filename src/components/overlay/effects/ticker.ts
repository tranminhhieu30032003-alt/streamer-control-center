/**
 * One shared requestAnimationFrame loop for every effect on the page (never one loop per layer),
 * with per-subscriber FPS caps and an adaptive quality factor: when frames get expensive the
 * quality drops (fewer particles, lower resolution) and recovers slowly when there is headroom.
 */
type Callback = (tMs: number, dtSec: number) => void;
interface Sub {
  cb: Callback;
  fps: number;
  last: number;
}

const subs = new Set<Sub>();
let raf = 0;
let quality = 1;
let maxQuality = 1;
let autoReduce = true;
let workEma = 0;
let lastAdjust = 0;
const qualityListeners = new Set<(q: number) => void>();

function loop(t: number) {
  raf = requestAnimationFrame(loop);
  const start = performance.now();
  for (const s of subs) {
    const interval = 1000 / s.fps;
    if (t - s.last < interval - 1) continue;
    const dt = s.last ? Math.min(0.1, (t - s.last) / 1000) : 1 / s.fps;
    s.last = t;
    s.cb(t, dt);
  }
  const work = performance.now() - start;
  workEma = workEma * 0.9 + work * 0.1;
  if (autoReduce && t - lastAdjust > 1000) {
    let next = quality;
    if (workEma > 12) next = Math.max(0.35, quality * 0.85);
    else if (workEma < 5 && t - lastAdjust > 2500) next = Math.min(maxQuality, quality + 0.05);
    if (next !== quality) {
      quality = next;
      lastAdjust = t;
      for (const l of qualityListeners) l(quality);
    } else if (workEma > 12 || workEma < 5) {
      lastAdjust = t;
    }
  }
}

export function subscribe(cb: Callback, fps: number): { setFps: (f: number) => void; stop: () => void } {
  const s: Sub = { cb, fps, last: 0 };
  subs.add(s);
  if (!raf && typeof requestAnimationFrame !== "undefined") raf = requestAnimationFrame(loop);
  return {
    setFps: (f) => {
      s.fps = f;
    },
    stop: () => {
      subs.delete(s);
      if (subs.size === 0 && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
  };
}

export function getQuality() {
  return quality;
}

/** Called by the renderer with the overlay's performance settings. */
export function configureQuality(opts: { max: number; auto: boolean }) {
  maxQuality = opts.max;
  autoReduce = opts.auto;
  if (quality > maxQuality || !opts.auto) {
    quality = opts.auto ? Math.min(quality, maxQuality) : maxQuality;
    for (const l of qualityListeners) l(quality);
  }
}

export function onQuality(fn: (q: number) => void) {
  qualityListeners.add(fn);
  return () => qualityListeners.delete(fn);
}

/** Diagnostics exposed to tests / debug overlay. */
export function tickerStats() {
  return { subscribers: subs.size, quality, workMs: Math.round(workEma * 100) / 100 };
}
