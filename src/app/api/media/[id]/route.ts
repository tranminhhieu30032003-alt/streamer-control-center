import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, readJson, route } from "@/server/http";
import { imageResponse, mediaPatchSchema, mediaSelect } from "@/server/media/service";

type Ctx = RouteContext<"/api/media/[id]">;

/** The image itself (dashboard previews). Content never changes for an id → long cache. */
export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const m = await db().media.findFirst({ where: { id: (await ctx.params).id, userId: user.id }, select: { data: true, mime: true, size: true } });
  if (!m) throw new HttpError(404, "not_found", "Không tìm thấy ảnh");
  return imageResponse(m, "private, max-age=31536000, immutable");
});

/** Rename, change category, favourite, per-artwork animation settings. */
export const PATCH = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { id } = await ctx.params;
  const input = await readJson(req, mediaPatchSchema);
  const { count } = await db().media.updateMany({ where: { id, userId: user.id }, data: input });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy ảnh");
  return json({ media: await db().media.findUnique({ where: { id }, select: mediaSelect }) });
});

export const DELETE = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { count } = await db().media.deleteMany({ where: { id: (await ctx.params).id, userId: user.id } });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy ảnh");
  return json({ ok: true });
});
