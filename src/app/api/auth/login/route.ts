import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { hashPassword, verifyPassword } from "@/server/crypto";
import { createSession, sessionCookie } from "@/server/auth/session";
import { loginSchema } from "@/server/auth/validation";
import { HttpError, assertSameOrigin, clientIp, json, rateLimit, readJson, route } from "@/server/http";

// Used to keep response time constant when the e-mail does not exist (prevents user enumeration).
let dummyHash: Promise<string> | null = null;

export const POST = route(async (req: NextRequest) => {
  assertSameOrigin(req);
  const ip = clientIp(req);
  rateLimit("login-ip", ip, 20, 15 * 60_000);
  const input = await readJson(req, loginSchema);
  rateLimit("login-email", input.email, 8, 15 * 60_000);
  const user = await db().user.findUnique({ where: { email: input.email } });
  dummyHash ??= hashPassword("dummy-password-for-timing");
  const ok = await verifyPassword(input.password, user?.passwordHash ?? (await dummyHash));
  if (!user || !ok) throw new HttpError(401, "invalid_credentials", "Email hoặc mật khẩu không đúng");
  const { token, session } = await createSession(user.id, { userAgent: req.headers.get("user-agent"), ip });
  const res = json({ user: { id: user.id, email: user.email, displayName: user.displayName } });
  res.cookies.set(sessionCookie(token, session.expiresAt));
  return res;
});
