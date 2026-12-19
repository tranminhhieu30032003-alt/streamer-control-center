import { describe, expect, it } from "vitest";
import { parseEventData, rawEventSchema } from "@/lib/events/schema";
import {
  kindAcceptsEvent,
  mergeOverlayConfig,
  normalizeOverlayConfig,
  overlayConfigPatchSchema,
} from "@/lib/overlay/config";

describe("event schema", () => {
  it("accepts a valid gift and normalizes dates", () => {
    const e = rawEventSchema.parse({
      type: "GIFT",
      externalId: "x1",
      occurredAt: "2026-12-19T00:00:00Z",
      viewer: { username: "player_123" },
      data: { giftName: "Rose", quantity: 10 },
    });
    expect(e.occurredAt).toBeInstanceOf(Date);
    expect(parseEventData("GIFT", e.data)).toMatchObject({ giftName: "Rose", quantity: 10 });
  });
  it("rejects invalid payloads", () => {
    expect(() => parseEventData("GIFT", { giftName: "Rose", quantity: 0 })).toThrow();
    expect(() => parseEventData("CHAT", { message: "x".repeat(501) })).toThrow();
    expect(() => parseEventData("FOLLOW", { extra: 1 })).toThrow();
    expect(() =>
      rawEventSchema.parse({ type: "GIFT", externalId: "", occurredAt: new Date(), data: {} }),
    ).toThrow();
  });
  it("rejects javascript: avatar URLs", () => {
    expect(() =>
      rawEventSchema.parse({
        type: "CHAT",
        externalId: "1",
        occurredAt: new Date(),
        viewer: { username: "a", avatarUrl: "javascript:alert(1)" },
        data: { message: "hi" },
      }),
    ).toThrow();
  });
});

describe("overlay config", () => {
  it("fills defaults and survives corrupt stored data", () => {
    expect(normalizeOverlayConfig({}).background.effect).toBe("none");
    expect(normalizeOverlayConfig({ background: { effect: "bogus" } }).background.effect).toBe("none");
  });
  it("deep-merges partial patches", () => {
    const base = normalizeOverlayConfig({});
    const patch = overlayConfigPatchSchema.parse({ background: { effect: "neon-grid" } });
    const merged = mergeOverlayConfig(base, patch);
    expect(merged.background.effect).toBe("neon-grid");
    expect(merged.background.color).toBe(base.background.color);
    expect(merged.alerts).toEqual(base.alerts);
  });
  it("rejects out-of-range values", () => {
    expect(() => overlayConfigPatchSchema.parse({ background: { speed: 99 } })).toThrow();
    expect(() => overlayConfigPatchSchema.parse({ background: { color: "red" } })).toThrow();
  });
  it("routes events to the right overlay kinds", () => {
    expect(kindAcceptsEvent("GIFT", "GIFT")).toBe(true);
    expect(kindAcceptsEvent("GIFT", "CHAT")).toBe(false);
    expect(kindAcceptsEvent("BACKGROUND", "GIFT")).toBe(false);
    expect(kindAcceptsEvent("ALL_IN_ONE", "LIKE")).toBe(true);
  });
});
