import { describe, expect, it } from "vitest";
import { builtinArtwork } from "@/lib/overlay/artworks";
import { initialOverlayConfig, mergeOverlayConfig, normalizeOverlayConfig, snapshotSchema } from "@/lib/overlay/config";
import {
  BUILTIN_ARTWORK_IDS,
  FRAME_PRESETS,
  buildFrame,
  clampGame,
  frameAreas,
  frameClipPath,
  frameSchema,
  gameAreaSchema,
  giftTier,
  giftReactionSchema,
  particleBudget,
} from "@/lib/overlay/frame";
import { sniffImage } from "@/server/media/image";

const W = 1080;
const H = 1920;

describe("gameplay window geometry", () => {
  it("keeps fixed aspect presets exact and inside the canvas", () => {
    const g = clampGame(gameAreaSchema.parse({ aspect: "16:9", x: -50, y: 5000, w: 4000 }), W, H);
    expect(g.w).toBe(1080);
    expect(g.h).toBe(608);
    expect(g.x).toBe(0);
    expect(g.y).toBe(H - 608);
    const sq = clampGame(gameAreaSchema.parse({ aspect: "1:1", w: 800, x: 500, y: 0 }), W, H);
    expect(sq.h).toBe(800);
    expect(sq.x + sq.w).toBeLessThanOrEqual(W);
  });

  it("custom aspect keeps free height but stays in bounds", () => {
    const g = clampGame(gameAreaSchema.parse({ aspect: "custom", w: 900, h: 5000, x: 100, y: 100 }), W, H);
    expect(g.h).toBe(H);
    expect(g.y).toBe(0);
  });

  it("top/bottom areas never overlap the window", () => {
    const f = buildFrame("galaxy-hero", W, H);
    const a = frameAreas(f, W, H);
    expect(a.top.h).toBe(a.game.y);
    expect(a.bottom.y).toBe(a.game.y + a.game.h);
    const unlinked = frameAreas({ ...f, areas: { link: false, top: 9999, bottom: 100 } }, W, H);
    expect(unlinked.top.h).toBe(a.game.y);
    expect(unlinked.bottom.h).toBe(100);
  });

  it("clip path only covers the artwork areas", () => {
    const f = buildFrame(null, W, H);
    const { game } = frameAreas(f, W, H);
    const clip = frameClipPath(f, W, H);
    expect(clip).toContain(`V${game.y}H0Z`);
    expect(clip).toContain(`M0 ${game.y + game.h}H${W}`);
    const full = frameClipPath({ ...f, game: { ...f.game, aspect: "custom", y: 0, h: H, w: W, x: 0 } }, W, H);
    expect(full).toBe("inset(50%)");
  });
});

describe("presets & config", () => {
  it("has at least 8 valid presets with built-in artwork", () => {
    expect(FRAME_PRESETS.length).toBeGreaterThanOrEqual(8);
    for (const p of FRAME_PRESETS) {
      const f = buildFrame(p.id, W, H);
      expect(frameSchema.safeParse(f).success).toBe(true);
      expect(f.presetId).toBe(p.id);
      expect(BUILTIN_ARTWORK_IDS).toContain(f.artwork?.id);
      expect(builtinArtwork(p.artwork)?.bg.startsWith("data:image/svg+xml")).toBe(true);
    }
  });

  it("applying a preset keeps the calibrated gameplay window", () => {
    const mine = clampGame(gameAreaSchema.parse({ aspect: "16:10", x: 40, y: 700, w: 1000 }), W, H);
    const f = buildFrame("fire-dragon", W, H, mine);
    expect(f.game).toMatchObject({ x: 40, y: 700, w: 1000, h: 625 });
    expect(f.game.border.color).toBe("#FF5A1F");
  });

  it("GAMING_FRAME overlays start with a frame; patch replaces / removes it", () => {
    const cfg = initialOverlayConfig("GAMING_FRAME", W, H);
    expect(cfg.frame?.presetId).toBe("fantasy-warrior");
    expect(initialOverlayConfig("MAIN", W, H).frame).toBeUndefined();
    const next = mergeOverlayConfig(cfg, { frame: { ...cfg.frame!, guide: true } });
    expect(next.frame?.guide).toBe(true);
    expect(mergeOverlayConfig(next, { performance: { mode: "low-power" } }).frame?.guide).toBe(true);
    expect(mergeOverlayConfig(next, { frame: null }).frame).toBeUndefined();
  });

  it("an invalid stored frame does not break the rest of the config", () => {
    const n = normalizeOverlayConfig({ frame: { game: { w: "big" } }, alerts: { durationMs: 4000 } });
    expect(n.frame).toBeUndefined();
    expect(n.alerts.durationMs).toBe(4000);
  });

  it("snapshots (templates / scenes) can carry a frame", () => {
    const cfg = initialOverlayConfig("GAMING_FRAME", W, H);
    expect(snapshotSchema.parse({ background: cfg.background, layout: cfg.layout, frame: cfg.frame }).frame?.presetId).toBe("fantasy-warrior");
    expect(snapshotSchema.parse({ background: cfg.background, layout: cfg.layout }).frame).toBeUndefined();
  });
});

describe("gift reactions", () => {
  const cfg = giftReactionSchema.parse({});
  it("classifies by real gift value and name", () => {
    expect(giftTier({ giftName: "Rose", quantity: 1, unitValue: 1 }, cfg)).toBe("rose");
    expect(giftTier({ giftName: "Diamond", quantity: 1, unitValue: 99 }, cfg)).toBe("special");
    expect(giftTier({ giftName: "Galaxy", quantity: 1, unitValue: 1000 }, cfg)).toBe("legendary");
    expect(giftTier({ giftName: "Heart", quantity: 20, unitValue: 5 }, cfg)).toBe("special");
    expect(giftTier({ giftName: "Heart", quantity: 1, unitValue: 5 }, cfg)).toBeNull();
    expect(giftTier({ giftName: "Unknown", quantity: 3 }, cfg)).toBeNull();
  });
  it("respects toggles", () => {
    expect(giftTier({ giftName: "Galaxy", quantity: 1, unitValue: 1000 }, { ...cfg, legendary: false })).toBe("special");
    expect(giftTier({ giftName: "Rose", quantity: 1, unitValue: 1 }, { ...cfg, enabled: false })).toBeNull();
  });
});

describe("performance budget", () => {
  it("caps particles per mode", () => {
    expect(particleBudget(300, "quality")).toBe(300);
    expect(particleBudget(300, "low-power")).toBe(120);
    expect(particleBudget(1000, "quality")).toBe(300);
  });
});

describe("image upload validation", () => {
  it("detects PNG / JPEG / WEBP by content and rejects others", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 4, 0x38, 0, 0, 7, 0x80, 8, 2, 0, 0, 0]);
    expect(sniffImage(png)).toEqual({ mime: "image/png", width: 1080, height: 1920 });
    // minimal JPEG: SOI, APP0 (len 16), SOF0 with 1920×1080
    const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...new Array(14).fill(0), 0xff, 0xc0, 0, 17, 8, 0x07, 0x80, 0x04, 0x38, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(sniffImage(jpg)).toEqual({ mime: "image/jpeg", width: 1080, height: 1920 });
    const webp = new Uint8Array(30);
    webp.set([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8X")]);
    webp.set([0x37, 0x04, 0, 0x7f, 0x07, 0], 24);
    expect(sniffImage(webp)).toEqual({ mime: "image/webp", width: 1080, height: 1920 });
    expect(sniffImage(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).toBeNull();
    expect(sniffImage(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBeNull();
  });
});
