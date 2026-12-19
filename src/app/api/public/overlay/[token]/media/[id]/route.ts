import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { HttpError, clientIp, rateLimit, route } from "@/server/http";
import { imageResponse } from "@/server/media/service";
import { resolveOverlayToken } from "@/server/overlays/service";

type Ctx = RouteContext<"/api/public/overlay/[token]/media/[id]">;

/**
 * Artwork for an overlay renderer. The overlay token only unlocks media owned by the same
 * account; no login, no account data. A revoked token stops serving immediately.
 */
export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  rateLimit("public-media", clientIp(req), 600, 60_000);
  const { token, id } = await ctx.params;
  const resolved = await resolveOverlayToken(token);
  if (!resolved) throw new HttpError(404, "not_found", "Overlay không tồn tại hoặc đã bị thu hồi");
  const m = await db().media.findFirst({ where: { id, userId: resolved.userId }, select: { data: true, mime: true, size: true } });
  if (!m) throw new HttpError(404, "not_found", "Không tìm thấy ảnh");
  return imageResponse(m, "private, max-age=604800, immutable");
});
