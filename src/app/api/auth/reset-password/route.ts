import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { hashPassword, sha256 } from "@/server/crypto";
import { resetSchema } from "@/server/auth/validation";
import { publish } from "@/server/realtime/bus";
import { HttpError, assertSameOrigin, clientIp, json, rateLimit, readJson, route } from "@/server/http";

export const POST = route(async (req: NextRequest) => {
  assertSameOrigin(req);
  rateLimit("reset-ip", clientIp(req), 10, 60 * 60_000);
  const { token, password } = await readJson(req, resetSchema);
  const row = await db().passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!row || row.usedAt || row.expiresAt.getTime() < Date.now())
    throw new HttpError(400, "invalid_token", "Liên kết không hợp lệ hoặc đã hết hạn");
  await db().$transaction([
    db().user.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(password) } }),
    db().passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
    // Changing the password signs out every device.
    db().session.deleteMany({ where: { userId: row.userId } }),
  ]);
  await publish({ kind: "session-revoked", userId: row.userId });
  return json({ ok: true });
});
