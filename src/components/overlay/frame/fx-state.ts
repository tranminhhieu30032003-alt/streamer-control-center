/**
 * Shared, per-page runtime state of the Gaming Frame (read by the particle / visualizer canvases
 * inside the ticker loop, so it lives outside React state).
 */
export const frameFx = {
  /** Temporary particle boost from gift reactions (0 – 1, decays). */
  boost: 0,
  /** Smoothed real audio level 0 – 1 (0 when no audio input is active). */
  audio: 0,
  /** Latest frequency bins 0 – 1 from the analyser, or null without a real signal. */
  bins: null as Float32Array | null,
};

export function boostParticles(amount: number) {
  frameFx.boost = Math.min(1, frameFx.boost + amount);
}
