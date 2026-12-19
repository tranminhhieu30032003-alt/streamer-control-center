import type { EffectId, EffectLayer } from "@/lib/overlay/effects";
import { glowSprite, hexHue, mix, rgba } from "./color";

/** Runtime environment handed to every effect frame. Sizes are backing-store pixels. */
export interface FxEnv {
  W: number;
  H: number;
  /** 1/1000 of the shorter side – effects size things in these units to stay resolution independent. */
  u: number;
  t: number;
  dt: number;
  /** Adaptive quality 0.35–1 (particle counts scale with it). */
  q: number;
  /** Event / audio energy 0–1. */
  energy: number;
}

export interface CanvasEffect {
  /** Creates per-instance state. Called again when the canvas is resized. */
  init(env: FxEnv, p: EffectLayer): unknown;
  frame(ctx: CanvasRenderingContext2D, state: unknown, env: FxEnv, p: EffectLayer): void;
}

const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Grows/shrinks a particle array to `n` items. */
function fit<T>(arr: T[], n: number, make: () => T) {
  n = Math.max(0, Math.round(n));
  while (arr.length < n) arr.push(make());
  if (arr.length > n) arr.length = n;
}

/** Fades what is already on a transparent canvas (motion trails without an opaque background). */
function fadeTrails(ctx: CanvasRenderingContext2D, env: FxEnv, perFrame: number) {
  ctx.globalCompositeOperation = "destination-out";
  ctx.fillStyle = `rgba(0,0,0,${1 - Math.pow(1 - perFrame, env.dt * 60)})`;
  ctx.fillRect(0, 0, env.W, env.H);
  ctx.globalCompositeOperation = "source-over";
}

