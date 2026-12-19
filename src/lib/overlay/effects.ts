import { z } from "zod";

/** Background effect library (Milestone 2). Each id has a renderer in src/components/overlay/effects. */
export const EFFECT_IDS = [
  "neon-grid",
  "cyber-city",
  "galaxy",
  "starfield",
  "digital-rain",
  "rgb-waves",
  "energy-particles",
  "lightning",
  "plasma",
  "fire-sparks",
  "smoke",
  "aurora",
  "cyber-tunnel",
  "matrix",
  "audio-particles",
] as const;
export type EffectId = (typeof EFFECT_IDS)[number];

export interface EffectInfo {
  label: string;
  description: string;
  engine: "canvas" | "webgl";
  /** Default flow direction in degrees (0 = right, 90 = down). */
  direction: number;
  color: string;
  color2: string;
  /** Relative GPU/CPU cost (1 light – 3 heavy) used by the performance hints. */
  cost: 1 | 2 | 3;
}

export const EFFECTS: Record<EffectId, EffectInfo> = {
  "neon-grid": { label: "Neon Grid", description: "Lưới phối cảnh retro chạy về phía người xem", engine: "canvas", direction: 90, color: "#00E5FF", color2: "#A855F7", cost: 1 },
  "cyber-city": { label: "Cyberpunk City", description: "Đường chân trời thành phố nhiều lớp parallax, cửa sổ neon", engine: "canvas", direction: 180, color: "#FF3CAC", color2: "#00E5FF", cost: 1 },
  galaxy: { label: "Galaxy Space", description: "Thiên hà xoắn ốc xoay chậm", engine: "canvas", direction: 0, color: "#A855F7", color2: "#00E5FF", cost: 2 },
  starfield: { label: "Starfield", description: "Bay xuyên trường sao", engine: "canvas", direction: 0, color: "#F5F7FF", color2: "#00E5FF", cost: 1 },
  "digital-rain": { label: "Digital Rain", description: "Vệt sáng rơi theo hướng tùy chỉnh", engine: "canvas", direction: 90, color: "#00E5FF", color2: "#267BFF", cost: 1 },
  "rgb-waves": { label: "RGB Waves", description: "Sóng sin chuyển màu RGB", engine: "canvas", direction: 0, color: "#FF3CAC", color2: "#00E5FF", cost: 1 },
  "energy-particles": { label: "Energy Particles", description: "Hạt năng lượng phát sáng trôi theo hướng", engine: "canvas", direction: 270, color: "#00E5FF", color2: "#A855F7", cost: 2 },
  lightning: { label: "Lightning Storm", description: "Sét phân nhánh và chớp sáng", engine: "canvas", direction: 90, color: "#9BE7FF", color2: "#267BFF", cost: 1 },
  plasma: { label: "Plasma", description: "Plasma chuyển động (WebGL shader)", engine: "webgl", direction: 0, color: "#A855F7", color2: "#00E5FF", cost: 2 },
  "fire-sparks": { label: "Fire Sparks", description: "Tàn lửa bay lên", engine: "canvas", direction: 270, color: "#FF3CAC", color2: "#FFB020", cost: 2 },
  smoke: { label: "Smoke", description: "Khói mềm trôi chậm", engine: "canvas", direction: 0, color: "#7C8DB5", color2: "#A855F7", cost: 2 },
  aurora: { label: "Aurora", description: "Cực quang dải màu (WebGL shader)", engine: "webgl", direction: 0, color: "#00FF9C", color2: "#A855F7", cost: 2 },
  "cyber-tunnel": { label: "Cyber Tunnel", description: "Đường hầm lưới neon (WebGL shader)", engine: "webgl", direction: 0, color: "#00E5FF", color2: "#FF3CAC", cost: 3 },
  matrix: { label: "Matrix", description: "Cột ký tự rơi", engine: "canvas", direction: 90, color: "#00FF9C", color2: "#E6FFF5", cost: 1 },
  "audio-particles": {
    label: "Audio Reactive Particles",
    description: "Vòng hạt phản ứng theo năng lượng: hiện theo nhịp sự kiện LIVE (gift/like/chat); nhận âm thanh từ Music Player ở Milestone 4",
    engine: "canvas",
    direction: 0,
    color: "#00E5FF",
    color2: "#FF3CAC",
    cost: 2,
  },
};

export const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Màu dạng #RRGGBB");

export const effectLayerSchema = z.object({
  id: z.string().min(1).max(32),
  effect: z.enum(EFFECT_IDS),
  enabled: z.boolean().default(true),
  speed: z.number().min(0.1).max(3).default(1),
  intensity: z.number().min(0).max(2).default(1),
  density: z.number().min(0.1).max(2).default(1),
  brightness: z.number().min(0.2).max(2).default(1),
  color: hexColor.default("#00E5FF"),
  color2: hexColor.default("#A855F7"),
  opacity: z.number().min(0).max(1).default(1),
  direction: z.number().min(0).max(360).default(90),
  blur: z.number().min(0).max(20).default(0),
  particleSize: z.number().min(0.25).max(4).default(1),
});
export type EffectLayer = z.infer<typeof effectLayerSchema>;

export const MAX_EFFECT_LAYERS = 5;

export function newEffectLayer(effect: EffectId, id: string, overrides: Partial<EffectLayer> = {}): EffectLayer {
  const info = EFFECTS[effect];
  return effectLayerSchema.parse({ id, effect, color: info.color, color2: info.color2, direction: info.direction, ...overrides });
}
