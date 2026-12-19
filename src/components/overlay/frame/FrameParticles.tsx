"use client";

import { useEffect, useRef } from "react";
import { particleBudget, type FrameParticles as ParticleCfg, type Rect } from "@/lib/overlay/frame";
import { glowSprite, rgba } from "../effects/color";
import { getQuality, subscribe } from "../effects/ticker";
import { modeLimits, useRender } from "../RenderContext";
import { frameFx } from "./fx-state";

interface P {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  ph: number;
  c: 0 | 1;
}

const rand = (a = 0, b = 1) => a + Math.random() * (b - a);

/** Base speed in canvas px / s for each particle type. */
const BASE_SPEED: Record<ParticleCfg["type"], number> = {
  floating: 22,
  "magic-dust": 14,
  stars: 4,
  sparks: 190,
  fireflies: 18,
  embers: 60,
  snow: 55,
};

function spawn(p: P | null, cfg: ParticleCfg, w: number, h: number, anywhere: boolean): P {
  const ang = (cfg.direction * Math.PI) / 180;
  const sp = BASE_SPEED[cfg.type] * cfg.speed * rand(0.6, 1.3);
  const n: P = p ?? ({} as P);
  n.x = rand(0, w);
  n.y = rand(0, h);
  if (!anywhere && cfg.type !== "stars" && cfg.type !== "fireflies" && cfg.type !== "magic-dust") {
    // enter from the upstream edge so the flow looks continuous
    const dx = Math.cos(ang);
    const dy = Math.sin(ang);
    if (Math.abs(dy) >= Math.abs(dx)) n.y = dy > 0 ? -10 : h + 10;
    else n.x = dx > 0 ? -10 : w + 10;
  }
  n.vx = Math.cos(ang) * sp;
  n.vy = Math.sin(ang) * sp;
  n.age = anywhere ? rand(0, 1) : 0;
  n.life = cfg.type === "sparks" ? rand(0.5, 1.2) : cfg.type === "embers" ? rand(2, 4) : rand(4, 9);
  if (anywhere) n.age *= n.life;
  n.size = rand(0.6, 1.4) * cfg.size;
  n.ph = rand(0, Math.PI * 2);
  n.c = Math.random() < 0.35 ? 1 : 0;
  return n;
}

function star4(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.quadraticCurveTo(x, y, x, y + r);
  ctx.quadraticCurveTo(x, y, x - r, y);
  ctx.quadraticCurveTo(x, y, x, y - r);
  ctx.fill();
}

/**
 * Particle layer for one frame area. Driven by the shared ticker (one RAF for the whole page),
 * capped by the performance mode and the adaptive quality factor, boosted by gift reactions and
 * by the real audio level when audio reaction is on.
 */
