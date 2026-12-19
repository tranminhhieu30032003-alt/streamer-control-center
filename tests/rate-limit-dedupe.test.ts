import { describe, expect, it } from "vitest";
import { RateLimiter } from "@/server/rate-limit";
import { LruSet } from "@/server/events/dedupe";

describe("RateLimiter", () => {
  it("allows up to the limit inside the window, then blocks", () => {
    const rl = new RateLimiter(3, 1000);
    expect([rl.take("k", 0), rl.take("k", 10), rl.take("k", 20), rl.take("k", 30)]).toEqual([true, true, true, false]);
    expect(rl.retryAfterSec("k", 30)).toBe(1);
    expect(rl.take("other", 30)).toBe(true);
  });
  it("frees capacity after the window slides", () => {
    const rl = new RateLimiter(1, 1000);
    expect(rl.take("k", 0)).toBe(true);
    expect(rl.take("k", 500)).toBe(false);
    expect(rl.take("k", 1001)).toBe(true);
  });
});

describe("LruSet (duplicate event guard)", () => {
  it("reports duplicates", () => {
    const s = new LruSet(10);
    expect(s.seen("a")).toBe(false);
    expect(s.seen("a")).toBe(true);
  });
  it("is bounded and evicts the oldest", () => {
    const s = new LruSet(2);
    s.seen("a");
    s.seen("b");
    s.seen("c");
    expect(s.size).toBe(2);
    expect(s.seen("a")).toBe(false);
  });
});
