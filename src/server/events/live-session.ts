import { db } from "../db";

/** Returns the open live session for a user, creating one if none is open. */
export async function currentLiveSessionId(userId: string): Promise<string> {
  const open = await db().liveSession.findFirst({
    where: { userId, endedAt: null },
    orderBy: { startedAt: "desc" },
    select: { id: true },
  });
  if (open) return open.id;
  const created = await db().liveSession.create({ data: { userId }, select: { id: true } });
  return created.id;
}

/** Ends the current session and opens a fresh one (used by "Bắt đầu phiên mới"). */
export async function startNewLiveSession(userId: string) {
  await db().liveSession.updateMany({ where: { userId, endedAt: null }, data: { endedAt: new Date() } });
  return db().liveSession.create({ data: { userId } });
}
