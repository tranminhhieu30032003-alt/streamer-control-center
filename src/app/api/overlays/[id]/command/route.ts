import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";
import { publish } from "@/server/realtime/bus";

type Ctx = RouteContext<"/api/overlays/[id]/command">;

/** Pushes a realtime command (clear queue, reload) to the open renderers of one overlay. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  rateLimit("overlay-command", user.id, 60, 60_000);
  const { id } = await ctx.params;
  const { type } = await readJson(req, z.object({ type: z.enum(["clear-queue", "reload"]) }));
  const owned = await db().overlay.findFirst({ where: { id, userId: user.id }, select: { id: true } });
  if (!owned) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  await publish({ kind: "command", userId: user.id, overlayId: id, command: { type } });
  return json({ ok: true });
});
