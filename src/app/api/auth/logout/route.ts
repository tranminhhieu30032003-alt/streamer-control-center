import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { sha256 } from "@/server/crypto";
import { SESSION_COOKIE } from "@/server/auth/session";
import { publish } from "@/server/realtime/bus";
import { assertSameOrigin, json, route } from "@/server/http";

export const POST = route(async (req: NextRequest) => {
  assertSameOrigin(req);
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const session = await db().session.findUnique({ where: { tokenHash: sha256(token) } });
    if (session) {
      await db().session.delete({ where: { id: session.id } });
      await publish({ kind: "session-revoked", userId: session.userId, sessionId: session.id });
    }
  }
  const res = json({ ok: true });
  res.cookies.delete(SESSION_COOKIE);
  return res;
});
