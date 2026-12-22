import type { VoiceSettings } from "./settings";

export interface VoiceComment {
  username: string;
  displayName?: string;
  message: string;
  isDemo: boolean;
}

export type SkipReason = "demo" | "blocked-user" | "blocked-word" | "empty" | "repeat" | "cooldown";
export type SpeechText = { ok: true; text: string } | { ok: false; reason: SkipReason };

const EMOJI = /[\p{Extended_Pictographic}\p{Regional_Indicator}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}\u{20E3}]/gu;
/** TikTok's own emotes arrive as text codes such as [laughcry]. */
const EMOTE_CODE = /\[[a-z_]{2,24}\]/gi;
const LINK = /(?:https?:\/\/|www\.)\S+|(?<![\p{L}\p{N}])[a-z0-9-]+\.(?:com|net|org|vn|io|me|gg|tv|shop|link)(?:\/\S*)?(?![\p{L}\p{N}])/giu;

const ABBREVIATIONS: Record<string, string> = {
  ko: "không", k: "không", kh: "không", hok: "không", khum: "không",
  dc: "được", đc: "được", mn: "mọi người", mng: "mọi người", vs: "với", j: "gì", r: "rồi", cx: "cũng",
  trc: "trước", ntn: "như thế nào", sdt: "số điện thoại", sđt: "số điện thoại", tks: "cảm ơn", thks: "cảm ơn",
};

const base = (ch: string) => ch.normalize("NFD")[0].toLowerCase();

/** Removes what a voice cannot read well: links, emoji, emote codes and stretched letters. */
export function cleanText(input: string): string {
  return input
    .normalize("NFC")
    .replace(LINK, " ")
    .replace(EMOTE_CODE, " ")
    .replace(EMOJI, " ")
    // "quáaaa" → "quá": the stretched letter usually loses its accent.
    .replace(/(\p{L})(\p{L})\2+/gu, (m, first: string, rest: string) => (base(first) === base(rest) ? first : m))
    .replace(/([^\d\s])\1{2,}/gu, "$1")
    .replace(/(\p{L}{2,4})\1{3,}/giu, "$1$1")
    .replace(/[_*#~^|<>{}\\]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function expandAbbreviations(text: string): string {
  return text.replace(/(?<![\p{L}\p{N}])\p{L}+(?![\p{L}\p{N}])/gu, (word, offset: number) => {
    const full = ABBREVIATIONS[word.toLowerCase()];
    // "50 k" is an amount, not "50 không".
    if (!full || /\d\s*$/.test(text.slice(0, offset))) return word;
    return full;
  });
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-word match, so blocking "cu" does not block "cute". */
export function containsBlockedWord(text: string, words: string[]): boolean {
  const hay = text.normalize("NFC").toLowerCase();
  return words.some((w) => {
    const word = w.normalize("NFC").toLowerCase().trim();
    return word !== "" && new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(word)}(?![\\p{L}\\p{N}])`, "u").test(hay);
  });
}

export function truncateWords(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  return (space > max / 2 ? cut.slice(0, space) : text.slice(0, max)).trim();
}

const REPEAT_WINDOW_MS = 30_000;

/** Decides whether a comment is read and what exactly is spoken. Keeps the per-viewer history. */
export class CommentFilter {
  private last = new Map<string, { at: number; message: string }>();

  process(c: VoiceComment, s: VoiceSettings, now: number): SpeechText {
    if (c.isDemo && !s.readDemo) return { ok: false, reason: "demo" };
    const user = c.username.toLowerCase();
    if (s.blockedUsers.some((u) => u.replace(/^@/, "").toLowerCase() === user)) return { ok: false, reason: "blocked-user" };

    const message = cleanText(c.message);
    if (!/[\p{L}\p{N}]/u.test(message)) return { ok: false, reason: "empty" };
    // The raw text is checked too: cleaning may join or shorten a blocked word.
    if (containsBlockedWord(message, s.blockedWords) || containsBlockedWord(c.message, s.blockedWords))
      return { ok: false, reason: "blocked-word" };

    const prev = this.last.get(user);
    if (prev) {
      if (prev.message === message && now - prev.at < REPEAT_WINDOW_MS) return { ok: false, reason: "repeat" };
      if (now - prev.at < s.userCooldownSec * 1000) return { ok: false, reason: "cooldown" };
    }
    this.remember(user, message, now);

    const body = truncateWords(s.expandAbbreviations ? expandAbbreviations(message) : message, s.maxLength);
    if (!s.readName) return { ok: true, text: body };
    const rawName = cleanText(c.displayName || c.username);
    const usable = /[\p{L}\p{N}]/u.test(rawName) && !containsBlockedWord(rawName, s.blockedWords);
    return { ok: true, text: `${usable ? truncateWords(rawName, 30) : "Một bạn"} nói: ${body}` };
  }

  reset() {
    this.last.clear();
  }

  private remember(user: string, message: string, at: number) {
    this.last.delete(user);
    this.last.set(user, { at, message });
    if (this.last.size > 500) this.last.delete(this.last.keys().next().value!);
  }
}
