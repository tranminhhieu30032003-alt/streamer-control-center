"use client";

import { useEffect, useRef } from "react";
import { EFFECTS, type EffectLayer } from "@/lib/overlay/effects";
import { modeLimits, useRender } from "../RenderContext";
import { CANVAS_EFFECTS, type FxEnv } from "./canvas-effects";
import { readEnergy } from "./energy";
import { getQuality, subscribe } from "./ticker";
import { ShaderEffect, hasShader } from "./webgl-effects";

/** Renders one effect layer into its own canvas, driven by the shared ticker. */
export function EffectCanvas({ layer, radius = 0 }: { layer: EffectLayer; radius?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { displayScale, perf, paused } = useRender();
  const { mode, fpsLimit, reducedMotion } = perf;
  const layerRef = useRef(layer);
  const pausedRef = useRef(paused);
  useEffect(() => {
    layerRef.current = layer;
    pausedRef.current = paused;
  });

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const limits = modeLimits({ mode, fpsLimit, reducedMotion, autoReduce: true });
    const reduced = reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const shader = EFFECTS[layer.effect].engine === "webgl" && hasShader(layer.effect);
    const dpr = Math.min(window.devicePixelRatio || 1, limits.dpr);
    const resScale = limits.res * (shader ? 0.5 : 1);

    let W = 0;
    let H = 0;
    const measure = () => {
      const s = Math.max(0.05, displayScale * dpr * resScale);
      W = Math.max(2, Math.min(2048, Math.round(canvas.clientWidth * s)));
      H = Math.max(2, Math.min(2048, Math.round(canvas.clientHeight * s)));
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
        return true;
      }
      return false;
    };
    measure();

    let gl: ShaderEffect | null = null;
    let ctx: CanvasRenderingContext2D | null = null;
    const fx = CANVAS_EFFECTS[layer.effect];
    let state: unknown = null;
    try {
      if (shader) gl = new ShaderEffect(canvas, layer.effect);
      else ctx = canvas.getContext("2d");
    } catch {
      gl = null; // WebGL unavailable: layer stays empty rather than breaking the overlay
    }
    // Diagnostics for ?debug and automated tests (cheap: written every 30 frames).
    canvas.dataset.engine = gl ? "webgl" : ctx ? "2d" : "none";
    const env: FxEnv = { W, H, u: Math.min(W, H) / 1000, t: 0, dt: 0, q: 1, energy: 0 };
    const ro = new ResizeObserver(() => {
      if (measure()) state = null;
    });
    ro.observe(canvas);

    let frames = 0;
    const sub = subscribe(
      (tMs, dt) => {
        const p = layerRef.current;
        if (!p.enabled) return;
        if (pausedRef.current && frames > 0) return;
        if (reduced && frames > 2) return; // reduced motion: draw a still frame only
        frames++;
        if (frames % 30 === 1) canvas.dataset.frames = String(frames);
        env.W = W;
        env.H = H;
        env.u = Math.min(W, H) / 1000;
        env.dt = reduced ? 0.016 : dt;
        env.t += env.dt;
        env.q = Math.min(limits.maxQuality, getQuality());
        env.energy = readEnergy(tMs);
        if (gl) gl.frame(W, H, env.dt, p);
        else if (ctx && fx) {
          if (state === null) state = fx.init(env, p);
          fx.frame(ctx, state, env, p);
        }
      },
      reduced ? 4 : limits.fps,
    );
    return () => {
      sub.stop();
      ro.disconnect();
      gl?.dispose();
    };
  }, [layer.effect, displayScale, mode, fpsLimit, reducedMotion]);

  return (
    <canvas
      ref={ref}
      data-effect={layer.effect}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        display: layer.enabled ? "block" : "none",
        opacity: layer.opacity,
        filter: layer.blur ? `blur(${layer.blur}px)` : undefined,
        borderRadius: radius || undefined,
        pointerEvents: "none",
      }}
    />
  );
}

/** Full-canvas stack of background layers. */
export function BackgroundStack({ layers, enabled }: { layers: EffectLayer[]; enabled: boolean }) {
  if (!enabled || layers.length === 0) return null;
  return (
    <div className="ov-bg" data-bg={layers.filter((l) => l.enabled).map((l) => l.effect).join(",")}>
      {layers.map((l) => (
        <EffectCanvas key={l.id} layer={l} />
      ))}
    </div>
  );
}
