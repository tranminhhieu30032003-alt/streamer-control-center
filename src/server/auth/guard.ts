import type { NextRequest } from "next/server";
import { HttpError, assertSameOrigin } from "../http";
import { SESSION_COOKIE, validateSessionToken, type SessionInfo } from "./session";

/** Requires a logged-in user for an API route; also enforces same-origin on mutations. */
export async function requireUser(req: NextRequest): Promise<SessionInfo> {
  assertSameOrigin(req);
  const session = await validateSessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!session) throw new HttpError(401, "unauthorized", "Bạn cần đăng nhập");
  return session;
}
