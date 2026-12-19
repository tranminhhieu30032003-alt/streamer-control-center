import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, publicBaseUrl, rateLimit, readJson, route } from "@/server/http";
import { applySnapshot, ownedOverlay } from "@/server/overlays/content";
import { getOverlay } from "@/server/overlays/service";
import { OVERLAY_PRESETS, buildTemplate } from "@/lib/overlay/templates";

/** Applies a built-in preset or a saved template to an overlay (replaces background + layout). */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/overlays/[id]/apply">) => {
  const { user } = await requireUser(req);
  rateLimit("overlay-apply", user.id, 60, 60_000);
  const { id } = await ctx.params;
  const input = await readJson(req, z.object({ source: z.enum(["preset", "template"]), id: z.string().max(60) }));
  const o = await ownedOverlay(user.id, id);
  if (input.source === "preset") {
    const preset = OVERLAY_PRESETS.find((p) => p.id === input.id);
    if (!preset) throw new HttpError(404, "not_found", "Preset không tồn tại");
    await applySnapshot(user.id, id, buildTemplate(preset, o.width, o.height), { width: o.width, height: o.height }, null);
  } else {
    const t = await db().template.findFirst({ where: { id: input.id, userId: user.id } });
    if (!t) throw new HttpError(404, "not_found", "Template không tồn tại");
    await applySnapshot(user.id, id, t.data, { width: t.width, height: t.height }, null);
  }
  return json({ baseUrl: publicBaseUrl(req), overlay: await getOverlay(user.id, id) });
});
