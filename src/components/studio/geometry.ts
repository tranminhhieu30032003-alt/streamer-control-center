import type { OverlayElement } from "@/lib/overlay/elements";

export type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
export const HANDLES: { id: Handle; sx: -1 | 0 | 1; sy: -1 | 0 | 1; cursor: string }[] = [
  { id: "nw", sx: -1, sy: -1, cursor: "nwse-resize" },
  { id: "n", sx: 0, sy: -1, cursor: "ns-resize" },
  { id: "ne", sx: 1, sy: -1, cursor: "nesw-resize" },
  { id: "e", sx: 1, sy: 0, cursor: "ew-resize" },
  { id: "se", sx: 1, sy: 1, cursor: "nwse-resize" },
  { id: "s", sx: 0, sy: 1, cursor: "ns-resize" },
  { id: "sw", sx: -1, sy: 1, cursor: "nesw-resize" },
  { id: "w", sx: -1, sy: 0, cursor: "ew-resize" },
];

type Box = Pick<OverlayElement, "x" | "y" | "w" | "h" | "rotation">;
const MIN = 8;

/**
 * Resizes a (possibly rotated) box by dragging one handle: the opposite edge/corner stays fixed.
 * dx/dy are pointer deltas in canvas pixels. keepRatio locks the aspect ratio (Shift).
 */
export function resizeBox(start: Box, sx: number, sy: number, dx: number, dy: number, keepRatio: boolean): Pick<Box, "x" | "y" | "w" | "h"> {
  const r = (start.rotation * Math.PI) / 180;
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;
  let w = sx ? Math.max(MIN, start.w + sx * lx) : start.w;
  let h = sy ? Math.max(MIN, start.h + sy * ly) : start.h;
  if (keepRatio && sx && sy) {
    const ratio = start.w / start.h;
    if (w / start.w > h / start.h) h = w / ratio;
    else w = h * ratio;
  }
  const dcx = (sx * (w - start.w)) / 2;
  const dcy = (sy * (h - start.h)) / 2;
  const cx = start.x + start.w / 2 + dcx * cos - dcy * sin;
  const cy = start.y + start.h / 2 + dcx * sin + dcy * cos;
  return { x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w: Math.round(w), h: Math.round(h) };
}

/** Rotation (degrees) so the box's top points at the pointer. snap → 15° steps. */
export function rotationTo(box: Box, px: number, py: number, snap: boolean): number {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  let deg = (Math.atan2(py - cy, px - cx) * 180) / Math.PI + 90;
  if (snap) deg = Math.round(deg / 15) * 15;
  deg = ((deg + 540) % 360) - 180;
  return Math.round(deg * 10) / 10;
}

export interface Guides {
  v: number[];
  h: number[];
}

/** Snaps a moving box to canvas edges/centre and to other elements' edges/centres. */
export function snapMove(box: Box, others: Box[], W: number, H: number, threshold: number): { x: number; y: number; guides: Guides } {
  const xs = [0, W / 2, W];
  const ys = [0, H / 2, H];
  for (const o of others) {
    xs.push(o.x, o.x + o.w / 2, o.x + o.w);
    ys.push(o.y, o.y + o.h / 2, o.y + o.h);
  }
  const pick = (pos: number, size: number, targets: number[]) => {
    let best: { delta: number; line: number } | null = null;
    for (const anchor of [0, size / 2, size]) {
      for (const t of targets) {
        const delta = t - (pos + anchor);
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, line: t };
      }
    }
    return best;
  };
  const bx = box.rotation ? null : pick(box.x, box.w, xs);
  const by = box.rotation ? null : pick(box.y, box.h, ys);
  return {
    x: Math.round(box.x + (bx?.delta ?? 0)),
    y: Math.round(box.y + (by?.delta ?? 0)),
    guides: { v: bx ? [bx.line] : [], h: by ? [by.line] : [] },
  };
}