export function FrameParticles({ rect, cfg, share, paused, audio }: { rect: Rect; cfg: ParticleCfg; share: number; paused: boolean; audio: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { displayScale, perf } = useRender();
  const live = useRef({ cfg, share, paused, audio });
  useEffect(() => {
    live.current = { cfg, share, paused, audio };
  });

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const limits = modeLimits(perf);
    const reduced = perf.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, limits.dpr);
    const s = Math.max(0.05, displayScale * dpr * limits.res);
    canvas.width = Math.max(2, Math.min(2048, Math.round(rect.w * s)));
    canvas.height = Math.max(2, Math.min(2048, Math.round(rect.h * s)));
    const parts: P[] = [];
    let frames = 0;
    let t = 0;

    const sub = subscribe(
      (_ms, dtRaw) => {
        const { cfg: c, share: sh, paused: pz, audio: au } = live.current;
        if (pz && frames > 0) return;
        if (reduced && frames > 2) return;
        frames++;
        const dt = reduced ? 0.016 : dtRaw;
        t += dt;
        frameFx.boost = Math.max(0, frameFx.boost - dt * 0.2);
        const a = au ? frameFx.audio : 0;
        const boost = 1 + frameFx.boost * 1.2 + a * 0.8;
        const target = Math.round(particleBudget(c.count * sh, perf.mode) * Math.min(limits.maxQuality, getQuality()) * Math.min(2, 1 + frameFx.boost));
        while (parts.length < target) parts.push(spawn(null, c, rect.w, rect.h, true));
        if (parts.length > target) parts.length = target;
        if (frames % 30 === 1) {
          canvas.dataset.frames = String(frames);
          canvas.dataset.count = String(parts.length);
        }

        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.setTransform(s, 0, 0, s, 0, 0);
        ctx.globalCompositeOperation = "lighter";
        const sprites = [glowSprite(c.color), glowSprite(c.color2)];
        const soft = [glowSprite(c.color, true), glowSprite(c.color2, true)];
        const k = dt * boost;

        for (const p of parts) {
          p.age += dt;
          switch (c.type) {
            case "fireflies":
              p.vx += rand(-30, 30) * dt * c.speed;
              p.vy += rand(-30, 30) * dt * c.speed;
              p.vx *= 0.98;
              p.vy *= 0.98;
              p.x += p.vx * k;
              p.y += p.vy * k;
              break;
            case "magic-dust":
              p.x += (p.vx + Math.sin(t * 0.8 + p.ph) * 10) * k;
              p.y += (p.vy + Math.cos(t * 0.6 + p.ph) * 6) * k;
              break;
            case "embers":
            case "snow":
            case "floating":
              p.x += (p.vx + Math.sin(t * 1.3 + p.ph) * (c.type === "embers" ? 18 : 12)) * k;
              p.y += p.vy * k;
              break;
            default:
              p.x += p.vx * k;
              p.y += p.vy * k;
          }
          const out = p.x < -30 || p.x > rect.w + 30 || p.y < -30 || p.y > rect.h + 30;
          if (out || p.age > p.life) spawn(p, c, rect.w, rect.h, c.type === "stars" || c.type === "fireflies" || c.type === "magic-dust" || p.age > p.life);
          const life = p.age / p.life;
          const fade = Math.min(1, life * 5, (1 - life) * 4);
          const alpha = Math.max(0, fade) * c.opacity;
          if (alpha <= 0.01) continue;
          const sz = p.size;
          switch (c.type) {
            case "stars": {
              const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 2 + p.ph));
              ctx.globalAlpha = alpha * tw;
              ctx.fillStyle = p.c ? c.color2 : c.color;
              star4(ctx, p.x, p.y, 7 * sz);
              ctx.drawImage(sprites[p.c], p.x - 9 * sz, p.y - 9 * sz, 18 * sz, 18 * sz);
              break;
            }
            case "sparks": {
              const len = 0.06;
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = rgba(p.c ? c.color2 : c.color, 0.9);
              ctx.lineWidth = 2 * sz;
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x - p.vx * len, p.y - p.vy * len);
              ctx.stroke();
              ctx.drawImage(sprites[p.c], p.x - 6 * sz, p.y - 6 * sz, 12 * sz, 12 * sz);
              break;
            }
            case "fireflies": {
              const blink = Math.max(0, Math.sin(t * 1.7 + p.ph));
              ctx.globalAlpha = alpha * (0.2 + 0.8 * blink);
              ctx.drawImage(soft[p.c], p.x - 16 * sz, p.y - 16 * sz, 32 * sz, 32 * sz);
              ctx.drawImage(sprites[p.c], p.x - 5 * sz, p.y - 5 * sz, 10 * sz, 10 * sz);
              break;
            }
            case "embers": {
              const r = (1 - life * 0.6) * 9 * sz;
              ctx.globalAlpha = alpha * (0.7 + 0.3 * Math.sin(t * 9 + p.ph));
              ctx.drawImage(sprites[life > 0.5 ? 1 : 0], p.x - r, p.y - r, r * 2, r * 2);
              break;
            }
            case "snow": {
              ctx.globalAlpha = alpha * 0.85;
              ctx.drawImage(soft[p.c], p.x - 7 * sz, p.y - 7 * sz, 14 * sz, 14 * sz);
              break;
            }
            case "magic-dust": {
              const tw = 0.3 + 0.7 * Math.abs(Math.sin(t * 3 + p.ph));
              ctx.globalAlpha = alpha * tw;
              ctx.drawImage(sprites[p.c], p.x - 5 * sz, p.y - 5 * sz, 10 * sz, 10 * sz);
              break;
            }
            default: {
              ctx.globalAlpha = alpha * 0.8;
              ctx.drawImage(soft[p.c], p.x - 12 * sz, p.y - 12 * sz, 24 * sz, 24 * sz);
            }
          }
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "source-over";
      },
      reduced ? 4 : limits.fps,
    );
    return () => sub.stop();
  }, [rect.w, rect.h, displayScale, perf]);

  return (
    <canvas
      ref={ref}
      className="gf-particles"
      data-frame-particles={cfg.type}
      style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, pointerEvents: "none" }}
    />
  );
}
