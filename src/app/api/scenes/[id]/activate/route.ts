import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";
import { applySnapshot } from "@/server/overlays/content";

/** "Change Scene": pushes the scene's content to an overlay; open renderers switch instantly. */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/scenes/[id]/activate">) => {
  const { user } = await requireUser(req);
  rateLimit("scene-activate", user.id, 120, 60_000);
  const { overlayId } = await readJson(req, z.object({ overlayId: z.string().max(40) }));
  const scene = await db().scene.findFirst({ where: { id: (await ctx.params).id, userId: user.id } });
  if (!scene) throw new HttpError(404, "not_found", "Không tìm thấy scene");
  const o = await applySnapshot(user.id, overlayId, scene.data, { width: scene.width, height: scene.height }, scene.id);
  return json({ ok: true, version: o.version });
});
