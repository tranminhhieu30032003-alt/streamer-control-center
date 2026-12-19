import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { json, route } from "@/server/http";
import { sessionStats } from "@/server/events/stats";

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  return json(await sessionStats(user.id));
});
