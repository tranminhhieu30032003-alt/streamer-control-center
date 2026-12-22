import { z } from "zod";

/** TikFinity Desktop's local event WebSocket. The port can be changed when TikFinity shows another one. */
export const TIKFINITY_DEFAULT_PORT = 21213;

/** Starter list so obvious profanity is not read on stream. The streamer can edit it freely. */
export const DEFAULT_BLOCKED_WORDS = [
  "đm", "dm", "đmm", "dmm", "đkm", "dkm", "vcl", "vkl", "vl", "clm", "clgt", "đéo", "địt", "đụ", "lồn", "cặc", "buồi",
];

const wordList = (max: number) => z.array(z.string().trim().min(1).max(40)).max(max);

/** Comment reader settings, synced through UserSettings.prefs.chatVoice. */
export const voiceSettingsSchema = z.object({
  /** SpeechSynthesisVoice.voiceURI; empty = best Vietnamese voice of this browser. */
  voiceURI: z.string().max(300).default(""),
  rate: z.number().min(0.5).max(2).default(1.1),
  pitch: z.number().min(0.5).max(1.5).default(1),
  volume: z.number().min(0).max(1).default(1),
  readName: z.boolean().default(true),
  expandAbbreviations: z.boolean().default(true),
  /** Longer comments are cut at a word boundary. */
  maxLength: z.number().int().min(20).max(200).default(120),
  /** When more comments than this are waiting, the oldest are dropped so the voice stays live. */
  maxQueue: z.number().int().min(1).max(30).default(8),
  /** Minimum seconds between two read comments of the same viewer (0 = no limit). */
  userCooldownSec: z.number().int().min(0).max(120).default(0),
  blockedWords: wordList(200).default(DEFAULT_BLOCKED_WORDS),
  blockedUsers: wordList(200).default([]),
  readDemo: z.boolean().default(true),
  tikfinityPort: z.number().int().min(1024).max(65535).default(TIKFINITY_DEFAULT_PORT),
});
export type VoiceSettings = z.infer<typeof voiceSettingsSchema>;

/** Parses stored settings; anything invalid falls back to the defaults. */
export function normalizeVoiceSettings(raw: unknown): VoiceSettings {
  const parsed = voiceSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : voiceSettingsSchema.parse({});
}
