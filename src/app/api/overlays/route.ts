import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, publicBaseUrl, rateLimit, readJson, route } from "@/server/http";
import { createOverlay, listOverlays } from "@/server/overlays/service";
import { OVERLAY_KINDS, dimensionSchema } from "@/lib/overlay/config";

const MAX_OVERLAYS = 50;

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  return json({ baseUrl: publicBaseUrl(req), overlays: await listOverlays(user.id) });
});

export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("overlay-create", user.id, 30, 60 * 60_000);
  const input = await readJson(
    req,
    z.object({
      kind: z.enum(OVERLAY_KINDS),
      name: z.string().trim().min(1).max(60),
      width: dimensionSchema,
      height: dimensionSchema,
    }),
  );
  if ((await db().overlay.count({ where: { userId: user.id } })) >= MAX_OVERLAYS)
    throw new HttpError(400, "limit_reached", `Tối đa ${MAX_OVERLAYS} overlay`);
  const overlay = await createOverlay(user.id, input);
  return json({ baseUrl: publicBaseUrl(req), overlay }, { status: 201 });
});
