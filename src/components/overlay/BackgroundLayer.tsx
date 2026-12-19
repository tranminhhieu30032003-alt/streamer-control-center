"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { OverlayConfig } from "@/lib/overlay/config";

type Bg = OverlayConfig["background"];
type Perf = OverlayConfig["performance"];

export function BackgroundLayer({ bg, perf }: { bg: Bg; perf: Perf }) {
  if (bg.effect === "none") return null;
  const style = {
    "--c1": bg.color,
    "--c2": bg.secondaryColor,
    "--speed": String(bg.speed),
    opacity: bg.opacity,
  } as CSSProperties;
  return (
    <div className="ov-layer" style={style} data-effect={bg.effect}>
      {bg.effect === "neon-grid" && (
        <>
          <div className="bg-grid-glow" />
          <div className="bg-grid" />
        </>
      )}
      {bg.effect === "gradient-pulse" && <div className="bg-pulse" />}
      {bg.effect === "starfield" && <Starfield bg={bg} perf={perf} />}
    </div>
  );
}

/** Canvas starfield with FPS cap, DPR cap and reduced-motion support. */
function Starfield({ bg, perf }: { bg: Bg; perf: Perf }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    let w = 0;
    let h = 0;
    const resize = () => {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const count = Math.min(220, Math.round((w * h) / 9000));
    const stars = Array.from({ length: count }, () => ({
      x: Math.random() * 2 - 1,
      y: Math.random() * 2 - 1,
      z: Math.random(),
    }));
    const reduced = perf.reducedMotion || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frameMs = 1000 / perf.fpsLimit;
    let last = 0;
    let raf = 0;

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < frameMs) return;
      const dt = Math.min(100, t - last) / 1000;
      last = t;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        if (!reduced) {
          s.z -= dt * 0.25 * bg.speed;
          if (s.z <= 0.02) {
            s.x = Math.random() * 2 - 1;
            s.y = Math.random() * 2 - 1;
            s.z = 1;
          }
        }
        const px = w / 2 + (s.x / s.z) * (w / 2);
        const py = h / 2 + (s.y / s.z) * (h / 2);
        if (px < 0 || px > w || py < 0 || py > h) continue;
        const r = (1 - s.z) * 2.4 + 0.3;
        ctx.globalAlpha = 1 - s.z;
        ctx.fillStyle = s.z < 0.4 ? bg.secondaryColor : bg.color;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };
    raf = requestAnimationFrame(draw);
    // Pause entirely when the page is hidden.
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [bg.color, bg.secondaryColor, bg.speed, perf.fpsLimit, perf.reducedMotion]);

  return <canvas ref={ref} style={{ width: "100%", height: "100%", display: "block" }} />;
}
