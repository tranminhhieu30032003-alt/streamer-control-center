import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { HttpError, json, publicBaseUrl, rateLimit, route } from "@/server/http";
import { getOverlay, revokeTokens, rotateToken } from "@/server/overlays/service";

type Ctx = RouteContext<"/api/overlays/[id]/token">;

/** Issues a new URL and revokes the previous one. */
export const POST = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  rateLimit("token-rotate", user.id, 30, 60 * 60_000);
  const overlay = await rotateToken(user.id, (await ctx.params).id);
  if (!overlay) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  return json({ baseUrl: publicBaseUrl(req), overlay });
});

/** Revokes the URL without issuing a new one (overlay goes dark everywhere). */
export const DELETE = route(async (req: NextRequest, ctx: Ctx) => {
  const { user } = await requireUser(req);
  const { id } = await ctx.params;
  if (!(await revokeTokens(user.id, id))) throw new HttpError(404, "not_found", "Không tìm thấy overlay");
  return json({ baseUrl: publicBaseUrl(req), overlay: await getOverlay(user.id, id) });
});
