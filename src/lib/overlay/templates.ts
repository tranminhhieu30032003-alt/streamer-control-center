import type { EnterAnimation, LoopAnimation } from "./animations";
import { newEffectLayer, type EffectId, type EffectLayer } from "./effects";
import { defaultProps, elementSchema, ELEMENT_LABEL, type ElementType, type OverlayElement } from "./elements";

/**
 * Resolution-independent template format used by presets, scene templates and default layouts.
 * Positions are fractions of the canvas (cx, cy = element centre). Sizes are either fractions of the
 * canvas width/height (wf/hf) or of the shorter side (wu/hu), so one template fits 1080×1920,
 * 1920×1080, 1080×1080 and custom sizes.
 */
export interface ElementSpec {
  type: ElementType;
  name?: string;
  cx: number;
  cy: number;
  wf?: number;
  hf?: number;
  wu?: number;
  hu?: number;
  rotation?: number;
  opacity?: number;
  enter?: EnterAnimation;
  loop?: LoopAnimation;
  /** Text size / font sizes expressed in units of the shorter side (e.g. 0.06). */
  sizeU?: number;
  props?: Record<string, unknown>;
}

export interface EffectSpec {
  effect: EffectId;
  overrides?: Partial<Omit<EffectLayer, "id" | "effect">>;
}

export interface TemplateSpec {
  id: string;
  name: string;
  description: string;
  accent: string;
  background: EffectSpec[];
  elements: ElementSpec[];
}

