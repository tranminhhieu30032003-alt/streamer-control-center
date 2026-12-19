import { z } from "zod";
import { hexColor } from "./effects";
import { FONTS } from "./elements";

/**
 * Gaming Animated Frame – a portrait frame with animated artwork above and below a fully
 * transparent gameplay window. Stored as the optional `frame` section of an overlay config and
 * rendered by src/components/overlay/frame. Geometry is in canvas pixels of the overlay.
 */

// ───────────────────────────── vocabularies ─────────────────────────────

export const ARTWORK_CATEGORIES = ["fantasy", "anime", "cyberpunk", "galaxy", "dark-warrior", "magic", "esports", "minimal-neon"] as const;
export type ArtworkCategory = (typeof ARTWORK_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<ArtworkCategory, string> = {
  fantasy: "Fantasy",
  anime: "Anime",
  cyberpunk: "Cyberpunk",
  galaxy: "Galaxy",
  "dark-warrior": "Dark Warrior",
  magic: "Magic",
  esports: "Esports",
  "minimal-neon": "Minimal Neon",
};

export const BUILTIN_ARTWORKS = [
  { id: "fantasy-warrior", name: "Fantasy Warrior", category: "fantasy" },
  { id: "galaxy-hero", name: "Galaxy Hero", category: "galaxy" },
  { id: "dark-magic", name: "Dark Magic", category: "magic" },
  { id: "neon-cyberpunk", name: "Neon Cyberpunk", category: "cyberpunk" },
  { id: "ice-kingdom", name: "Ice Kingdom", category: "fantasy" },
  { id: "fire-dragon", name: "Fire Dragon", category: "dark-warrior" },
  { id: "celestial-light", name: "Celestial Light", category: "anime" },
  { id: "esports-neon", name: "Esports Neon", category: "esports" },
  { id: "minimal-neon", name: "Minimal Neon", category: "minimal-neon" },
] as const satisfies readonly { id: string; name: string; category: ArtworkCategory }[];
export type BuiltinArtworkId = (typeof BUILTIN_ARTWORKS)[number]["id"];
export const BUILTIN_ARTWORK_IDS = BUILTIN_ARTWORKS.map((a) => a.id) as BuiltinArtworkId[];

export const MOTION_TYPES = ["none", "zoom", "pan", "parallax"] as const;
export const MOTION_LABEL: Record<(typeof MOTION_TYPES)[number], string> = {
  none: "Đứng yên",
  zoom: "Zoom chậm (vào/ra)",
  pan: "Lia trái ↔ phải",
  parallax: "Parallax nhiều lớp",
};

export const PARTICLE_TYPES = ["floating", "magic-dust", "stars", "sparks", "fireflies", "embers", "snow"] as const;
export type ParticleType = (typeof PARTICLE_TYPES)[number];
export const PARTICLE_LABEL: Record<ParticleType, string> = {
  floating: "Hạt bay lơ lửng",
  "magic-dust": "Bụi phép thuật",
  stars: "Sao lấp lánh",
  sparks: "Tia năng lượng",
  fireflies: "Đom đóm",
  embers: "Tàn lửa",
  snow: "Tuyết",
};

export const MAGIC_IDS = ["aura", "ring", "lightning", "rays", "orb", "runes", "waves", "smoke", "fire", "aurora"] as const;
export type MagicId = (typeof MAGIC_IDS)[number];
export const MAGIC_LABEL: Record<MagicId, string> = {
  aura: "Hào quang năng lượng",
  ring: "Vòng phép thuật",
  lightning: "Tia sét",
  rays: "Tia sáng",
  orb: "Quả cầu phát sáng",
  runes: "Ký tự cổ bay",
  waves: "Sóng năng lượng",
  smoke: "Khói",
  fire: "Lửa",
  aurora: "Cực quang",
};
/** At most this many magic effects per area – keeps the frame readable and light. */
export const MAX_MAGIC_PER_AREA = 3;

export const GAME_ASPECTS = ["16:9", "16:10", "1:1", "custom"] as const;
export type GameAspect = (typeof GAME_ASPECTS)[number];
export const ASPECT_RATIO: Record<Exclude<GameAspect, "custom">, number> = { "16:9": 16 / 9, "16:10": 16 / 10, "1:1": 1 };

// ───────────────────────────── schemas ─────────────────────────────

export const artworkRefSchema = z.object({
  kind: z.enum(["builtin", "media"]),
  id: z.string().min(1).max(40),
});
export type ArtworkRef = z.infer<typeof artworkRefSchema>;

const coord = z.number().min(-8192).max(8192);

export const gameAreaSchema = z.object({
  aspect: z.enum(GAME_ASPECTS).default("16:9"),
  x: coord.default(0),
  y: coord.default(560),
  w: z.number().min(40).max(8192).default(1080),
  h: z.number().min(40).max(8192).default(608),
  border: z
    .object({
      enabled: z.boolean().default(true),
      width: z.number().min(1).max(24).default(3),
      color: hexColor.default("#00E5FF"),
      color2: hexColor.default("#A855F7"),
      glow: z.number().min(0).max(60).default(18),
    })
    .prefault({}),
});
export type GameArea = z.infer<typeof gameAreaSchema>;

export const motionSchema = z.object({
  type: z.enum(MOTION_TYPES).default("parallax"),
  speed: z.number().min(0.1).max(3).default(1),
  /** Strength of zoom / pan / parallax (0 – 1). Uniform scale only, never stretched. */
  amount: z.number().min(0).max(1).default(0.5),
  /** Vertical focus of the artwork (0 top – 1 bottom) when it is cropped to fill the canvas. */
  focusY: z.number().min(0).max(1).default(0.5),
  brightness: z.number().min(0.3).max(1.6).default(1),
  saturation: z.number().min(0).max(2).default(1),
  sweepColor: hexColor.default("#FFFFFF"),
});
export type FrameMotion = z.infer<typeof motionSchema>;

/** Animation defaults saved with an uploaded artwork (applied when it is picked). */
export const artworkSettingsSchema = motionSchema.pick({ type: true, speed: true, amount: true, focusY: true, brightness: true, saturation: true }).partial();
export type ArtworkSettings = z.infer<typeof artworkSettingsSchema>;

export const particlesSchema = z.object({
  type: z.enum(PARTICLE_TYPES).default("magic-dust"),
  count: z.number().int().min(0).max(300).default(70),
  speed: z.number().min(0.1).max(3).default(1),
  size: z.number().min(0.25).max(4).default(1),
  opacity: z.number().min(0).max(1).default(0.9),
  color: hexColor.default("#00E5FF"),
  color2: hexColor.default("#A855F7"),
  /** Drift direction in degrees (0 right, 90 down, 270 up). */
  direction: z.number().min(0).max(360).default(270),
});
export type FrameParticles = z.infer<typeof particlesSchema>;

export const textItemSchema = z.object({
  enabled: z.boolean().default(false),
  text: z.string().max(60).default(""),
  size: z.number().min(12).max(220).default(64),
  color: hexColor.default("#F5F7FF"),
});
export type FrameText = z.infer<typeof textItemSchema>;

const magicList = z.array(z.enum(MAGIC_IDS)).max(MAX_MAGIC_PER_AREA).default([]);

const textBlock = {
  font: z.enum(FONTS).default("Orbitron"),
  glowColor: hexColor.default("#00E5FF"),
  /** Position of the text block inside its area (0 – 1). */
  textX: z.number().min(0).max(1).default(0.5),
  textY: z.number().min(0).max(1).default(0.5),
};

export const topAreaSchema = z.object({
  particles: z.boolean().default(true),
  lightSweep: z.boolean().default(true),
  magic: magicList,
  streamerName: textItemSchema.prefault({}),
  gameName: textItemSchema.prefault({}),
  customText: textItemSchema.prefault({}),
  ...textBlock,
});

export const bottomAreaSchema = z.object({
  particles: z.boolean().default(true),
  lightSweep: z.boolean().default(false),
  /** Neon energy line along the edge of the gameplay window; pulses with live events / audio. */
  energy: z.boolean().default(true),
  magic: magicList,
  streamerName: textItemSchema.prefault({}),
  logo: z
    .object({
      enabled: z.boolean().default(false),
      mediaId: z.string().max(40).nullable().default(null),
      size: z.number().min(40).max(600).default(180),
    })
    .prefault({}),
  /** Frequency bars from the Web Audio analyser – only drawn while a real audio signal is active. */
  visualizer: z.boolean().default(false),
  ...textBlock,
  textY: z.number().min(0).max(1).default(0.55),
});

export const giftReactionSchema = z.object({
  enabled: z.boolean().default(true),
  rose: z.boolean().default(true),
  special: z.boolean().default(true),
  legendary: z.boolean().default(true),
  sound: z.boolean().default(true),
  volume: z.number().min(0).max(1).default(0.6),
  /** Gift value (unit value × quantity) from which a gift counts as special / legendary. */
  specialMin: z.number().int().min(2).max(1_000_000).default(99),
  legendaryMin: z.number().int().min(2).max(10_000_000).default(1000),
});
export type GiftReactionConfig = z.infer<typeof giftReactionSchema>;

export const audioReactionSchema = z.object({
  /** The overlay asks the browser for an audio input; nothing reacts unless a real signal arrives. */
  enabled: z.boolean().default(false),
  sensitivity: z.number().min(0.2).max(3).default(1),
  particles: z.boolean().default(true),
  glow: z.boolean().default(true),
});

export const frameSchema = z.object({
  enabled: z.boolean().default(true),
  presetId: z.string().max(40).nullable().default(null),
  artwork: artworkRefSchema.nullable().default({ kind: "builtin", id: "fantasy-warrior" }),
  /** Optional different artwork for the bottom area (null = continue the main artwork). */
  bottomArtwork: artworkRefSchema.nullable().default(null),
  game: gameAreaSchema.prefault({}),
  areas: z
    .object({
      /** true: top/bottom artwork reach the gameplay window exactly. */
      link: z.boolean().default(true),
      top: z.number().min(0).max(8192).default(560),
      bottom: z.number().min(0).max(8192).default(752),
    })
    .prefault({}),
  motion: motionSchema.prefault({}),
  particles: particlesSchema.prefault({}),
  magic: z
    .object({
      color: hexColor.default("#00E5FF"),
      color2: hexColor.default("#A855F7"),
      intensity: z.number().min(0.2).max(2).default(1),
    })
    .prefault({}),
  top: topAreaSchema.prefault({}),
  bottom: bottomAreaSchema.prefault({}),
  gift: giftReactionSchema.prefault({}),
  audio: audioReactionSchema.prefault({}),
  /** Calibration guide: outlines the gameplay window on the stream so the game source can be aligned. */
  guide: z.boolean().default(false),
});
export type FrameConfig = z.infer<typeof frameSchema>;

// ───────────────────────────── geometry ─────────────────────────────

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Keeps the gameplay window inside the canvas and, for fixed aspect presets, at the exact ratio
 * (height follows width). Returns integer pixels.
 */
export function clampGame(game: GameArea, W: number, H: number): GameArea {
  const ratio = game.aspect === "custom" ? null : ASPECT_RATIO[game.aspect];
  let w = Math.min(Math.max(40, game.w), W);
  let h = ratio ? w / ratio : Math.min(Math.max(40, game.h), H);
  if (h > H) {
    h = H;
    if (ratio) w = h * ratio;
  }
  w = Math.round(w);
  h = Math.round(h);
  const x = Math.round(Math.min(Math.max(0, game.x), W - w));
  const y = Math.round(Math.min(Math.max(0, game.y), H - h));
  return { ...game, x, y, w, h };
}

/** Top / bottom artwork areas (clamped so they never overlap the gameplay window). */
export function frameAreas(frame: FrameConfig, W: number, H: number): { game: Rect; top: Rect; bottom: Rect } {
  const g = clampGame(frame.game, W, H);
  const maxTop = g.y;
  const maxBottom = H - (g.y + g.h);
  const topH = frame.areas.link ? maxTop : Math.min(frame.areas.top, maxTop);
  const botH = frame.areas.link ? maxBottom : Math.min(frame.areas.bottom, maxBottom);
  return {
    game: { x: g.x, y: g.y, w: g.w, h: g.h },
    top: { x: 0, y: 0, w: W, h: Math.max(0, Math.round(topH)) },
    bottom: { x: 0, y: H - Math.max(0, Math.round(botH)), w: W, h: Math.max(0, Math.round(botH)) },
  };
}

/** CSS clip-path that paints the top and bottom areas only – the gameplay window is never painted. */
export function frameClipPath(frame: FrameConfig, W: number, H: number): string {
  const { top, bottom } = frameAreas(frame, W, H);
  const parts: string[] = [];
  if (top.h > 0) parts.push(`M0 0H${W}V${top.h}H0Z`);
  if (bottom.h > 0) parts.push(`M0 ${bottom.y}H${W}V${H}H0Z`);
  return parts.length ? `path("${parts.join("")}")` : "inset(50%)";
}

/** Default gameplay window for a canvas: full width 16:9, slightly above centre (TikTok layout). */
export function defaultGame(W: number, H: number): GameArea {
  const w = W;
  const h = Math.round(w / ASPECT_RATIO["16:9"]);
  const y = Math.round(Math.max(0, (H - h) / 2 - H * 0.05));
  return clampGame(gameAreaSchema.parse({ x: 0, y, w, h }), W, H);
}

// ───────────────────────────── gifts ─────────────────────────────

export type GiftTier = "rose" | "special" | "legendary";

/** Classifies a real gift event for the frame reaction (null = no reaction). */
export function giftTier(gift: { giftName: string; quantity: number; unitValue?: number }, cfg: GiftReactionConfig): GiftTier | null {
  if (!cfg.enabled) return null;
  const value = gift.unitValue !== undefined ? gift.unitValue * gift.quantity : 0;
  if (cfg.legendary && value >= cfg.legendaryMin) return "legendary";
  if (cfg.special && value >= cfg.specialMin) return "special";
  if (cfg.rose && /rose|hoa\s*h[oồ]ng/i.test(gift.giftName)) return "rose";
  return null;
}

/** How long each reaction stays on screen. */
export const REACTION_MS: Record<GiftTier, number> = { rose: 3200, special: 3000, legendary: 4500 };

// ───────────────────────────── presets ─────────────────────────────

type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? (T[K] extends unknown[] ? T[K] : DeepPartial<T[K]>) : T[K] };

