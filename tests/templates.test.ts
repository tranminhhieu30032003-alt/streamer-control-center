import { describe, expect, it } from "vitest";
import { snapshotSchema } from "@/lib/overlay/config";
import { EFFECT_IDS } from "@/lib/overlay/effects";
import { OVERLAY_PRESETS, SCENE_TEMPLATES, buildTemplate } from "@/lib/overlay/templates";

describe("presets and scene templates", () => {
  it("ships 8 presets and 7 scene templates with unique ids", () => {
    expect(OVERLAY_PRESETS.map((p) => p.name)).toEqual([
      "Neon Gaming",
      "Cyber Arena",
      "Purple Galaxy",
      "RGB Energy",
      "Blue Lightning",
      "Dark Esports",
      "Futuristic HUD",
      "Minimal Gaming",
    ]);
    expect(SCENE_TEMPLATES.map((s) => s.name)).toEqual(["Starting Soon", "Main Gaming", "Full Gameplay", "Just Chatting", "Gift Celebration", "Break Time", "Ending"]);
  });

  it.each([
    [1080, 1920],
    [1920, 1080],
    [1080, 1080],
    [720, 1280],
  ])("every template builds a valid snapshot that fits a %ix%i canvas", (W, H) => {
    for (const t of [...OVERLAY_PRESETS, ...SCENE_TEMPLATES]) {
      const snap = snapshotSchema.parse(buildTemplate(t, W, H));
      for (const el of snap.layout.elements) {
        expect(el.x).toBeGreaterThanOrEqual(-1);
        expect(el.y).toBeGreaterThanOrEqual(-1);
        expect(el.x + el.w).toBeLessThanOrEqual(W + 1);
        expect(el.y + el.h).toBeLessThanOrEqual(H + 1);
      }
      const ids = snap.layout.elements.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("covers all 15 background effects across the library", () => {
    expect(EFFECT_IDS).toHaveLength(15);
  });
});
