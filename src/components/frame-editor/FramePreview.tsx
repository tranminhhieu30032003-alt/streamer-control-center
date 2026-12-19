"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ResolvedOverlayConfig } from "@/lib/overlay/config";
import { ASPECT_RATIO, clampGame, frameAreas, type GameArea } from "@/lib/overlay/frame";
import { LiveBus, LiveBusCtx } from "@/components/overlay/LiveBus";
import { OverlayStage } from "@/components/overlay/OverlayStage";
import { bumpEnergy } from "@/components/overlay/effects/energy";
import { useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";

/**
 * Live preview of the frame (same renderer as the overlay URL) with drag / resize handles for the
 * gameplay window. Realtime events of the account (e.g. simulator gifts) reach the preview too.
 */
export function FramePreview({
  config,
  width,
  height,
  editing,
  paused,
  replay,
  showSampleGame,
  audioTest,
  onGame,
}: {
  config: ResolvedOverlayConfig;
  width: number;
  height: number;
  editing: boolean;
  paused: boolean;
  replay: number;
  showSampleGame: boolean;
  audioTest: boolean;
  onGame: (g: GameArea, commit: boolean) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const bus = useMemo(() => new LiveBus(), []);
  const frame = config.frame!;
  const { game } = frameAreas(frame, width, height);

  useRealtimeMessages((m) => {
    if (m.t === "event") {
      if (m.event.type === "GIFT") bumpEnergy(0.7);
      bus.emit({ kind: "event", event: m.event });
    }
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const maxH = Math.max(360, Math.min(window.innerHeight - 220, 900));
      setScale(Math.min(el.clientWidth / width, maxH / height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  const drag = useRef<{ mode: "move" | "resize"; sx: number; sy: number; g: GameArea } | null>(null);
  function start(e: React.PointerEvent, mode: "move" | "resize") {
    e.preventDefault();
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, g: { ...frame.game, ...game } };
  }
  function move(e: React.PointerEvent, commit = false) {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / scale;
    const dy = (e.clientY - d.sy) / scale;
    let next: GameArea;
    if (d.mode === "move") next = { ...d.g, x: d.g.x + dx, y: d.g.y + dy };
    else {
      const w = d.g.w + dx * 2;
      const ratio = d.g.aspect === "custom" ? null : ASPECT_RATIO[d.g.aspect];
      next = { ...d.g, x: d.g.x - dx, w, h: ratio ? w / ratio : d.g.h + dy };
    }
    onGame(clampGame(next, width, height), commit);
    if (commit) drag.current = null;
  }

  return (
    <div ref={box} className="w-full" data-testid="frame-preview">
      <div
        className="relative mx-auto overflow-hidden rounded-xl border border-line"
        style={{
          width: width * scale,
          height: height * scale,
          backgroundColor: "#1a2133",
          backgroundImage:
            "linear-gradient(45deg,#232c42 25%,transparent 25%),linear-gradient(-45deg,#232c42 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#232c42 75%),linear-gradient(-45deg,transparent 75%,#232c42 75%)",
          backgroundSize: "20px 20px",
          backgroundPosition: "0 0,0 10px,10px -10px,-10px 0",
        }}
      >
        {showSampleGame && (
          // preview helper only – stands in for the streamer's real game capture in LIVE Studio
          <div
            className="absolute flex items-center justify-center text-center text-[11px] font-semibold uppercase tracking-widest text-white/50"
            style={{
              left: game.x * scale,
              top: game.y * scale,
              width: game.w * scale,
              height: game.h * scale,
              background: "linear-gradient(135deg,#1f3b2a,#2d4f6b 45%,#3a2d5f)",
            }}
          >
            Nguồn game của bạn
            <br />
            (chỉ hiện trong xem trước)
          </div>
        )}
        <div className="absolute left-0 top-0 origin-top-left" style={{ width, height }}>
          <LiveBusCtx.Provider value={bus}>
            <OverlayStage key={replay} config={config} width={width} height={height} scale={scale} editor paused={paused} frameAudioTest={audioTest} showBackground />
          </LiveBusCtx.Provider>
        </div>
        {editing && (
          <div
            data-testid="game-rect"
            className="absolute cursor-move border-2 border-dashed border-green/80 bg-green/5"
            style={{ left: game.x * scale, top: game.y * scale, width: game.w * scale, height: game.h * scale }}
            onPointerDown={(e) => start(e, "move")}
            onPointerMove={(e) => move(e)}
            onPointerUp={(e) => move(e, true)}
          >
            <span className="pointer-events-none absolute left-1 top-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] text-green">
              GAMEPLAY {game.w}×{game.h} · kéo để di chuyển
            </span>
            <span
              data-testid="game-resize"
              className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-green bg-bg"
              onPointerDown={(e) => start(e, "resize")}
              onPointerMove={(e) => move(e)}
              onPointerUp={(e) => move(e, true)}
            />
          </div>
        )}
      </div>
      <p className="mt-2 text-center text-[11px] text-muted">
        {width} × {height} · {(scale * 100).toFixed(0)}% · ô caro = trong suốt
      </p>
    </div>
  );
}
