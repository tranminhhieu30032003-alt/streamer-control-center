import { z } from "zod";
import { MAX_EFFECT_LAYERS, effectLayerSchema, type EffectId } from "./effects";
import { buildFrame, frameSchema } from "./frame";
import { layoutSchema, type OverlayElement, type OverlayLayout } from "./elements";
import { buildTemplate, defaultTemplateForKind } from "./templates";

export const OVERLAY_KINDS = ["MAIN", "GIFT", "CHAT", "GOAL", "MUSIC", "BACKGROUND", "ALL_IN_ONE", "GAMING_FRAME"] as const;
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
  GAMING_FRAME: "gaming-frame",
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
  GAMING_FRAME: "Gaming Animated Frame",
};

export const RESOLUTION_PRESETS = [
  { id: "portrait", label: "1080 × 1920 (dọc – TikTok)", width: 1080, height: 1920 },
  { id: "landscape", label: "1920 × 1080 (ngang)", width: 1920, height: 1080 },
  { id: "square", label: "1080 × 1080 (vuông)", width: 1080, height: 1080 },
] as const;

export const dimensionSchema = z.number().int().min(320).max(4096);

const LEGACY_EFFECT_MAP: Record<string, EffectId | null> = {
  none: null,
  "neon-grid": "neon-grid",
  "gradient-pulse": "plasma",
  starfield: "starfield",
};

/** Accepts the Milestone 1 shape ({ effect, color, ... }) and converts it to the layer stack. */
function migrateBackground(v: unknown): unknown {
  if (!v || typeof v !== "object" || "layers" in v) return v;
  const old = v as { effect?: string; color?: string; secondaryColor?: string; speed?: number; opacity?: number };
  const effect = LEGACY_EFFECT_MAP[old.effect ?? "none"] ?? null;
  return {
    enabled: !!effect,
    layers: effect
      ? [{ id: "fx_legacy", effect, color: old.color, color2: old.secondaryColor, speed: old.speed, opacity: old.opacity }]
      : [],
  };
}

export const backgroundSchema = z.preprocess(
  migrateBackground,
  z.object({
    enabled: z.boolean().default(false),
    layers: z.array(effectLayerSchema).max(MAX_EFFECT_LAYERS).default([]),
  }),
);
export type BackgroundConfig = z.infer<typeof backgroundSchema>;

export const PERFORMANCE_MODES = ["quality", "balanced", "low-power"] as const;
export type PerformanceMode = (typeof PERFORMANCE_MODES)[number];

export const performanceSchema = z.object({
  /** quality: full resolution · balanced: DPR ≤ 1 · low-power: 30 FPS, reduced resolution and particles. */
  mode: z.enum(PERFORMANCE_MODES).default("balanced"),
  fpsLimit: z.number().int().min(15).max(60).default(60),
  reducedMotion: z.boolean().default(false),
  /** Automatically lower particle counts / resolution when frames take too long. */
  autoReduce: z.boolean().default(true),
});
export type PerformanceConfig = z.infer<typeof performanceSchema>;

const alertsSchema = z.object({
  /** Show demo/simulated events on this overlay (always labelled as DEMO). */
  showDemo: z.boolean().default(true),
  durationMs: z.number().int().min(1000).max(30000).default(5000),
});

export const overlayConfigSchema = z.object({
  background: backgroundSchema.prefault({}),
  /** Undefined only for overlays created before Milestone 2 – filled by resolveLayout(). */
  layout: layoutSchema.optional(),
  alerts: alertsSchema.prefault({}),
  performance: performanceSchema.prefault({}),
  /** Gaming Animated Frame (artwork around a transparent gameplay window). Absent = no frame. */
  frame: frameSchema.optional(),
});
export type OverlayConfig = z.infer<typeof overlayConfigSchema>;
export type ResolvedOverlayConfig = OverlayConfig & { layout: OverlayLayout };

