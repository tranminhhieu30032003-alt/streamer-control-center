import { z } from "zod";
import { ENTER_ANIMATIONS, LOOP_ANIMATIONS } from "./animations";
import { effectLayerSchema, hexColor } from "./effects";

/** Overlay Studio element model. Coordinates are canvas pixels (overlay width × height). */

export const FONTS = ["Orbitron", "Rajdhani", "Exo 2", "Audiowide", "Inter", "Bebas Neue", "Press Start 2P"] as const;
export type FontName = (typeof FONTS)[number];

const httpUrl = z
  .string()
  .trim()
  .max(2048)
  .url()
  .refine((v) => /^https?:\/\//i.test(v), "Chỉ hỗ trợ URL http(s)");

const animSchema = z
  .object({
    enter: z.enum(ENTER_ANIMATIONS).default("none"),
    loop: z.enum(LOOP_ANIMATIONS).default("none"),
    duration: z.number().min(0.2).max(10).default(0.8),
    delay: z.number().min(0).max(10).default(0),
  })
  .prefault({});

const base = {
  id: z.string().min(1).max(32),
  name: z.string().trim().min(1).max(40),
  x: z.number().min(-8192).max(8192),
  y: z.number().min(-8192).max(8192),
  w: z.number().min(8).max(8192),
  h: z.number().min(8).max(8192),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  visible: z.boolean().default(true),
  locked: z.boolean().default(false),
  anim: animSchema,
};

export const textPropsSchema = z.object({
  text: z.string().max(300).default("TEXT"),
  font: z.enum(FONTS).default("Orbitron"),
  size: z.number().min(8).max(600).default(72),
  weight: z.union([z.literal(400), z.literal(600), z.literal(800)]).default(800),
  color: hexColor.default("#F5F7FF"),
  gradient: z.boolean().default(false),
  color2: hexColor.default("#00E5FF"),
  align: z.enum(["left", "center", "right"]).default("center"),
  glow: z.number().min(0).max(80).default(18),
  glowColor: hexColor.default("#00E5FF"),
  letterSpacing: z.number().min(-10).max(60).default(4),
  uppercase: z.boolean().default(true),
  stroke: z.number().min(0).max(12).default(0),
  strokeColor: hexColor.default("#080B12"),
});

export const shapePropsSchema = z.object({
  shape: z.enum(["rect", "ellipse", "line"]).default("rect"),
  fill: hexColor.default("#101725"),
  fillOpacity: z.number().min(0).max(1).default(0.55),
  stroke: hexColor.default("#00E5FF"),
  strokeWidth: z.number().min(0).max(40).default(3),
  radius: z.number().min(0).max(500).default(24),
  glow: z.number().min(0).max(80).default(16),
  gradientStroke: z.boolean().default(false),
  stroke2: hexColor.default("#A855F7"),
});

export const imagePropsSchema = z.object({
  src: httpUrl,
  fit: z.enum(["cover", "contain", "fill"]).default("contain"),
  radius: z.number().min(0).max(1000).default(0),
});

export const videoPropsSchema = z.object({
  src: httpUrl,
  fit: z.enum(["cover", "contain", "fill"]).default("cover"),
  radius: z.number().min(0).max(1000).default(0),
  loop: z.boolean().default(true),
});

export const WEBCAM_STYLES = ["neon", "rgb", "hud", "corners", "double"] as const;
export const webcamPropsSchema = z.object({
  style: z.enum(WEBCAM_STYLES).default("neon"),
  shape: z.enum(["rect", "rounded", "circle"]).default("rounded"),
  color: hexColor.default("#00E5FF"),
  color2: hexColor.default("#A855F7"),
  thickness: z.number().min(1).max(40).default(6),
  glow: z.number().min(0).max(80).default(24),
  radius: z.number().min(0).max(400).default(36),
  label: z.string().max(40).default(""),
  labelColor: hexColor.default("#080B12"),
});

export const giftWidgetPropsSchema = z.object({
  accent: hexColor.default("#00E5FF"),
  accent2: hexColor.default("#FF3CAC"),
});

export const chatWidgetPropsSchema = z.object({
  maxLines: z.number().int().min(1).max(30).default(8),
  fontSize: z.number().min(10).max(120).default(30),
  accent: hexColor.default("#00E5FF"),
  background: z.number().min(0).max(1).default(0.72),
});

export const countdownPropsSchema = z.object({
  /** ISO time the countdown ends; null = not started. Set from the Studio. */
  endsAt: z.string().datetime().nullable().default(null),
  label: z.string().max(60).default("STARTING SOON"),
  doneText: z.string().max(60).default("LIVE!"),
  color: hexColor.default("#F5F7FF"),
  accent: hexColor.default("#00E5FF"),
  font: z.enum(FONTS).default("Orbitron"),
});

export const effectPropsSchema = z.object({ layer: effectLayerSchema, radius: z.number().min(0).max(1000).default(0) });

const el = <T extends string, P extends z.ZodTypeAny>(type: T, props: P) =>
  z.object({ ...base, type: z.literal(type), props });

export const elementSchema = z.discriminatedUnion("type", [
  el("text", textPropsSchema),
  el("shape", shapePropsSchema),
  el("image", imagePropsSchema),
  el("video", videoPropsSchema),
  el("webcam", webcamPropsSchema),
  el("gift-alert", giftWidgetPropsSchema),
  el("chat", chatWidgetPropsSchema),
  el("countdown", countdownPropsSchema),
  el("effect", effectPropsSchema),
]);
export type OverlayElement = z.infer<typeof elementSchema>;
export type ElementType = OverlayElement["type"];
export type ElementOf<T extends ElementType> = Extract<OverlayElement, { type: T }>;

export const MAX_ELEMENTS = 60;

export const layoutSchema = z.object({
  elements: z.array(elementSchema).max(MAX_ELEMENTS).default([]),
});
export type OverlayLayout = z.infer<typeof layoutSchema>;

export const ELEMENT_LABEL: Record<ElementType, string> = {
  text: "Text",
  shape: "Shape",
  image: "Image",
  video: "Video",
  webcam: "Webcam Frame",
  "gift-alert": "Gift Alert",
  chat: "Chat",
  countdown: "Countdown",
  effect: "Effect",
};

/** Parses props for a new element of a type (applies defaults). */
export function defaultProps<T extends ElementType>(type: T, props: Record<string, unknown> = {}): ElementOf<T>["props"] {
  const schemas = {
    text: textPropsSchema,
    shape: shapePropsSchema,
    image: imagePropsSchema,
    video: videoPropsSchema,
    webcam: webcamPropsSchema,
    "gift-alert": giftWidgetPropsSchema,
    chat: chatWidgetPropsSchema,
    countdown: countdownPropsSchema,
    effect: effectPropsSchema,
  } as const;
  return schemas[type].parse(props) as ElementOf<T>["props"];
}
