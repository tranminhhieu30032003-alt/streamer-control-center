import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, readJson, route } from "@/server/http";

type Ctx = RouteContext<"/api/scenes/[id]">;

export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const input = await readJson(req, z.object({ name: z.string().trim().min(1).max(60).optional(), sortOrder: z.number().int().min(0).max(1000).optional() }));
  const { count } = await db().scene.updateMany({ where: { id: (await ctx.params).id, userId: user.id }, data: input });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy scene");
  return json({ ok: true });
});

export const DELETE = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { count } = await db().scene.deleteMany({ where: { id: (await ctx.params).id, userId: user.id } });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy scene");
  return json({ ok: true });
});
