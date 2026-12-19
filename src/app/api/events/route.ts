import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { json, route } from "@/server/http";
import { recentEvents } from "@/server/events/stats";

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 30));
  const includeDemo = sp.get("demo") !== "0";
  return json({ events: await recentEvents(user.id, { limit, includeDemo }) });
});
