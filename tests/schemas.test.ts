import { describe, expect, it } from "vitest";
import { parseEventData, rawEventSchema } from "@/lib/events/schema";
import {
  mergeOverlayConfig,
  resolveLayout,
  scaleLayout,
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
    expect(normalizeOverlayConfig({}).background).toEqual({ enabled: false, layers: [] });
    const broken = normalizeOverlayConfig({ background: { layers: [{ id: "x", effect: "bogus" }] }, alerts: { durationMs: 2000 } });
    expect(broken.background.layers).toEqual([]);
    expect(broken.alerts.durationMs).toBe(2000);
  });
  it("migrates the Milestone 1 background shape to the layer stack", () => {
    const cfg = normalizeOverlayConfig({ background: { effect: "neon-grid", color: "#FF3CAC", secondaryColor: "#00E5FF", speed: 2, opacity: 0.5 } });
    expect(cfg.background.enabled).toBe(true);
    expect(cfg.background.layers[0]).toMatchObject({ effect: "neon-grid", color: "#FF3CAC", color2: "#00E5FF", speed: 2, opacity: 0.5 });
    expect(normalizeOverlayConfig({ background: { effect: "none" } }).background.enabled).toBe(false);
  });
  it("merges patches: background/layout replace, alerts/performance merge", () => {
    const base = normalizeOverlayConfig({});
    const patch = overlayConfigPatchSchema.parse({
      background: { enabled: true, layers: [{ id: "a", effect: "plasma" }] },
      performance: { mode: "low-power" },
    });
    const merged = mergeOverlayConfig(base, patch);
    expect(merged.background.layers[0].effect).toBe("plasma");
    expect(merged.performance.mode).toBe("low-power");
    expect(merged.performance.fpsLimit).toBe(base.performance.fpsLimit);
    expect(merged.alerts).toEqual(base.alerts);
  });
  it("rejects out-of-range values and unsafe media URLs", () => {
    expect(() => overlayConfigPatchSchema.parse({ background: { layers: [{ id: "a", effect: "plasma", speed: 99 }] } })).toThrow();
    expect(() => overlayConfigPatchSchema.parse({ background: { layers: [{ id: "a", effect: "plasma", color: "red" }] } })).toThrow();
    expect(() =>
      overlayConfigPatchSchema.parse({
        layout: { elements: [{ id: "i", type: "image", name: "x", x: 0, y: 0, w: 10, h: 10, props: { src: "javascript:alert(1)" } }] },
      }),
    ).toThrow();
  });
  it("builds a default layout per kind and scales layouts with the canvas", () => {
    const cfg = resolveLayout("ALL_IN_ONE", 1080, 1920, normalizeOverlayConfig({}));
    const types = cfg.layout.elements.map((e) => e.type).sort();
    expect(types).toEqual(["chat", "gift-alert"]);
    const scaled = scaleLayout(cfg.layout, 1080, 1920, 540, 960);
    expect(scaled.elements[0].w).toBe(Math.round(cfg.layout.elements[0].w / 2));
    expect(resolveLayout("BACKGROUND", 1080, 1920, normalizeOverlayConfig({})).background.layers[0].effect).toBe("neon-grid");
  });
});