export interface FramePreset {
  id: string;
  name: string;
  description: string;
  accent: string;
  artwork: BuiltinArtworkId;
  frame: DeepPartial<FrameConfig>;
}

const txt = (text: string, size: number, color = "#F5F7FF") => ({ enabled: true, text, size, color });

export const FRAME_PRESETS: FramePreset[] = [
  {
    id: "fantasy-warrior",
    name: "FANTASY WARRIOR",
    description: "Lâu đài, núi xa, bụi phép vàng – hợp game MOBA/nhập vai",
    accent: "#FFC857",
    artwork: "fantasy-warrior",
    frame: {
      game: { border: { color: "#FFC857", color2: "#FF7A18", glow: 20, width: 3, enabled: true } },
      motion: { type: "parallax", speed: 0.8, amount: 0.5, sweepColor: "#FFE6A8" },
      particles: { type: "magic-dust", count: 80, color: "#FFC857", color2: "#FFFFFF", direction: 270, speed: 0.8 },
      magic: { color: "#FFC857", color2: "#FF7A18", intensity: 1 },
      top: { magic: ["rays", "aura"], gameName: txt("LIVE GAMING", 46, "#FFE6A8"), glowColor: "#FF9F1C", font: "Bebas Neue", textY: 0.62 },
      bottom: { magic: ["ring"], energy: true, streamerName: txt("STREAMER", 72, "#FFFFFF"), glowColor: "#FFC857", font: "Bebas Neue" },
    },
  },
  {
    id: "galaxy-hero",
    name: "GALAXY HERO",
    description: "Thiên hà tím xanh, sao lấp lánh, quả cầu năng lượng",
    accent: "#A855F7",
    artwork: "galaxy-hero",
    frame: {
      game: { border: { color: "#A855F7", color2: "#00E5FF", glow: 22, width: 3, enabled: true } },
      motion: { type: "zoom", speed: 0.7, amount: 0.45, sweepColor: "#D9C2FF" },
      particles: { type: "stars", count: 90, color: "#FFFFFF", color2: "#B98CFF", direction: 90, speed: 0.4 },
      magic: { color: "#A855F7", color2: "#00E5FF", intensity: 1 },
      top: { magic: ["orb", "aurora"], streamerName: txt("GALAXY HERO", 70), glowColor: "#A855F7", font: "Orbitron", textY: 0.55 },
      bottom: { magic: ["waves"], energy: true, glowColor: "#00E5FF" },
    },
  },
  {
    id: "dark-magic",
    name: "DARK MAGIC",
    description: "Rừng tối, vòng phép tím, ký tự cổ, khói mờ",
    accent: "#B14CFF",
    artwork: "dark-magic",
    frame: {
      game: { border: { color: "#B14CFF", color2: "#FF3CAC", glow: 24, width: 3, enabled: true } },
      motion: { type: "parallax", speed: 0.6, amount: 0.55, sweepColor: "#E2B8FF", brightness: 0.95 },
      particles: { type: "fireflies", count: 50, color: "#D08CFF", color2: "#7CF7FF", speed: 0.7 },
      magic: { color: "#B14CFF", color2: "#FF3CAC", intensity: 1.1 },
      top: { magic: ["runes", "smoke"], customText: txt("DARK MAGIC", 72, "#F0D9FF"), glowColor: "#B14CFF", font: "Audiowide", textY: 0.6 },
      bottom: { magic: ["ring", "smoke"], energy: true, glowColor: "#B14CFF" },
    },
  },
  {
    id: "neon-cyberpunk",
    name: "NEON CYBERPUNK",
    description: "Thành phố neon hồng/xanh, tia năng lượng, mưa sáng",
    accent: "#FF3CAC",
    artwork: "neon-cyberpunk",
    frame: {
      game: { border: { color: "#FF3CAC", color2: "#00E5FF", glow: 22, width: 3, enabled: true } },
      motion: { type: "pan", speed: 0.6, amount: 0.4, sweepColor: "#9FF6FF" },
      particles: { type: "sparks", count: 60, color: "#00E5FF", color2: "#FF3CAC", direction: 270, speed: 1.2 },
      magic: { color: "#FF3CAC", color2: "#00E5FF", intensity: 1 },
      top: { magic: ["lightning"], streamerName: txt("NEON CITY", 76, "#FFFFFF"), glowColor: "#FF3CAC", font: "Orbitron", textY: 0.5 },
      bottom: { magic: ["waves"], energy: true, glowColor: "#00E5FF", font: "Orbitron" },
    },
  },
  {
    id: "ice-kingdom",
    name: "ICE KINGDOM",
    description: "Vương quốc băng, tuyết rơi, ánh sáng lạnh",
    accent: "#7FDBFF",
    artwork: "ice-kingdom",
    frame: {
      game: { border: { color: "#BFF3FF", color2: "#4FA8FF", glow: 18, width: 3, enabled: true } },
      motion: { type: "zoom", speed: 0.6, amount: 0.4, sweepColor: "#E8FBFF" },
      particles: { type: "snow", count: 110, color: "#FFFFFF", color2: "#BFF3FF", direction: 100, speed: 0.6 },
      magic: { color: "#7FDBFF", color2: "#FFFFFF", intensity: 0.9 },
      top: { magic: ["aurora", "rays"], customText: txt("ICE KINGDOM", 70, "#E8FBFF"), glowColor: "#4FA8FF", font: "Exo 2", textY: 0.6 },
      bottom: { magic: ["aura"], energy: true, glowColor: "#7FDBFF" },
    },
  },
  {
    id: "fire-dragon",
    name: "FIRE DRAGON",
    description: "Núi lửa, rồng lửa, tàn lửa bay – mạnh mẽ",
    accent: "#FF5A1F",
    artwork: "fire-dragon",
    frame: {
      game: { border: { color: "#FF5A1F", color2: "#FFC300", glow: 24, width: 3, enabled: true } },
      motion: { type: "parallax", speed: 0.9, amount: 0.55, sweepColor: "#FFD29A" },
      particles: { type: "embers", count: 90, color: "#FF7A18", color2: "#FFD23F", direction: 270, speed: 1.1 },
      magic: { color: "#FF5A1F", color2: "#FFC300", intensity: 1.1 },
      top: { magic: ["fire", "aura"], streamerName: txt("FIRE DRAGON", 76, "#FFE3C2"), glowColor: "#FF5A1F", font: "Bebas Neue", textY: 0.62 },
      bottom: { magic: ["fire"], energy: true, glowColor: "#FF7A18", font: "Bebas Neue" },
    },
  },
  {
    id: "celestial-light",
    name: "CELESTIAL LIGHT",
    description: "Bầu trời hoàng hôn kiểu anime, tia sáng thiên giới",
    accent: "#FFB3D9",
    artwork: "celestial-light",
    frame: {
      game: { border: { color: "#FFD6EC", color2: "#FFE9A8", glow: 18, width: 3, enabled: true } },
      motion: { type: "zoom", speed: 0.5, amount: 0.35, sweepColor: "#FFF5D6", brightness: 1.05 },
      particles: { type: "floating", count: 60, color: "#FFFFFF", color2: "#FFC6E5", direction: 290, speed: 0.6 },
      magic: { color: "#FFD6EC", color2: "#FFE9A8", intensity: 0.9 },
      top: { magic: ["rays", "orb"], customText: txt("CELESTIAL", 70, "#FFFFFF"), glowColor: "#FF8FC8", font: "Exo 2", textY: 0.55 },
      bottom: { magic: ["aura"], energy: true, glowColor: "#FFB3D9" },
    },
  },
  {
    id: "esports-neon",
    name: "ESPORTS NEON",
    description: "Sân khấu esports, đèn quét, góc khung thể thao",
    accent: "#00E5FF",
    artwork: "esports-neon",
    frame: {
      game: { border: { color: "#00E5FF", color2: "#267BFF", glow: 20, width: 4, enabled: true } },
      motion: { type: "pan", speed: 0.5, amount: 0.3, sweepColor: "#BFF8FF" },
      particles: { type: "sparks", count: 50, color: "#00E5FF", color2: "#FFFFFF", direction: 270, speed: 1 },
      magic: { color: "#00E5FF", color2: "#267BFF", intensity: 1 },
      top: { magic: ["rays"], streamerName: txt("ESPORTS LIVE", 78, "#FFFFFF"), gameName: txt("RANKED", 40, "#9FF6FF"), glowColor: "#00E5FF", font: "Orbitron", textY: 0.52 },
      bottom: { magic: ["waves"], energy: true, glowColor: "#00E5FF", font: "Orbitron" },
    },
  },
];

