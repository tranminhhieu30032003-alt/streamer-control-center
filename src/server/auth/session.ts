import type { User } from "@/generated/prisma/client";
import { db } from "../db";
import { randomToken, sha256 } from "../crypto";
import { env, isProd } from "../env";

export const SESSION_COOKIE = isProd() ? "__Host-scc_session" : "scc_session";

export interface SessionInfo {
  sessionId: string;
  user: Pick<User, "id" | "email" | "displayName" | "createdAt">;
}

export async function createSession(userId: string, meta: { userAgent?: string | null; ip?: string }) {
  const token = randomToken(32);
  const expiresAt = new Date(Date.now() + env().SESSION_TTL_DAYS * 86_400_000);
  const session = await db().session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      userAgent: meta.userAgent?.slice(0, 255) ?? null,
      ip: meta.ip?.slice(0, 64) ?? null,
      expiresAt,
    },
  });
  return { token, session };
}

/** Resolves a raw cookie token to a live session. Expired sessions are deleted. */
export async function validateSessionToken(token: string | undefined | null): Promise<SessionInfo | null> {
  if (!token || token.length > 128) return null;
  const session = await db().session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { select: { id: true, email: true, displayName: true, createdAt: true } } },
  });
  if (!session) return null;
  if (session.expiresAt.getTime() < Date.now()) {
    await db().session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  // Touch at most once per 10 minutes to avoid a write per request.
  if (Date.now() - session.lastSeenAt.getTime() > 10 * 60_000) {
    await db().session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } }).catch(() => {});
  }
  return { sessionId: session.id, user: session.user };
}

export function sessionCookie(token: string, expiresAt: Date) {
  return {
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: isProd(),
    sameSite: "lax" as const,
    path: "/",
    expires: expiresAt,
  };
}

/** Parses the session cookie out of a raw Cookie header (used by the WebSocket upgrade). */
export function readSessionFromCookieHeader(header: string | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === SESSION_COOKIE) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return null;
}
