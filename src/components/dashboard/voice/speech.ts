"use client";

import type { VoiceSettings } from "@/lib/voice/settings";

const synth = () => (typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null);

export const speechSupported = () => synth() !== null;

const isVietnamese = (v: SpeechSynthesisVoice) => /^vi([-_]|$)/i.test(v.lang);

/** Vietnamese voices first, natural (neural) ones on top. */
export function listVoices(): SpeechSynthesisVoice[] {
  const score = (v: SpeechSynthesisVoice) => (isVietnamese(v) ? 2 : 0) + (/natural/i.test(v.name) ? 1 : 0);
  return [...(synth()?.getVoices() ?? [])].sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name));
}

/**
 * The chosen voice, or the best Vietnamese one. Never falls back to a foreign voice on its own:
 * it would read Vietnamese as gibberish.
 */
export function pickVoice(voices: SpeechSynthesisVoice[], voiceURI: string): SpeechSynthesisVoice | null {
  return voices.find((v) => voiceURI !== "" && v.voiceURI === voiceURI) ?? voices.find(isVietnamese) ?? null;
}

export function onVoicesChanged(fn: () => void): () => void {
  const s = synth();
  s?.addEventListener("voiceschanged", fn);
  return () => s?.removeEventListener("voiceschanged", fn);
}

let finishCurrent: ((spoken: boolean) => void) | null = null;

/** Speaks one text; resolves true when it was read to the end. */
export function speak(text: string, s: VoiceSettings): Promise<boolean> {
  const engine = synth();
  const voice = pickVoice(listVoices(), s.voiceURI);
  if (!engine || !voice) return Promise.resolve(false);
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = s.rate;
    u.pitch = s.pitch;
    u.volume = s.volume;
    // Browsers sometimes never fire "end" (e.g. an online voice losing the network): don't hang the queue.
    const watchdog = setTimeout(() => {
      engine.cancel();
      finish(false);
    }, 8000 + (text.length * 200) / s.rate);
    const finish = (spoken: boolean) => {
      if (finishCurrent !== finish) return;
      finishCurrent = null;
      clearTimeout(watchdog);
      resolve(spoken);
    };
    // The closure also keeps the utterance referenced; Chrome drops events of collected ones.
    finishCurrent = finish;
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    engine.speak(u);
  });
}

export function stopSpeaking() {
  synth()?.cancel();
  finishCurrent?.(false);
}