function deepMerge<T>(base: T, patch: unknown): T {
  if (!patch || typeof patch !== "object" || Array.isArray(patch)) return (patch === undefined ? base : patch) as T;
  const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
  for (const [k, v] of Object.entries(patch)) {
    const b = out[k];
    out[k] = b && typeof b === "object" && !Array.isArray(b) && v && typeof v === "object" && !Array.isArray(v) ? deepMerge(b, v) : v;
  }
  return out as T;
}

/** A complete frame for the canvas. Keeps an existing gameplay window (the streamer's calibration). */
export function buildFrame(presetId: string | null, W: number, H: number, keepGame?: GameArea): FrameConfig {
  const preset = FRAME_PRESETS.find((p) => p.id === presetId);
  const base = frameSchema.parse({});
  const merged = preset ? deepMerge(base, preset.frame) : base;
  const game = keepGame
    ? { ...keepGame, border: { ...keepGame.border, ...(preset?.frame.game?.border ?? {}) } }
    : { ...defaultGame(W, H), border: merged.game.border };
  return frameSchema.parse({
    ...merged,
    presetId: preset?.id ?? null,
    artwork: preset ? { kind: "builtin", id: preset.artwork } : merged.artwork,
    game: clampGame(gameAreaSchema.parse(game), W, H),
  });
}

/** Particle budget for a performance mode (before the adaptive quality factor). */
export function particleBudget(count: number, mode: "quality" | "balanced" | "low-power"): number {
  const f = mode === "low-power" ? 0.4 : mode === "balanced" ? 0.8 : 1;
  return Math.max(0, Math.min(300, Math.round(count * f)));
}
