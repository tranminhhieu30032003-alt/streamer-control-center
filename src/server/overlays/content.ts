import {
  normalizeOverlayConfig,
  resolveLayout,
  scaleLayout,
  snapshotSchema,
  type OverlaySnapshot,
} from "@/lib/overlay/config";
import { db } from "../db";
import { HttpError } from "../http";
import { publish } from "../realtime/bus";

/** Loads an overlay owned by the user or throws 404. */
export async function ownedOverlay(userId: string, overlayId: string) {
  const o = await db().overlay.findFirst({ where: { id: overlayId, userId } });
  if (!o) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  return o;
}

/** Current content (background + layout) of an overlay as a snapshot. */
export async function snapshotOf(userId: string, overlayId: string) {
  const o = await ownedOverlay(userId, overlayId);
  const cfg = resolveLayout(o.kind, o.width, o.height, normalizeOverlayConfig(o.config));
  return { snapshot: { background: cfg.background, layout: cfg.layout } as OverlaySnapshot, width: o.width, height: o.height };
}

/**
 * Replaces an overlay's background + layout with a snapshot (rescaled to the overlay's canvas),
 * bumps the version and pushes the change to every open renderer.
 */
export async function applySnapshot(
  userId: string,
  overlayId: string,
  raw: unknown,
  from: { width: number; height: number },
  activeSceneId: string | null,
) {
  const o = await ownedOverlay(userId, overlayId);
  const snap = snapshotSchema.parse(raw);
  const layout =
    from.width === o.width && from.height === o.height ? snap.layout : scaleLayout(snap.layout, from.width, from.height, o.width, o.height);
  const current = normalizeOverlayConfig(o.config);
  const updated = await db().overlay.update({
    where: { id: o.id },
    data: { config: { ...current, background: snap.background, layout } as object, version: { increment: 1 }, activeSceneId },
  });
  await publish({ kind: "config", userId, overlayId: o.id, version: updated.version });
  return updated;
}
