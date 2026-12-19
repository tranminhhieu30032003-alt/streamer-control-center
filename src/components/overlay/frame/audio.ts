import { frameFx } from "./fx-state";
import { subscribe } from "../effects/ticker";

/**
 * Audio reaction input. Uses the Web Audio API on a real audio input (microphone / virtual
 * cable) that the browser has permitted. Nothing is simulated: without permission or signal the
 * level stays 0 and the frame does not react.
 */
export type AudioState = "off" | "requesting" | "active" | "denied" | "unsupported";

let state: AudioState = "off";
let users = 0;
let stream: MediaStream | null = null;
let ctx: AudioContext | null = null;
let stopLoop: (() => void) | null = null;
const listeners = new Set<(s: AudioState) => void>();

function setState(s: AudioState) {
  state = s;
  for (const l of listeners) l(s);
}

export function audioState() {
  return state;
}

export function onAudioState(fn: (s: AudioState) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

let sensitivity = 1;
export function setAudioSensitivity(v: number) {
  sensitivity = v;
}

async function start() {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof AudioContext === "undefined") {
    setState("unsupported");
    return;
  }
  setState("requesting");
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (users === 0) {
      s.getTracks().forEach((t) => t.stop());
      setState("off");
      return;
    }
    stream = s;
    ctx = new AudioContext();
    if (ctx.state === "suspended") await ctx.resume().catch(() => {});
    const src = ctx.createMediaStreamSource(s);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.75;
    src.connect(analyser);
    const raw = new Uint8Array(analyser.frequencyBinCount);
    const bins = new Float32Array(48);
    const sub = subscribe(() => {
      analyser.getByteFrequencyData(raw);
      let sum = 0;
      for (let i = 0; i < bins.length; i++) {
        const v = raw[Math.floor((i / bins.length) * raw.length * 0.75)] / 255;
        bins[i] = Math.min(1, v * sensitivity);
        sum += bins[i];
      }
      const level = Math.min(1, (sum / bins.length) * 1.8);
      frameFx.audio = frameFx.audio * 0.7 + level * 0.3;
      frameFx.bins = bins;
    }, 30);
    stopLoop = sub.stop;
    setState("active");
  } catch {
    setState("denied");
  }
}

function stop() {
  stopLoop?.();
  stopLoop = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  void ctx?.close().catch(() => {});
  ctx = null;
  frameFx.audio = 0;
  frameFx.bins = null;
  setState("off");
}

/** Reference-counted: the input stays open while at least one frame needs it. */
export function acquireAudio(): () => void {
  users++;
  if (users === 1 && (state === "off" || state === "denied" || state === "unsupported")) void start();
  let released = false;
  return () => {
    if (released) return;
    released = true;
    users--;
    if (users === 0) stop();
  };
}
