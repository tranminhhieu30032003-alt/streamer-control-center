import { NextResponse, type NextRequest } from "next/server";

/**
 * Optimistic auth redirect for dashboard pages (cookie presence only).
 * Real session validation happens in the dashboard layout and every API route.
 */
export function proxy(request: NextRequest) {
  const hasSession =
    request.cookies.has("__Host-scc_session") || request.cookies.has("scc_session");
  if (!hasSession) {
    const url = new URL("/login", request.url);
    url.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
