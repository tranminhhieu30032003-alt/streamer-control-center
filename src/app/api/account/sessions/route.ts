import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth/guard";
import { publish } from "@/server/realtime/bus";
import { json, route } from "@/server/http";

export const GET = route(async (req: NextRequest) => {
  const { user, sessionId } = await requireUser(req);
  const sessions = await db().session.findMany({
    where: { userId: user.id, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, userAgent: true, createdAt: true, lastSeenAt: true },
  });
  return json({ sessions: sessions.map((s) => ({ ...s, current: s.id === sessionId })) });
});

/** Signs out every other device. */
export const DELETE = route(async (req: NextRequest) => {
  const { user, sessionId } = await requireUser(req);
  const others = await db().session.findMany({ where: { userId: user.id, NOT: { id: sessionId } }, select: { id: true } });
  await db().session.deleteMany({ where: { userId: user.id, NOT: { id: sessionId } } });
  for (const s of others) await publish({ kind: "session-revoked", userId: user.id, sessionId: s.id });
  return json({ ok: true, revoked: others.length });
});
