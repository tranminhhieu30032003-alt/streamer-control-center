/**
 * Event energy (0–1) feeding audio-reactive effects. In Milestone 2 it is driven by live events
 * (gift > like > chat); Milestone 4 adds a real AnalyserNode source from the Music Player.
 */
let level = 0;
let lastT = 0;

export function bumpEnergy(amount: number) {
  level = Math.min(1, level + amount);
}

export function readEnergy(tMs: number): number {
  const dt = lastT ? (tMs - lastT) / 1000 : 0;
  lastT = tMs;
  level *= Math.exp(-dt * 1.6);
  return level;
}
