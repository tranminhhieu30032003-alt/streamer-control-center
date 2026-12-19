import type { NextRequest } from "next/server";
import { requireUser } from "@/server/auth/guard";
import { json, route } from "@/server/http";
import { startNewLiveSession } from "@/server/events/live-session";
import { publish } from "@/server/realtime/bus";

/** Closes the current live session and starts a fresh one (statistics reset). */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const session = await startNewLiveSession(user.id);
  await publish({ kind: "stats", userId: user.id, reason: "session-reset" });
  return json({ liveSessionId: session.id, startedAt: session.startedAt.toISOString() });
});
