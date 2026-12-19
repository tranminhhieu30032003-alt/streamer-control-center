/** Minimal structured logger (JSON lines in production, readable in development). */
type Level = "info" | "warn" | "error";

function write(level: Level, scope: string, msg: string, meta?: Record<string, unknown>) {
  if (process.env.NODE_ENV === "test" && level === "info") return;
  if (process.env.NODE_ENV === "production") {
    console[level === "info" ? "log" : level](
      JSON.stringify({ ts: new Date().toISOString(), level, scope, msg, ...meta }),
    );
  } else {
    console[level === "info" ? "log" : level](`[${scope}] ${msg}`, meta ?? "");
  }
}

export const log = {
  info: (scope: string, msg: string, meta?: Record<string, unknown>) => write("info", scope, msg, meta),
  warn: (scope: string, msg: string, meta?: Record<string, unknown>) => write("warn", scope, msg, meta),
  error: (scope: string, msg: string, meta?: Record<string, unknown>) => write("error", scope, msg, meta),
};
