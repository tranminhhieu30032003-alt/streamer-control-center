import type { NextRequest } from "next/server";
import { HttpError, clientIp, json, rateLimit, route } from "@/server/http";
import { publicOverlayConfig, resolveOverlayToken } from "@/server/overlays/service";

type Ctx = RouteContext<"/api/public/overlay/[token]">;

/**
 * Public, token-scoped endpoint used by overlay renderers to (re)load their configuration.
 * Returns render settings only – never account data.
 */
export const GET = route(async (req: NextRequest, ctx: Ctx) => {
  rateLimit("public-overlay", clientIp(req), 240, 60_000);
  const resolved = await resolveOverlayToken((await ctx.params).token);
  if (!resolved) throw new HttpError(404, "not_found", "Overlay không tồn tại hoặc đã bị thu hồi");
  const data = await publicOverlayConfig(resolved);
  if (!data) throw new HttpError(404, "not_found", "Overlay không tồn tại");
  return json(data);
});
