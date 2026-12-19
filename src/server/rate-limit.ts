/**
 * In-memory sliding-window rate limiter. Good for a single instance; swap for Redis
 * (same interface) when running several instances behind a load balancer.
 */
export class RateLimiter {
  private hits = new Map<string, number[]>();

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  /** Returns true if the action is allowed and records it. */
  take(key: string, now = Date.now()): boolean {
    const from = now - this.windowMs;
    const list = (this.hits.get(key) ?? []).filter((t) => t > from);
    if (list.length >= this.limit) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) this.sweep(now);
    return true;
  }

  retryAfterSec(key: string, now = Date.now()): number {
    const list = this.hits.get(key);
    if (!list?.length) return 0;
    return Math.max(1, Math.ceil((list[0] + this.windowMs - now) / 1000));
  }

  private sweep(now: number) {
    for (const [k, list] of this.hits) {
      if (!list.some((t) => t > now - this.windowMs)) this.hits.delete(k);
    }
  }
}

const g = globalThis as unknown as { __sccLimiters?: Record<string, RateLimiter> };
g.__sccLimiters ??= {};

/** Named limiter shared across hot reloads and route bundles. */
export function limiter(name: string, limit: number, windowMs: number): RateLimiter {
  const store = g.__sccLimiters!;
  store[name] ??= new RateLimiter(limit, windowMs);
  return store[name];
}
