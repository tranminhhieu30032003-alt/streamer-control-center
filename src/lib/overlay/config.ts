import { z } from "zod";

export const OVERLAY_KINDS = ["MAIN", "GIFT", "CHAT", "GOAL", "MUSIC", "BACKGROUND", "ALL_IN_ONE"] as const;
export type OverlayKindName = (typeof OVERLAY_KINDS)[number];

/** URL slug for each overlay kind: /overlay/<slug>/<token>. */
export const KIND_SLUG: Record<OverlayKindName, string> = {
  MAIN: "main",
  GIFT: "gift",
  CHAT: "chat",
  GOAL: "goal",
  MUSIC: "music",
  BACKGROUND: "background",
  ALL_IN_ONE: "all",
};
export const SLUG_KIND: Record<string, OverlayKindName> = Object.fromEntries(
  Object.entries(KIND_SLUG).map(([k, v]) => [v, k as OverlayKindName]),
);

export const KIND_LABEL: Record<OverlayKindName, string> = {
  MAIN: "Main Overlay",
  GIFT: "Gift Alert",
  CHAT: "Chat",
  GOAL: "Goal",
  MUSIC: "Music",
  BACKGROUND: "Background",
  ALL_IN_ONE: "All-in-One",
};

export const RESOLUTION_PRESETS = [
  { id: "portrait", label: "1080 × 1920 (dọc – TikTok)", width: 1080, height: 1920 },
  { id: "landscape", label: "1920 × 1080 (ngang)", width: 1920, height: 1080 },
  { id: "square", label: "1080 × 1080 (vuông)", width: 1080, height: 1080 },
] as const;

export const dimensionSchema = z.number().int().min(320).max(4096);

/**
 * Background effects available in Milestone 1. The full 15-effect WebGL/Canvas library
 * arrives in Milestone 2 and will extend this enum.
 */
export const BACKGROUND_EFFECTS = ["none", "neon-grid", "gradient-pulse", "starfield"] as const;
export type BackgroundEffect = (typeof BACKGROUND_EFFECTS)[number];

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const overlayConfigSchema = z.object({
  background: z
    .object({
      effect: z.enum(BACKGROUND_EFFECTS).default("none"),
      color: hexColor.default("#00E5FF"),
      secondaryColor: hexColor.default("#A855F7"),
      speed: z.number().min(0.1).max(3).default(1),
      opacity: z.number().min(0).max(1).default(0.8),
    })
    .prefault({}),
  alerts: z
    .object({
      /** Show demo/simulated events on this overlay (always labelled as DEMO). */
      showDemo: z.boolean().default(true),
      durationMs: z.number().int().min(1000).max(30000).default(5000),
    })
    .prefault({}),
  chat: z
    .object({
      maxLines: z.number().int().min(1).max(30).default(8),
    })
    .prefault({}),
  performance: z
    .object({
      reducedMotion: z.boolean().default(false),
      fpsLimit: z.number().int().min(15).max(60).default(60),
    })
    .prefault({}),
});
export type OverlayConfig = z.infer<typeof overlayConfigSchema>;

/** Partial update accepted from the dashboard (deep-merged onto the stored config). */
export const overlayConfigPatchSchema = z.object({
  background: overlayConfigSchema.shape.background.unwrap().partial().optional(),
  alerts: overlayConfigSchema.shape.alerts.unwrap().partial().optional(),
  chat: overlayConfigSchema.shape.chat.unwrap().partial().optional(),
  performance: overlayConfigSchema.shape.performance.unwrap().partial().optional(),
});
export type OverlayConfigPatch = z.infer<typeof overlayConfigPatchSchema>;

/** Parses stored JSON, filling defaults; invalid stored values fall back to defaults. */
export function normalizeOverlayConfig(raw: unknown): OverlayConfig {
  const parsed = overlayConfigSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : overlayConfigSchema.parse({});
}

export function mergeOverlayConfig(current: OverlayConfig, patch: OverlayConfigPatch): OverlayConfig {
  return overlayConfigSchema.parse({
    background: { ...current.background, ...patch.background },
    alerts: { ...current.alerts, ...patch.alerts },
    chat: { ...current.chat, ...patch.chat },
    performance: { ...current.performance, ...patch.performance },
  });
}

/** Which event types a renderer of the given kind is interested in. */
export function kindAcceptsEvent(kind: OverlayKindName, type: string): boolean {
  switch (kind) {
    case "GIFT":
      return type === "GIFT";
    case "CHAT":
      return type === "CHAT" || type === "FOLLOW" || type === "GIFT";
    case "GOAL":
      return ["GIFT", "LIKE", "FOLLOW", "SHARE", "GOAL"].includes(type);
    case "MUSIC":
      return type === "MUSIC";
    case "BACKGROUND":
      return false;
    case "MAIN":
    case "ALL_IN_ONE":
      return true;
  }
}
