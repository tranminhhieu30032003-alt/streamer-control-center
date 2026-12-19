import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { env } from "./env";
import { log } from "./log";
import { limiter } from "./rate-limit";

export class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    message?: string,
    public headers?: Record<string, string>,
  ) {
    super(message ?? code);
  }
}

export function json<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, {
    ...init,
    headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) },
  });
}

export function errorResponse(err: unknown) {
  if (err instanceof HttpError) {
    return json({ error: err.code, message: err.message }, { status: err.status, headers: err.headers });
  }
  if (err instanceof ZodError) {
    return json(
      { error: "invalid_input", message: "Dữ liệu không hợp lệ", issues: err.issues.slice(0, 10) },
      { status: 400 },
    );
  }
  log.error("api", "unhandled error", { err: err instanceof Error ? err.stack : String(err) });
  return json({ error: "internal_error", message: "Lỗi máy chủ" }, { status: 500 });
}

/** Wraps a route handler with uniform error handling. */
export function route<C>(fn: (req: NextRequest, ctx: C) => Promise<Response>) {
  return async (req: NextRequest, ctx: C) => {
    try {
      return await fn(req, ctx);
    } catch (err) {
      return errorResponse(err);
    }
  };
}

const MAX_BODY = 64 * 1024;

export async function readJson<T>(req: NextRequest, schema: ZodType<T>): Promise<T> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) throw new HttpError(413, "payload_too_large", "Dữ liệu quá lớn");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "payload_too_large", "Dữ liệu quá lớn");
  let body: unknown;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError(400, "invalid_json", "JSON không hợp lệ");
  }
  return schema.parse(body);
}

export function clientIp(req: NextRequest): string {
  if (env().TRUST_PROXY === "true") {
    const fwd = req.headers.get("x-forwarded-for");
    if (fwd) return fwd.split(",")[0].trim();
  }
  return req.headers.get("x-real-ip") ?? "local";
}

/**
 * CSRF protection for cookie-authenticated mutations: the Origin header (sent by all
 * modern browsers on POST/PATCH/DELETE) must match the host serving the API.
 */
export function assertSameOrigin(req: NextRequest) {
  if (req.method === "GET" || req.method === "HEAD") return;
  const origin = req.headers.get("origin");
  if (!origin) throw new HttpError(403, "bad_origin", "Thiếu Origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, "bad_origin", "Origin không hợp lệ");
  }
  if (originHost !== host) throw new HttpError(403, "bad_origin", "Origin không được phép");
}

export function rateLimit(name: string, key: string, limit: number, windowMs: number) {
  const l = limiter(name, limit, windowMs);
  if (!l.take(key)) {
    const retry = l.retryAfterSec(key);
    throw new HttpError(429, "rate_limited", `Quá nhiều yêu cầu, thử lại sau ${retry}s`, {
      "Retry-After": String(retry),
    });
  }
}

/** Public base URL for links (overlay URLs, reset links). Never localhost-only in production. */
export function publicBaseUrl(req: NextRequest): string {
  const configured = env().APP_URL;
  if (configured) return configured.replace(/\/$/, "");
  const proto = req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? new URL(req.url).host;
  return `${proto}://${host}`;
}
