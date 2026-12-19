"use client";

import { useRef, useState, type PointerEvent as RPointerEvent } from "react";
import type { ResolvedOverlayConfig } from "@/lib/overlay/config";
import type { OverlayElement } from "@/lib/overlay/elements";
import { OverlayStage } from "@/components/overlay/OverlayStage";
import { HANDLES, resizeBox, rotationTo, snapMove, type Guides } from "./geometry";

export type Tool = "select" | "move" | "resize" | "text" | "image" | "video" | "widget" | "effects";

type Drag =
  | { kind: "move"; id: string; start: OverlayElement; px: number; py: number; before: OverlayElement[] }
  | { kind: "resize"; id: string; start: OverlayElement; sx: number; sy: number; px: number; py: number; before: OverlayElement[] }
  | { kind: "rotate"; id: string; start: OverlayElement; before: OverlayElement[] };

/**
 * Visual canvas editor. The stage renders the real overlay (same components as the public
 * overlay page); a transparent hit layer on top handles selection, drag, resize and rotate.
 */
export function StudioCanvas({
  config,
  width,
  height,
  scale,
  tool,
  selectedId,
  showEffects,
  animNonce,
  onSelect,
  onLive,
  onCommit,
  onAddText,
}: {
  config: ResolvedOverlayConfig;
  width: number;
  height: number;
  scale: number;
  tool: Tool;
  selectedId: string | null;
  showEffects: boolean;
  animNonce: number;
  onSelect: (id: string | null) => void;
  /** Live update during a drag (no history entry). */
  onLive: (elements: OverlayElement[]) => void;
  /** Gesture finished: `before` is pushed to the undo history. */
  onCommit: (elements: OverlayElement[], before: OverlayElement[]) => void;
  onAddText: (x: number, y: number) => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** Latest elements produced by the current gesture (props lag one render behind pointer events). */
  const live = useRef<OverlayElement[] | null>(null);
  const [guides, setGuides] = useState<Guides>({ v: [], h: [] });
  const elements = config.layout.elements;
  const selected = elements.find((e) => e.id === selectedId) ?? null;
  const showHandles = selected && !selected.locked && (tool === "select" || tool === "resize");

  const toCanvas = (e: { clientX: number; clientY: number }) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const replace = (el: OverlayElement) => elements.map((x) => (x.id === el.id ? el : x));

  function startMove(e: RPointerEvent, el: OverlayElement) {
    e.stopPropagation();
    if (tool === "text") {
      const p = toCanvas(e);
      onAddText(p.x, p.y);
      return;
    }
    onSelect(el.id);
    if (el.locked || tool === "resize") return;
    const p = toCanvas(e);
    drag.current = { kind: "move", id: el.id, start: el, px: p.x, py: p.y, before: elements };
    (e.target as Element).setPointerCapture(e.pointerId);
  }

  function startResize(e: RPointerEvent, sx: number, sy: number) {
    e.stopPropagation();
    if (!selected) return;
    const p = toCanvas(e);
    drag.current = { kind: "resize", id: selected.id, start: selected, sx, sy, px: p.x, py: p.y, before: elements };
    (e.target as Element).setPointerCapture(e.pointerId);
  }

  function startRotate(e: RPointerEvent) {
    e.stopPropagation();
    if (!selected) return;
    drag.current = { kind: "rotate", id: selected.id, start: selected, before: elements };
    (e.target as Element).setPointerCapture(e.pointerId);
  }

  function emit(next: OverlayElement[]) {
    live.current = next;
    onLive(next);
  }

  function onMove(e: RPointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = toCanvas(e);
    if (d.kind === "move") {
      const raw = { ...d.start, x: d.start.x + (p.x - d.px), y: d.start.y + (p.y - d.py) };
      const others = elements.filter((x) => x.id !== d.id && x.visible);
      const snapped = e.altKey ? { x: Math.round(raw.x), y: Math.round(raw.y), guides: { v: [], h: [] } } : snapMove(raw, others, width, height, 6 / scale);
      setGuides(snapped.guides);
      emit(replace({ ...d.start, x: snapped.x, y: snapped.y }));
    } else if (d.kind === "resize") {
      const box = resizeBox(d.start, d.sx, d.sy, p.x - d.px, p.y - d.py, e.shiftKey);
      emit(replace({ ...d.start, ...box }));
    } else {
      emit(replace({ ...d.start, rotation: rotationTo(d.start, p.x, p.y, e.shiftKey) }));
    }
  }

  function onUp() {
    const d = drag.current;
    const next = live.current;
    drag.current = null;
    live.current = null;
    setGuides({ v: [], h: [] });
    if (d && next) onCommit(next, d.before);
  }

  function onBackground(e: RPointerEvent) {
    if (tool === "text") {
      const p = toCanvas(e);
      onAddText(p.x, p.y);
      return;
    }
    onSelect(null);
  }

  const cursor = tool === "text" ? "text" : tool === "move" ? "move" : "default";
  return (
    <div
      ref={stageRef}
      className="relative shrink-0 select-none rounded-lg border border-line shadow-[0_0_40px_-10px_rgb(0_229_255/0.25)]"
      style={{
        width: width * scale,
        height: height * scale,
        cursor,
        backgroundColor: "#141b2b",
        backgroundImage:
          "linear-gradient(45deg,#1b2336 25%,transparent 25%),linear-gradient(-45deg,#1b2336 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#1b2336 75%),linear-gradient(-45deg,transparent 75%,#1b2336 75%)",
        backgroundSize: "24px 24px",
        backgroundPosition: "0 0,0 12px,12px -12px,-12px 0",
      }}
      onPointerDown={onBackground}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      data-testid="studio-canvas"
    >
      {/* Only the rendered overlay is clipped; selection handles stay usable past the canvas edge. */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
        <OverlayStage config={config} width={width} height={height} scale={scale} editor animNonce={animNonce} showBackground={showEffects} />
      </div>

      {/* hit targets, bottom → top so later elements win */}
      {elements.map((el) => (
        <div
          key={el.id}
          data-hit={el.id}
          onPointerDown={(e) => startMove(e, el)}
          className="absolute"
          style={{
            left: el.x * scale,
            top: el.y * scale,
            width: el.w * scale,
            height: el.h * scale,
            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
            cursor: el.locked ? "not-allowed" : tool === "resize" ? "default" : tool === "text" ? "text" : "move",
            outline: el.id === selectedId ? "none" : undefined,
          }}
        />
      ))}

      {guides.v.map((x) => (
        <div key={`v${x}`} className="pointer-events-none absolute top-0 bottom-0 w-px bg-pink" style={{ left: x * scale }} />
      ))}
      {guides.h.map((y) => (
        <div key={`h${y}`} className="pointer-events-none absolute left-0 right-0 h-px bg-pink" style={{ top: y * scale }} />
      ))}

      {selected && (
        <div
          className="pointer-events-none absolute"
          style={{
            left: selected.x * scale,
            top: selected.y * scale,
            width: selected.w * scale,
            height: selected.h * scale,
            transform: selected.rotation ? `rotate(${selected.rotation}deg)` : undefined,
            outline: `1.5px ${selected.locked ? "dashed" : "solid"} #00E5FF`,
            boxShadow: "0 0 0 1px rgb(0 0 0 / 0.5)",
          }}
          data-testid="selection"
        >
          {showHandles && (
            <>
              {HANDLES.map((h) => (
                <span
                  key={h.id}
                  data-handle={h.id}
                  onPointerDown={(e) => startResize(e, h.sx, h.sy)}
                  className="pointer-events-auto absolute h-2.5 w-2.5 rounded-sm border border-cyan bg-bg"
                  style={{ left: `${((h.sx + 1) / 2) * 100}%`, top: `${((h.sy + 1) / 2) * 100}%`, transform: "translate(-50%,-50%)", cursor: h.cursor }}
                />
              ))}
              <span className="absolute left-1/2 h-5 w-px -translate-x-1/2 bg-cyan" style={{ top: -20 }} />
              <span
                data-handle="rotate"
                onPointerDown={startRotate}
                className="pointer-events-auto absolute left-1/2 h-3 w-3 -translate-x-1/2 rounded-full border border-cyan bg-cyan/30"
                style={{ top: -26, cursor: "grab" }}
                title="Xoay (Shift: bước 15°)"
              />
            </>
          )}
        </div>
      )}
    </div>
  );
}
