import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, publicBaseUrl, readJson, route } from "@/server/http";
import { getOverlay } from "@/server/overlays/service";
import { publish } from "@/server/realtime/bus";
import {
  dimensionSchema,
  mergeOverlayConfig,
  normalizeOverlayConfig,
  overlayConfigPatchSchema,
  resolveLayout,
  scaleLayout,
} from "@/lib/overlay/config";

type Ctx = RouteContext<"/api/overlays/[id]">;

export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const overlay = await getOverlay(user.id, (await ctx.params).id);
  if (!overlay) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  return json({ baseUrl: publicBaseUrl(req), overlay });
});

const patchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  width: dimensionSchema.optional(),
  height: dimensionSchema.optional(),
  config: overlayConfigPatchSchema.optional(),
});

/** Updates an overlay; every change bumps `version` and is pushed to open overlays in realtime. */
export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { id } = await ctx.params;
  const input = await readJson(req, patchSchema);
  const current = await db().overlay.findFirst({ where: { id, userId: user.id } });
  if (!current) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  let config = input.config ? mergeOverlayConfig(normalizeOverlayConfig(current.config), input.config) : undefined;
  // Resolution change without an explicit new layout: rescale the existing elements.
  const newW = input.width ?? current.width;
  const newH = input.height ?? current.height;
  if ((newW !== current.width || newH !== current.height) && !input.config?.layout) {
    const base = resolveLayout(current.kind, current.width, current.height, config ?? normalizeOverlayConfig(current.config));
    config = { ...base, layout: scaleLayout(base.layout, current.width, current.height, newW, newH) };
  }
  const updated = await db().overlay.update({
    where: { id },
    data: {
      name: input.name,
      width: input.width,
      height: input.height,
      ...(config ? { config } : {}),
      version: { increment: 1 },
    },
  });
  await publish({ kind: "config", userId: user.id, overlayId: id, version: updated.version });
  return json({ baseUrl: publicBaseUrl(req), overlay: await getOverlay(user.id, id) });
});

export const DELETE = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { id } = await ctx.params;
  const { count } = await db().overlay.deleteMany({ where: { id, userId: user.id } });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  await publish({ kind: "overlay-deleted", userId: user.id, overlayId: id });
  return json({ ok: true });
});