let seq = 0;
export function newId(prefix = "el"): string {
  seq = (seq + 1) % 1e6;
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function buildElement(spec: ElementSpec, W: number, H: number): OverlayElement {
  const m = Math.min(W, H);
  const w = Math.round(spec.wf !== undefined ? spec.wf * W : (spec.wu ?? 0.3) * m);
  const h = Math.round(spec.hf !== undefined ? spec.hf * H : (spec.hu ?? 0.1) * m);
  const props: Record<string, unknown> = { ...(spec.props ?? {}) };
  if (spec.sizeU !== undefined) {
    if (spec.type === "text") props.size = Math.max(8, Math.round(spec.sizeU * m));
    if (spec.type === "chat") props.fontSize = Math.max(10, Math.round(spec.sizeU * m));
  }
  if (spec.type === "effect" && !props.layer) props.layer = newEffectLayer("energy-particles", newId("fx"));
  return elementSchema.parse({
    id: newId(),
    type: spec.type,
    name: spec.name ?? ELEMENT_LABEL[spec.type],
    x: Math.round(spec.cx * W - w / 2),
    y: Math.round(spec.cy * H - h / 2),
    w,
    h,
    rotation: spec.rotation ?? 0,
    opacity: spec.opacity ?? 1,
    anim: { enter: spec.enter ?? "none", loop: spec.loop ?? "none" },
    props: defaultProps(spec.type, props),
  });
}

export function buildBackground(specs: EffectSpec[]): EffectLayer[] {
  return specs.map((s) => newEffectLayer(s.effect, newId("fx"), s.overrides ?? {}));
}

export function buildTemplate(t: Pick<TemplateSpec, "background" | "elements">, W: number, H: number) {
  return {
    background: { enabled: t.background.length > 0, layers: buildBackground(t.background) },
    layout: { elements: t.elements.map((e) => buildElement(e, W, H)) },
  };
}

// ───────────────────────────── shared building blocks ─────────────────────────────

const giftAlert = (cy = 0.16): ElementSpec => ({ type: "gift-alert", name: "Gift Alert", cx: 0.5, cy, wf: 0.86, hu: 0.2, enter: "none" });
const chat = (cx = 0.3, cy = 0.8, accent = "#00E5FF"): ElementSpec => ({
  type: "chat",
  name: "Chat",
  cx,
  cy,
  wf: 0.52,
  hf: 0.26,
  sizeU: 0.028,
  props: { accent, maxLines: 7 },
});
const webcam = (style: string, color: string, color2: string, cx = 0.72, cy = 0.8, wu = 0.4, hu = 0.4, extra: Record<string, unknown> = {}): ElementSpec => ({
  type: "webcam",
  name: "Webcam Frame",
  cx,
  cy,
  wu,
  hu,
  props: { style, color, color2, label: "CAM", ...extra },
});
const title = (text: string, cy: number, sizeU: number, color: string, glowColor: string, extra: Record<string, unknown> = {}): ElementSpec => ({
  type: "text",
  name: text.slice(0, 30),
  cx: 0.5,
  cy,
  wf: 0.94,
  hu: sizeU * 1.6,
  sizeU,
  enter: "zoom",
  loop: "glow",
  props: { text, color, glowColor, ...extra },
});

// ───────────────────────────── 8 Overlay Presets ─────────────────────────────

export const OVERLAY_PRESETS: TemplateSpec[] = [
  {
    id: "neon-gaming",
    name: "Neon Gaming",
    description: "Lưới neon cyan/tím, hạt năng lượng, khung webcam neon",
    accent: "#00E5FF",
    background: [
      { effect: "neon-grid", overrides: { opacity: 0.85 } },
      { effect: "energy-particles", overrides: { density: 0.6, opacity: 0.8 } },
    ],
    elements: [giftAlert(), chat(), webcam("neon", "#00E5FF", "#A855F7"), { ...title("LIVE GAMING", 0.05, 0.05, "#F5F7FF", "#00E5FF"), enter: "slide-down" }],
  },
  {
    id: "cyber-arena",
    name: "Cyber Arena",
    description: "Thành phố cyberpunk, sét nhẹ, khung HUD",
    accent: "#FF3CAC",
    background: [
      { effect: "cyber-city", overrides: { opacity: 0.9 } },
      { effect: "lightning", overrides: { intensity: 0.5, opacity: 0.8 } },
    ],
    elements: [
      giftAlert(),
      chat(0.3, 0.8, "#FF3CAC"),
      webcam("hud", "#FF3CAC", "#00E5FF"),
      { type: "shape", name: "HUD Bar", cx: 0.5, cy: 0.05, wf: 0.9, hu: 0.07, props: { fill: "#080B12", fillOpacity: 0.6, stroke: "#FF3CAC", radius: 8, gradientStroke: true, stroke2: "#00E5FF" } },
      { ...title("CYBER ARENA", 0.05, 0.04, "#F5F7FF", "#FF3CAC", { font: "Audiowide" }), enter: "glitch", loop: "flicker" },
    ],
  },
  {
    id: "purple-galaxy",
    name: "Purple Galaxy",
    description: "Thiên hà tím hồng và trường sao",
    accent: "#A855F7",
    background: [
      { effect: "starfield", overrides: { density: 0.7, speed: 0.4, color: "#E9D5FF", color2: "#FF3CAC" } },
      { effect: "galaxy", overrides: { color: "#A855F7", color2: "#FF3CAC" } },
    ],
    elements: [giftAlert(), chat(0.3, 0.8, "#A855F7"), webcam("double", "#A855F7", "#FF3CAC", 0.72, 0.8, 0.4, 0.4, { shape: "circle" })],
  },
  {
    id: "rgb-energy",
    name: "RGB Energy",
    description: "Sóng RGB và vòng hạt phản ứng sự kiện, khung RGB",
    accent: "#FF3CAC",
    background: [
      { effect: "rgb-waves", overrides: { opacity: 0.8 } },
      { effect: "audio-particles", overrides: { opacity: 0.9 } },
    ],
    elements: [giftAlert(), chat(), webcam("rgb", "#FF3CAC", "#00E5FF")],
  },
  {
    id: "blue-lightning",
    name: "Blue Lightning",
    description: "Plasma xanh và bão sét",
    accent: "#267BFF",
    background: [
      { effect: "plasma", overrides: { color: "#0B2A6F", color2: "#267BFF", intensity: 0.6, opacity: 0.7 } },
      { effect: "lightning", overrides: { color: "#9BE7FF", color2: "#267BFF" } },
    ],
    elements: [giftAlert(), chat(0.3, 0.8, "#267BFF"), webcam("neon", "#267BFF", "#00E5FF")],
  },
  {
    id: "dark-esports",
    name: "Dark Esports",
    description: "Khói tối, khung góc kiểu giải đấu",
    accent: "#FF3CAC",
    background: [{ effect: "smoke", overrides: { color: "#3B2A55", color2: "#5A1E3F", opacity: 0.8 } }],
    elements: [
      giftAlert(),
      chat(0.3, 0.8, "#FF3CAC"),
      webcam("corners", "#FF3CAC", "#F5F7FF"),
      { ...title("ESPORTS", 0.05, 0.045, "#F5F7FF", "#FF3CAC", { font: "Bebas Neue", letterSpacing: 12 }), enter: "slide-right", loop: "none" },
    ],
  },
  {
    id: "futuristic-hud",
    name: "Futuristic HUD",
    description: "Đường hầm lưới mờ, panel HUD, đồng hồ đếm ngược",
    accent: "#00E5FF",
    background: [{ effect: "cyber-tunnel", overrides: { intensity: 0.5, opacity: 0.55, speed: 0.6 } }],
    elements: [
      giftAlert(),
      chat(0.3, 0.8),
      webcam("hud", "#00E5FF", "#00FF9C"),
      { type: "shape", name: "HUD Frame", cx: 0.5, cy: 0.5, wf: 0.96, hf: 0.97, props: { fillOpacity: 0, stroke: "#00E5FF", strokeWidth: 2, radius: 4, glow: 10 } },
    ],
  },
  {
    id: "minimal-gaming",
    name: "Minimal Gaming",
    description: "Không nền, chỉ khung webcam mảnh, chat và gift",
    accent: "#00E5FF",
    background: [],
    elements: [giftAlert(), chat(), webcam("neon", "#00E5FF", "#00E5FF", 0.72, 0.8, 0.4, 0.4, { thickness: 3, glow: 10, label: "" })],
  },
];

// ───────────────────────────── 7 Scene templates ─────────────────────────────

export const SCENE_TEMPLATES: (TemplateSpec & { guide: string })[] = [
  {
    id: "starting-soon",
    name: "Starting Soon",
    description: "Màn chờ trước khi lên sóng, có đếm ngược",
    guide: "Hiển thị toàn màn hình. Trong LIVE Studio có thể ẩn game capture ở giai đoạn này.",
    accent: "#00E5FF",
    background: [{ effect: "neon-grid" }, { effect: "energy-particles", overrides: { density: 0.7 } }],
    elements: [
      title("STARTING SOON", 0.4, 0.09, "#F5F7FF", "#00E5FF"),
      { type: "countdown", name: "Countdown", cx: 0.5, cy: 0.55, wf: 0.8, hu: 0.2, props: { label: "", doneText: "LIVE!" }, enter: "fade" },
      chat(0.5, 0.82),
    ],
  },
  {
    id: "main-gaming",
    name: "Main Gaming",
    description: "Gameplay (thêm trong LIVE Studio) + webcam, chat, gift alert",
    guide: "Đặt Game Capture của LIVE Studio bên dưới overlay này. Background Neon nên dùng URL Background riêng đặt dưới game.",
    accent: "#00E5FF",
    background: [],
    elements: [giftAlert(), chat(), webcam("neon", "#00E5FF", "#A855F7")],
  },
  {
    id: "full-gameplay",
    name: "Full Gameplay",
    description: "Tối giản để gameplay chiếm toàn màn hình",
    guide: "Ẩn webcam trong LIVE Studio nếu muốn; overlay chỉ còn gift alert và chat nhỏ.",
    accent: "#00E5FF",
    background: [],
    elements: [giftAlert(0.12), { ...chat(0.26, 0.86), wf: 0.46, hf: 0.18 }],
  },
  {
    id: "just-chatting",
    name: "Just Chatting",
    description: "Webcam lớn ở giữa, nền chuyển động",
    guide: "Đặt Camera của LIVE Studio trùng với khung webcam lớn.",
    accent: "#A855F7",
    background: [{ effect: "aurora", overrides: { opacity: 0.7 } }, { effect: "starfield", overrides: { density: 0.5, speed: 0.3 } }],
    elements: [webcam("double", "#A855F7", "#00E5FF", 0.5, 0.42, 0.62, 0.62), chat(0.5, 0.84), giftAlert(0.11)],
  },
  {
    id: "gift-celebration",
    name: "Gift Celebration",
    description: "Màn ăn mừng khi nhận quà lớn",
    guide: "Kích hoạt khi có quà lớn, sau đó quay lại Main Gaming.",
    accent: "#FF3CAC",
    background: [{ effect: "fire-sparks" }, { effect: "lightning", overrides: { intensity: 0.8 } }],
    elements: [title("CẢM ƠN BẠN!", 0.35, 0.09, "#F5F7FF", "#FF3CAC", { gradient: true, color2: "#FFB020" }), giftAlert(0.55)],
  },
  {
    id: "break-time",
    name: "Break Time",
    description: "Tạm nghỉ, có đếm ngược quay lại",
    guide: "Tắt mic trong LIVE Studio khi nghỉ.",
    accent: "#267BFF",
    background: [{ effect: "smoke", overrides: { color: "#1E3A8A", color2: "#4C1D95" } }, { effect: "rgb-waves", overrides: { opacity: 0.5 } }],
    elements: [
      title("BREAK TIME", 0.38, 0.09, "#F5F7FF", "#267BFF"),
      { type: "countdown", name: "Countdown", cx: 0.5, cy: 0.53, wf: 0.8, hu: 0.18, props: { label: "QUAY LẠI SAU", doneText: "ĐANG QUAY LẠI" } },
      chat(0.5, 0.82, "#267BFF"),
    ],
  },
  {
    id: "ending",
    name: "Ending",
    description: "Kết thúc buổi live, cảm ơn người xem",
    guide: "Giữ vài giây trước khi kết thúc LIVE.",
    accent: "#A855F7",
    background: [{ effect: "galaxy" }, { effect: "starfield", overrides: { speed: 0.3 } }],
    elements: [
      title("THANKS FOR WATCHING", 0.42, 0.065, "#F5F7FF", "#A855F7"),
      { ...title("Hẹn gặp lại!", 0.52, 0.04, "#00E5FF", "#00E5FF", { uppercase: false, font: "Exo 2" }), loop: "float", enter: "fade" },
    ],
  },
];

/** Default content for a new overlay of a given kind. */
export function defaultTemplateForKind(kind: string): Pick<TemplateSpec, "background" | "elements"> {
  switch (kind) {
    case "GIFT":
      return { background: [], elements: [{ ...giftAlert(0.5), hu: 0.3 }] };
    case "CHAT":
      return { background: [], elements: [{ type: "chat", name: "Chat", cx: 0.5, cy: 0.5, wf: 0.94, hf: 0.96, sizeU: 0.04, props: { maxLines: 10 } }] };
    case "BACKGROUND":
      return { background: [{ effect: "neon-grid" }], elements: [] };
    case "MAIN":
    case "ALL_IN_ONE":
      return { background: [], elements: [giftAlert(), chat()] };
    default:
      return { background: [], elements: [] };
  }
}