// ── 1. Neon Grid ───────────────────────────────────────────────────────────────────────────
const neonGrid: CanvasEffect = {
  init: () => ({ phase: 0 }),
  frame(ctx, s, env, p) {
    const st = s as { phase: number };
    const { W, H, u } = env;
    ctx.clearRect(0, 0, W, H);
    st.phase = (st.phase + env.dt * p.speed * 0.6) % 1;
    const horizon = H * 0.45;
    const cols = Math.round(10 + 10 * p.density);
    const rows = Math.round(10 + 8 * p.density);
    const a = 0.85 * p.brightness;

    // horizon glow
    const glow = ctx.createLinearGradient(0, horizon - H * 0.12, 0, horizon + H * 0.06);
    glow.addColorStop(0, rgba(p.color2, 0));
    glow.addColorStop(0.7, rgba(p.color2, 0.45 * p.intensity * p.brightness));
    glow.addColorStop(1, rgba(p.color2, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(0, horizon - H * 0.12, W, H * 0.18);

    const vGrad = ctx.createLinearGradient(0, horizon, 0, H);
    vGrad.addColorStop(0, rgba(p.color, 0));
    vGrad.addColorStop(1, rgba(p.color, a));
    const lw = 1.6 * u * p.particleSize;
    for (const pass of [0, 1]) {
      ctx.lineWidth = pass === 0 ? lw * 4 : lw;
      ctx.globalAlpha = pass === 0 ? 0.18 * p.intensity : 1;
      ctx.strokeStyle = vGrad;
      ctx.beginPath();
      for (let i = -cols; i <= cols; i++) {
        const xb = W / 2 + (i / cols) * W * 1.6;
        const xt = W / 2 + (i / cols) * W * 0.12;
        ctx.moveTo(xt, horizon);
        ctx.lineTo(xb, H);
      }
      ctx.stroke();
      for (let k = 0; k < rows; k++) {
        const z = (k + st.phase) / rows;
        const y = horizon + (H - horizon) * Math.pow(z, 2.2);
        ctx.strokeStyle = rgba(p.color, a * Math.min(1, z * 1.6));
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(W, y);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  },
};

// ── 2. Cyberpunk City ──────────────────────────────────────────────────────────────────────
function buildSkyline(W: number, H: number, layer: number, p: EffectLayer) {
  const c = document.createElement("canvas");
  const tileW = Math.ceil(W * 1.5);
  const h = Math.ceil(H * (0.32 + layer * 0.12));
  c.width = tileW;
  c.height = h;
  const g = c.getContext("2d")!;
  const shade = ["#0d1220", "#0a0f1a", "#070a12"][layer];
  let x = 0;
  while (x < tileW) {
    const bw = tileW * rand(0.025, 0.07);
    const bh = h * rand(0.35, 1);
    g.fillStyle = shade;
    g.fillRect(x, h - bh, bw, bh);
    // neon roof line
    g.fillStyle = rgba(layer === 2 ? p.color : p.color2, 0.55 - layer * 0.1);
    g.fillRect(x, h - bh, bw, Math.max(1, h * 0.004));
    const win = Math.max(2, Math.round(tileW / 400));
    for (let wy = h - bh + win * 3; wy < h - win * 2; wy += win * 3) {
      for (let wx = x + win; wx < x + bw - win; wx += win * 2.5) {
        if (Math.random() < 0.28 * p.density) {
          g.fillStyle = rgba(Math.random() < 0.5 ? p.color : p.color2, rand(0.35, 0.9) * p.brightness);
          g.fillRect(wx, wy, win, win * 1.4);
        }
      }
    }
    x += bw + tileW * rand(0, 0.01);
  }
  return c;
}

const cyberCity: CanvasEffect = {
  init: (env, p) => ({ layers: [0, 1, 2].map((l) => buildSkyline(env.W, env.H, l, p)), offset: [0, 0, 0], key: `${p.density}|${p.color}|${p.color2}|${p.brightness}` }),
  frame(ctx, s, env, p) {
    const st = s as { layers: HTMLCanvasElement[]; offset: number[]; key: string };
    const key = `${p.density}|${p.color}|${p.color2}|${p.brightness}`;
    if (key !== st.key) Object.assign(st, cyberCity.init(env, p));
    const { W, H } = env;
    ctx.clearRect(0, 0, W, H);
    const haze = ctx.createLinearGradient(0, H * 0.3, 0, H);
    haze.addColorStop(0, rgba(p.color2, 0));
    haze.addColorStop(1, rgba(p.color2, 0.3 * p.intensity));
    ctx.fillStyle = haze;
    ctx.fillRect(0, H * 0.3, W, H * 0.7);
    const dir = Math.cos(rad(p.direction)) >= 0 ? 1 : -1;
    st.layers.forEach((img, i) => {
      st.offset[i] = (st.offset[i] + env.dt * p.speed * W * 0.012 * (i + 1) * dir + img.width) % img.width;
      ctx.globalAlpha = [0.55, 0.8, 1][i];
      const y = H - img.height;
      ctx.drawImage(img, -st.offset[i], y);
      ctx.drawImage(img, img.width - st.offset[i], y);
    });
    ctx.globalAlpha = 1;
  },
};

// ── 3. Galaxy Space ───────────────────────────────────────────────────────────────────────
interface Star {
  r: number;
  a0: number;
  size: number;
  bucket: number;
}
const galaxy: CanvasEffect = {
  init: () => ({ stars: [] as Star[], rot: 0 }),
  frame(ctx, s, env, p) {
    const st = s as { stars: Star[]; rot: number };
    const { W, H, u } = env;
    fit(st.stars, 2200 * p.density * env.q, () => {
      const r = Math.pow(Math.random(), 0.7);
      const arm = Math.floor(Math.random() * 3);
      return { r, a0: (arm / 3) * Math.PI * 2 + r * 5 + rand(-0.35, 0.35) * (1.2 - r), size: rand(0.6, 1.6), bucket: Math.min(7, Math.floor(r * 8)) };
    });
    ctx.clearRect(0, 0, W, H);
    st.rot += env.dt * p.speed * 0.12;
    const R = Math.min(W, H) * 0.48;
    const cx = W / 2;
    const cy = H / 2;
    ctx.globalCompositeOperation = "lighter";
    const core = glowSprite(p.color2, true);
    const cs = R * (0.5 + 0.3 * p.intensity);
    ctx.globalAlpha = 0.7 * p.brightness;
    ctx.drawImage(core, cx - cs, cy - cs * 0.65, cs * 2, cs * 1.3);
    const colors = Array.from({ length: 8 }, (_, i) => mix(p.color2, p.color, i / 7));
    ctx.globalAlpha = Math.min(1, 0.8 * p.brightness);
    for (let b = 0; b < 8; b++) {
      ctx.fillStyle = colors[b];
      for (const star of st.stars) {
        if (star.bucket !== b) continue;
        const a = star.a0 + st.rot / (0.35 + star.r);
        const x = cx + Math.cos(a) * star.r * R;
        const y = cy + Math.sin(a) * star.r * R * 0.62;
        const sz = star.size * u * 2.2 * p.particleSize * (1.4 - star.r * 0.6);
        ctx.fillRect(x, y, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 4. Starfield ──────────────────────────────────────────────────────────────────────────
const starfield: CanvasEffect = {
  init: () => ({ stars: [] as { x: number; y: number; z: number; pz: number }[] }),
  frame(ctx, s, env, p) {
    const st = s as { stars: { x: number; y: number; z: number; pz: number }[] };
    const { W, H, u } = env;
    const cx = W / 2;
    const cy = H / 2;
    const span = Math.max(W, H) / 2;
    // Spawn inside the visible frustum so portrait and landscape canvases are evenly filled.
    const ax = cx / span;
    const ay = cy / span;
    fit(st.stars, 420 * p.density * env.q, () => {
      const z = Math.random();
      return { x: rand(-ax, ax), y: rand(-ay, ay), z, pz: z };
    });
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = "round";
    for (const star of st.stars) {
      star.pz = star.z;
      star.z -= env.dt * 0.25 * p.speed;
      if (star.z <= 0.02) {
        star.x = rand(-ax, ax);
        star.y = rand(-ay, ay);
        star.z = star.pz = 1;
      }
      const px = cx + (star.x / star.z) * span;
      const py = cy + (star.y / star.z) * span;
      if (px < 0 || px > W || py < 0 || py > H) continue;
      const near = 1 - star.z;
      const r = Math.max(0.7, (near * 3.4 + 0.8) * u * 1.6 * p.particleSize);
      ctx.globalAlpha = Math.min(1, (0.3 + 0.7 * near) * p.brightness);
      const col = star.z < 0.35 ? p.color2 : p.color;
      // Warp streak from the previous position for close (fast) stars.
      if (near > 0.45) {
        const ox = cx + (star.x / star.pz) * span;
        const oy = cy + (star.y / star.pz) * span;
        ctx.strokeStyle = col;
        ctx.lineWidth = r * 1.2;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        ctx.lineTo(px, py);
        ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  },
};

// ── 5. Digital Rain ───────────────────────────────────────────────────────────────────────
interface Drop {
  x: number;
  y: number;
  v: number;
  c: number;
}
function spawnUpstream(W: number, H: number, dx: number, dy: number): [number, number] {
  // place the particle on the edge the flow comes from
  if (Math.abs(dy) >= Math.abs(dx)) return [rand(-0.2 * W, 1.2 * W), dy > 0 ? rand(-H * 0.3, 0) : rand(H, H * 1.3)];
  return [dx > 0 ? rand(-W * 0.3, 0) : rand(W, W * 1.3), rand(-0.2 * H, 1.2 * H)];
}
const digitalRain: CanvasEffect = {
  init: () => ({ drops: [] as Drop[] }),
  frame(ctx, s, env, p) {
    const st = s as { drops: Drop[] };
    const { W, H, u } = env;
    const dx = Math.cos(rad(p.direction));
    const dy = Math.sin(rad(p.direction));
    fit(st.drops, 140 * p.density * env.q, () => {
      const [x, y] = [rand(0, W), rand(0, H)];
      return { x, y, v: rand(0.6, 1.4), c: Math.random() };
    });
    fadeTrails(ctx, env, 0.22);
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineWidth = 2 * u * p.particleSize;
    for (const d of st.drops) {
      const step = d.v * p.speed * 900 * u * env.dt;
      const nx = d.x + dx * step;
      const ny = d.y + dy * step;
      ctx.strokeStyle = rgba(d.c < 0.5 ? p.color : p.color2, 0.9 * p.brightness);
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      d.x = nx;
      d.y = ny;
      if (d.x < -W * 0.35 || d.x > W * 1.35 || d.y < -H * 0.35 || d.y > H * 1.35) [d.x, d.y] = spawnUpstream(W, H, dx, dy);
    }
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 6. RGB Waves ──────────────────────────────────────────────────────────────────────────
const rgbWaves: CanvasEffect = {
  init: () => ({ t: 0 }),
  frame(ctx, s, env, p) {
    const st = s as { t: number };
    const { W, H, u } = env;
    st.t += env.dt * p.speed;
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.rotate(rad(p.direction));
    const span = Math.hypot(W, H);
    const n = Math.max(2, Math.round(3 + 4 * p.density));
    const base = hexHue(p.color);
    const steps = Math.round(40 + 60 * env.q);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < n; i++) {
      const amp = H * 0.07 * p.intensity * (0.6 + 0.4 * Math.sin(i * 1.7)) * (1 + env.energy * 0.6);
      const freq = (1.5 + i * 0.35) / span;
      const ph = st.t * (0.8 + i * 0.12) + i;
      const y0 = (i / (n - 1) - 0.5) * H * 0.55;
      const hue = (base + st.t * 35 + i * (360 / n)) % 360;
      for (const pass of [0, 1]) {
        ctx.lineWidth = (pass ? 2.5 : 10) * u * p.particleSize;
        ctx.strokeStyle = `hsla(${hue},100%,${55 + 10 * (p.brightness - 1)}%,${pass ? 0.9 : 0.14})`;
        ctx.beginPath();
        for (let k = 0; k <= steps; k++) {
          const x = -span / 2 + (k / steps) * span;
          const y = y0 + Math.sin(x * freq * Math.PI * 2 + ph) * amp + Math.sin(x * freq * 5 + ph * 1.7) * amp * 0.25;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 7. Energy Particles ───────────────────────────────────────────────────────────────────
interface Mote {
  x: number;
  y: number;
  v: number;
  ph: number;
  s: number;
  c: number;
}
const energyParticles: CanvasEffect = {
  init: () => ({ motes: [] as Mote[] }),
  frame(ctx, s, env, p) {
    const st = s as { motes: Mote[] };
    const { W, H, u } = env;
    fit(st.motes, 150 * p.density * env.q, () => ({ x: rand(0, W), y: rand(0, H), v: rand(0.4, 1.2), ph: rand(0, 6.28), s: rand(0.5, 1.5), c: Math.random() }));
    ctx.clearRect(0, 0, W, H);
    const dx = Math.cos(rad(p.direction));
    const dy = Math.sin(rad(p.direction));
    const s1 = glowSprite(p.color);
    const s2 = glowSprite(p.color2);
    ctx.globalCompositeOperation = "lighter";
    for (const m of st.motes) {
      const sp = m.v * p.speed * 120 * u * env.dt;
      const wob = Math.sin(env.t * 1.5 + m.ph) * 40 * u * env.dt;
      m.x += dx * sp - dy * wob;
      m.y += dy * sp + dx * wob;
      if (m.x < -20 * u) m.x = W + 10 * u;
      if (m.x > W + 20 * u) m.x = -10 * u;
      if (m.y < -20 * u) m.y = H + 10 * u;
      if (m.y > H + 20 * u) m.y = -10 * u;
      const tw = 0.55 + 0.45 * Math.sin(env.t * 3 + m.ph);
      const size = m.s * 22 * u * p.particleSize * (1 + env.energy * 0.8) * (0.6 + 0.4 * p.intensity);
      ctx.globalAlpha = Math.min(1, tw * p.brightness);
      ctx.drawImage(m.c < 0.5 ? s1 : s2, m.x - size / 2, m.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 8. Lightning Storm ────────────────────────────────────────────────────────────────────
interface Bolt {
  segs: number[];
  life: number;
  width: number;
}
function makeBolt(W: number, H: number, angle: number, u: number): number[] {
  const len = Math.hypot(W, H) * rand(0.55, 0.9);
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const [sx, sy] = spawnUpstream(W, H, dx, dy).map((v, i) => (i === 0 ? Math.min(W, Math.max(0, v)) : Math.min(H, Math.max(0, v))));
  let pts: number[][] = [
    [sx, sy],
    [sx + dx * len, sy + dy * len],
  ];
  let rough = len * 0.18;
  for (let depth = 0; depth < 7; depth++) {
    const next: number[][] = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[i + 1];
      const off = rand(-rough, rough);
      next.push([(x1 + x2) / 2 - dy * off, (y1 + y2) / 2 + dx * off], pts[i + 1]);
    }
    pts = next;
    rough *= 0.52;
  }
  const segs: number[] = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  // one or two branches
  for (let b = 0; b < 2; b++) {
    if (Math.random() < 0.6) {
      const start = pts[Math.floor(rand(pts.length * 0.2, pts.length * 0.7))];
      let [x, y] = start;
      const ba = angle + rand(-0.9, 0.9);
      for (let k = 0; k < 18; k++) {
        const nx = x + Math.cos(ba + rand(-0.6, 0.6)) * 18 * u * 2;
        const ny = y + Math.sin(ba + rand(-0.6, 0.6)) * 18 * u * 2;
        segs.push(x, y, nx, ny);
        x = nx;
        y = ny;
      }
    }
  }
  return segs;
}
const lightning: CanvasEffect = {
  init: () => ({ bolts: [] as Bolt[], flash: 0 }),
  frame(ctx, s, env, p) {
    const st = s as { bolts: Bolt[]; flash: number };
    const { W, H, u } = env;
    ctx.clearRect(0, 0, W, H);
    const rate = 0.45 * p.intensity * p.speed * (1 + env.energy * 2);
    if (Math.random() < rate * env.dt && st.bolts.length < 4) {
      st.bolts.push({ segs: makeBolt(W, H, rad(p.direction), u), life: 1, width: rand(0.7, 1.3) });
      st.flash = Math.min(1, st.flash + 0.8);
    }
    if (st.flash > 0.01) {
      ctx.fillStyle = rgba(p.color2, st.flash * 0.22 * p.brightness);
      ctx.fillRect(0, 0, W, H);
      st.flash *= Math.exp(-env.dt * 7);
    }
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    for (const b of st.bolts) {
      for (const pass of [0, 1, 2]) {
        ctx.lineWidth = [14, 5, 1.8][pass] * u * b.width * p.particleSize;
        ctx.strokeStyle = pass === 2 ? rgba("#FFFFFF", b.life * p.brightness) : rgba(pass === 0 ? p.color2 : p.color, b.life * [0.18, 0.6][pass] * p.brightness);
        ctx.beginPath();
        for (let i = 0; i < b.segs.length; i += 4) {
          ctx.moveTo(b.segs[i], b.segs[i + 1]);
          ctx.lineTo(b.segs[i + 2], b.segs[i + 3]);
        }
        ctx.stroke();
      }
      b.life -= env.dt * 2.6;
    }
    st.bolts = st.bolts.filter((b) => b.life > 0);
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 10. Fire Sparks ───────────────────────────────────────────────────────────────────────
interface Spark {
  x: number;
  y: number;
  v: number;
  life: number;
  max: number;
  ph: number;
  s: number;
}
const fireSparks: CanvasEffect = {
  init: () => ({ sparks: [] as Spark[] }),
  frame(ctx, s, env, p) {
    const st = s as { sparks: Spark[] };
    const { W, H, u } = env;
    const dx = Math.cos(rad(p.direction));
    const dy = Math.sin(rad(p.direction));
    const target = 170 * p.density * env.q;
    const spawn = (): Spark => {
      const [x, y] = Math.abs(dy) >= Math.abs(dx) ? [rand(0, W), dy < 0 ? H + rand(0, 20 * u) : -rand(0, 20 * u)] : [dx > 0 ? -rand(0, 20 * u) : W + rand(0, 20 * u), rand(0, H)];
      const max = rand(1.2, 3.2);
      return { x, y, v: rand(0.5, 1.4), life: max, max, ph: rand(0, 6.28), s: rand(0.5, 1.4) };
    };
    while (st.sparks.length < target) {
      const sp = spawn();
      sp.life = rand(0, sp.max);
      st.sparks.push(sp);
    }
    if (st.sparks.length > target) st.sparks.length = Math.round(target);
    fadeTrails(ctx, env, 0.3);
    const hot = glowSprite(p.color2);
    const cool = glowSprite(p.color);
    ctx.globalCompositeOperation = "lighter";
    for (let i = 0; i < st.sparks.length; i++) {
      const k = st.sparks[i];
      k.life -= env.dt;
      if (k.life <= 0) {
        st.sparks[i] = spawn();
        continue;
      }
      const sp = k.v * p.speed * 260 * u * env.dt;
      const wob = Math.sin(env.t * 4 + k.ph) * 70 * u * env.dt;
      k.x += dx * sp - dy * wob;
      k.y += dy * sp + dx * wob;
      const r = k.life / k.max;
      const size = k.s * 16 * u * p.particleSize * (0.4 + 0.6 * r) * (0.7 + 0.3 * p.intensity);
      ctx.globalAlpha = Math.min(1, r * 1.3 * p.brightness);
      ctx.drawImage(r > 0.55 ? hot : cool, k.x - size / 2, k.y - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  },
};

// ── 11. Smoke ─────────────────────────────────────────────────────────────────────────────
interface Puff {
  x: number;
  y: number;
  r: number;
  v: number;
  rot: number;
  c: number;
}
const smoke: CanvasEffect = {
  init: () => ({ puffs: [] as Puff[] }),
  frame(ctx, s, env, p) {
    const st = s as { puffs: Puff[] };
    const { W, H } = env;
    const m = Math.min(W, H);
    fit(st.puffs, Math.min(40, 18 * p.density * Math.max(0.6, env.q)), () => ({ x: rand(0, W), y: rand(0, H), r: rand(0.25, 0.55) * m * p.particleSize, v: rand(0.3, 1), rot: rand(0, 6.28), c: Math.random() }));
    ctx.clearRect(0, 0, W, H);
    const dx = Math.cos(rad(p.direction));
    const dy = Math.sin(rad(p.direction));
    const a = glowSprite(p.color, true);
    const b = glowSprite(p.color2, true);
    for (const f of st.puffs) {
      f.x += dx * f.v * p.speed * m * 0.03 * env.dt;
      f.y += dy * f.v * p.speed * m * 0.03 * env.dt + Math.sin(env.t * 0.3 + f.rot) * m * 0.004 * env.dt;
      if (f.x < -f.r) f.x = W + f.r;
      if (f.x > W + f.r) f.x = -f.r;
      if (f.y < -f.r) f.y = H + f.r;
      if (f.y > H + f.r) f.y = -f.r;
      ctx.globalAlpha = Math.min(1, 0.22 * p.intensity * p.brightness);
      ctx.drawImage(f.c < 0.5 ? a : b, f.x - f.r, f.y - f.r, f.r * 2, f.r * 2);
    }
    ctx.globalAlpha = 1;
  },
};

// ── 14. Matrix ────────────────────────────────────────────────────────────────────────────
const GLYPHS = "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワン0123456789ABCDEF";
const matrix: CanvasEffect = {
  init: (env, p) => {
    const fs = Math.max(8, 24 * env.u * p.particleSize);
    const cols = Math.ceil(env.W / fs);
    return { fs, size: p.particleSize, cols: Array.from({ length: cols }, () => ({ y: rand(-env.H / fs, 0), v: rand(0.6, 1.4), on: Math.random() })) };
  },
  frame(ctx, s, env, p) {
    let st = s as { fs: number; size: number; cols: { y: number; v: number; on: number }[] };
    if (st.size !== p.particleSize) {
      Object.assign(st, matrix.init(env, p));
      st = s as typeof st;
    }
    const { H } = env;
    fadeTrails(ctx, env, 0.07);
    ctx.font = `${st.fs}px monospace`;
    ctx.textBaseline = "top";
    const up = Math.sin(rad(p.direction)) < 0;
    const rows = H / st.fs;
    const activeShare = Math.min(1, 0.45 * p.density) * Math.max(0.5, env.q);
    st.cols.forEach((c, i) => {
      if (c.on > activeShare) return;
      const prev = Math.floor(c.y);
      c.y += c.v * p.speed * 14 * env.dt;
      const row = Math.floor(c.y);
      if (row !== prev) {
        const y = (up ? rows - row : row) * st.fs;
        ctx.fillStyle = rgba(p.color2, p.brightness);
        ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], i * st.fs, y);
        ctx.fillStyle = rgba(p.color, 0.85 * p.brightness);
        ctx.fillText(GLYPHS[Math.floor(Math.random() * GLYPHS.length)], i * st.fs, y - (up ? -st.fs : st.fs));
      }
      if (c.y > rows + 5) {
        c.y = rand(-10, 0);
        c.v = rand(0.6, 1.4);
      }
    });
  },
};

// ── 15. Audio Reactive Particles ──────────────────────────────────────────────────────────
const audioParticles: CanvasEffect = {
  init: () => ({ pts: [] as { a: number; ph: number; k: number }[], e: 0, rot: 0 }),
  frame(ctx, s, env, p) {
    const st = s as { pts: { a: number; ph: number; k: number }[]; e: number; rot: number };
    const { W, H, u } = env;
    fit(st.pts, 200 * p.density * env.q, () => ({ a: rand(0, Math.PI * 2), ph: rand(0, 6.28), k: Math.random() }));
    st.e += (env.energy - st.e) * Math.min(1, env.dt * 8);
    st.rot += env.dt * p.speed * (0.25 + st.e);
    ctx.clearRect(0, 0, W, H);
    const cx = W / 2;
    const cy = H / 2;
    const R0 = Math.min(W, H) * 0.26;
    const idle = 0.12 + 0.08 * Math.sin(env.t * 2);
    const e = Math.min(1, (st.e + idle) * p.intensity);
    ctx.lineWidth = (2 + 6 * e) * u;
    ctx.strokeStyle = rgba(p.color, (0.25 + 0.5 * e) * p.brightness);
    ctx.beginPath();
    ctx.arc(cx, cy, R0 * (1 + 0.08 * e), 0, Math.PI * 2);
    ctx.stroke();
    const s1 = glowSprite(p.color);
    const s2 = glowSprite(p.color2);
    ctx.globalCompositeOperation = "lighter";
    for (const pt of st.pts) {
      const a = pt.a + st.rot * (0.5 + pt.k);
      const wave = Math.sin(pt.a * 6 + env.t * 3 + pt.ph) * 0.5 + 0.5;
      const r = R0 * (1.05 + pt.k * 0.5 + e * 0.6 * wave);
      const size = (6 + 22 * e * wave) * u * p.particleSize;
      ctx.globalAlpha = Math.min(1, (0.35 + 0.65 * wave) * p.brightness);
      ctx.drawImage(pt.k < 0.5 ? s1 : s2, cx + Math.cos(a) * r - size / 2, cy + Math.sin(a) * r - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  },
};

export const CANVAS_EFFECTS: Partial<Record<EffectId, CanvasEffect>> = {
  "neon-grid": neonGrid,
  "cyber-city": cyberCity,
  galaxy,
  starfield,
  "digital-rain": digitalRain,
  "rgb-waves": rgbWaves,
  "energy-particles": energyParticles,
  lightning,
  "fire-sparks": fireSparks,
  smoke,
  matrix,
  "audio-particles": audioParticles,
};
