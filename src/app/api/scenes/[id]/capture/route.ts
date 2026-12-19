import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, readJson, route } from "@/server/http";
import { snapshotOf } from "@/server/overlays/content";

/** Saves an overlay's current content (edited in the Studio) into the scene. */
export const POST = route(async (req: NextRequest, ctx: RouteContext<"/api/scenes/[id]/capture">) => {
  const { user } = await requireUser(req);
  const { overlayId } = await readJson(req, z.object({ overlayId: z.string().max(40) }));
  const { snapshot, width, height } = await snapshotOf(user.id, overlayId);
  const { count } = await db().scene.updateMany({
    where: { id: (await ctx.params).id, userId: user.id },
    data: { data: snapshot as object, width, height },
  });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy scene");
  return json({ ok: true });
});
