import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, route } from "@/server/http";

export const DELETE = route(async (req: NextRequest, ctx: RouteContext<"/api/templates/[id]">) => {
  const { user } = await requireUser(req);
  const { count } = await db().template.deleteMany({ where: { id: (await ctx.params).id, userId: user.id } });
  if (!count) throw new HttpError(404, "not_found", "Không tìm thấy template");
  return json({ ok: true });
});
