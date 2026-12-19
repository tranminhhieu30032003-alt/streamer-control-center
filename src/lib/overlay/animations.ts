/**
 * Animation Library – entrance and loop animations shared by every overlay element.
 * Keyframes live in src/app/(overlay)/overlay.css (prefixed "anim-").
 */
export const ENTER_ANIMATIONS = ["none", "fade", "slide-up", "slide-down", "slide-left", "slide-right", "zoom", "pop", "flip", "glitch"] as const;
export const LOOP_ANIMATIONS = ["none", "pulse", "float", "glow", "rgb-cycle", "shake", "spin", "breathe", "flicker", "neon-sweep"] as const;
export type EnterAnimation = (typeof ENTER_ANIMATIONS)[number];
export type LoopAnimation = (typeof LOOP_ANIMATIONS)[number];

export const ENTER_LABEL: Record<EnterAnimation, string> = {
  none: "Không",
  fade: "Fade In",
  "slide-up": "Slide Up",
  "slide-down": "Slide Down",
  "slide-left": "Slide Left",
  "slide-right": "Slide Right",
  zoom: "Zoom In",
  pop: "Pop Up",
  flip: "Flip",
  glitch: "Glitch",
};

export const LOOP_LABEL: Record<LoopAnimation, string> = {
  none: "Không",
  pulse: "Pulse",
  float: "Float",
  glow: "Neon Glow",
  "rgb-cycle": "RGB Cycle",
  shake: "Shake",
  spin: "Spin",
  breathe: "Breathe",
  flicker: "Neon Flicker",
  "neon-sweep": "Light Sweep",
};
