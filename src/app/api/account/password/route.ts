import type { NextRequest } from "next/server";
import { z } from "zod";
import { db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/crypto";
import { requireUser } from "@/server/auth/guard";
import { passwordSchema } from "@/server/auth/validation";
import { publish } from "@/server/realtime/bus";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";

export const POST = route(async (req: NextRequest) => {
  const { user, sessionId } = await requireUser(req);
  rateLimit("change-password", user.id, 5, 15 * 60_000);
  const input = await readJson(req, z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }));
  const row = await db().user.findUniqueOrThrow({ where: { id: user.id } });
  if (!(await verifyPassword(input.currentPassword, row.passwordHash)))
    throw new HttpError(400, "wrong_password", "Mật khẩu hiện tại không đúng");
  await db().user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(input.newPassword) } });
  // Keep this device signed in, sign out all others.
  const others = await db().session.findMany({ where: { userId: user.id, NOT: { id: sessionId } }, select: { id: true } });
  await db().session.deleteMany({ where: { userId: user.id, NOT: { id: sessionId } } });
  for (const s of others) await publish({ kind: "session-revoked", userId: user.id, sessionId: s.id });
  return json({ ok: true });
});
