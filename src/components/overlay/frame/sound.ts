/**
 * Synthesised reaction sounds (Web Audio, no audio files to download or licence).
 * Returns false when the browser blocks audio playback (autoplay policy).
 */
let ctx: AudioContext | null = null;

export function playReactionSound(kind: "special" | "legendary", volume: number): boolean {
  if (typeof AudioContext === "undefined" || volume <= 0) return false;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === "suspended") void ctx.resume().catch(() => {});
    if (ctx.state !== "running") return false;
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.value = volume * 0.35;
    master.connect(ctx.destination);
    const notes = kind === "legendary" ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98] : [659.25, 987.77];
    notes.forEach((f, i) => {
      const t = now + i * (kind === "legendary" ? 0.09 : 0.08);
      for (const [type, mul, g] of [["triangle", 1, 0.6], ["sine", 2, 0.25]] as const) {
        const o = ctx!.createOscillator();
        const e = ctx!.createGain();
        o.type = type;
        o.frequency.value = f * mul;
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(g, t + 0.02);
        e.gain.exponentialRampToValueAtTime(0.0001, t + (kind === "legendary" ? 1.6 : 0.7));
        o.connect(e).connect(master);
        o.start(t);
        o.stop(t + 1.8);
      }
    });
    return true;
  } catch {
    return false;
  }
}
