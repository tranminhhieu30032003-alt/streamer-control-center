import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { hashPassword } from "@/server/crypto";
import { createSession, sessionCookie } from "@/server/auth/session";
import { registerSchema } from "@/server/auth/validation";
import { HttpError, assertSameOrigin, clientIp, json, rateLimit, readJson, route } from "@/server/http";

export const POST = route(async (req: NextRequest) => {
  assertSameOrigin(req);
  const ip = clientIp(req);
  rateLimit("register", ip, 5, 60 * 60_000);
  const input = await readJson(req, registerSchema);
  const exists = await db().user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (exists) throw new HttpError(409, "email_taken", "Email đã được sử dụng");
  const user = await db().user.create({
    data: {
      email: input.email,
      displayName: input.displayName,
      passwordHash: await hashPassword(input.password),
      settings: { create: {} },
    },
  });
  const { token, session } = await createSession(user.id, { userAgent: req.headers.get("user-agent"), ip });
  const res = json({ user: { id: user.id, email: user.email, displayName: user.displayName } }, { status: 201 });
  res.cookies.set(sessionCookie(token, session.expiresAt));
  return res;
});