/** Update accepted from the dashboard. background/layout replace, alerts/performance merge. */
export const overlayConfigPatchSchema = z.object({
  background: backgroundSchema.optional(),
  layout: layoutSchema.optional(),
  alerts: alertsSchema.partial().optional(),
  performance: performanceSchema.partial().optional(),
  /** Replaces the frame section; null removes it. */
  frame: frameSchema.nullable().optional(),
});
export type OverlayConfigPatch = z.infer<typeof overlayConfigPatchSchema>;

/** Parses stored JSON, filling defaults; invalid sections fall back to defaults individually. */
export function normalizeOverlayConfig(raw: unknown): OverlayConfig {
  const parsed = overlayConfigSchema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data;
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const pick = <T,>(schema: z.ZodType<T>, v: unknown): T | undefined => {
    const r = schema.safeParse(v);
    return r.success ? r.data : undefined;
  };
  return overlayConfigSchema.parse({
    background: pick(backgroundSchema, obj.background),
    layout: pick(layoutSchema, obj.layout),
    alerts: pick(alertsSchema, obj.alerts),
    performance: pick(performanceSchema, obj.performance),
    frame: pick(frameSchema, obj.frame),
  });
}

export function mergeOverlayConfig(current: OverlayConfig, patch: OverlayConfigPatch): OverlayConfig {
  return overlayConfigSchema.parse({
    background: patch.background ?? current.background,
    layout: patch.layout ?? current.layout,
    alerts: { ...current.alerts, ...patch.alerts },
    performance: { ...current.performance, ...patch.performance },
    frame: patch.frame === null ? undefined : (patch.frame ?? current.frame),
  });
}

/** Ensures a layout exists (overlays from Milestone 1 get the default layout for their kind). */
export function resolveLayout(kind: OverlayKindName, width: number, height: number, config: OverlayConfig): ResolvedOverlayConfig {
  if (config.layout) return config as ResolvedOverlayConfig;
  const built = buildTemplate(defaultTemplateForKind(kind), width, height);
  const hasLegacyBg = config.background.layers.length > 0;
  return { ...config, background: hasLegacyBg ? config.background : built.background, layout: built.layout };
}

/** Config for a brand-new overlay. */
export function initialOverlayConfig(kind: OverlayKindName, width: number, height: number): ResolvedOverlayConfig {
  const cfg = resolveLayout(kind, width, height, normalizeOverlayConfig({}));
  if (kind === "GAMING_FRAME") return { ...cfg, frame: buildFrame("fantasy-warrior", width, height) };
  return cfg;
}

/** Scales a layout when the canvas resolution changes (positions by axis, sizes uniformly). */
export function scaleLayout(layout: OverlayLayout, fromW: number, fromH: number, toW: number, toH: number): OverlayLayout {
  const rx = toW / fromW;
  const ry = toH / fromH;
  const rs = Math.min(rx, ry);
  return {
    elements: layout.elements.map((e) => {
      const cx = (e.x + e.w / 2) * rx;
      const cy = (e.y + e.h / 2) * ry;
      const w = Math.max(8, Math.round(e.w * rs));
      const h = Math.max(8, Math.round(e.h * rs));
      const props = { ...e.props } as Record<string, unknown>;
      if (e.type === "text") props.size = Math.max(8, Math.round((e.props.size as number) * rs));
      if (e.type === "chat") props.fontSize = Math.max(10, Math.round((e.props.fontSize as number) * rs));
      return { ...e, x: Math.round(cx - w / 2), y: Math.round(cy - h / 2), w, h, props } as OverlayElement;
    }),
  };
}

/** Content snapshot stored by templates and scenes. */
export const snapshotSchema = z.object({
  background: backgroundSchema,
  layout: layoutSchema,
  /** Present when the snapshot was taken from an overlay with a Gaming Frame. */
  frame: frameSchema.optional(),
});
export type OverlaySnapshot = z.infer<typeof snapshotSchema>;
