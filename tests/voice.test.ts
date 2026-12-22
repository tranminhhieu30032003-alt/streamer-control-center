import { describe, expect, it } from "vitest";
import { SpeechQueue } from "@/lib/voice/queue";
import { normalizeVoiceSettings, voiceSettingsSchema } from "@/lib/voice/settings";
import { CommentFilter, cleanText, containsBlockedWord, expandAbbreviations, truncateWords } from "@/lib/voice/text";
import { parseTikfinityMessage } from "@/lib/voice/tikfinity";

const S = normalizeVoiceSettings({});
const c = (message: string, over: object = {}) => ({ username: "an", displayName: "An", message, isDemo: false, ...over });

describe("comment text", () => {
  it("removes emoji, emote codes, links and stretched letters but keeps numbers", () => {
    expect(cleanText("Đẹp quáaaaa 🔥🔥👨‍👩‍👧 [laughcry] xem https://a.b/c nha!!!")).toBe("Đẹp quá xem nha!");
    expect(cleanText("shop abc.com/x giá 1000000")).toBe("shop giá 1000000");
    expect(cleanText("hahahahahaha")).toBe("haha");
    expect(cleanText("ok.men 3.5 điểm")).toBe("ok.men 3.5 điểm");
  });
  it("expands abbreviations as whole words only", () => {
    expect(expandAbbreviations("Ko đc r, kem 50k hay 50 k")).toBe("không được rồi, kem 50k hay 50 k");
  });
  it("matches blocked words as whole words, in any Unicode form", () => {
    expect(containsBlockedWord("cute quá", ["cu"])).toBe(false);
    expect(containsBlockedWord("ĐÉO biết".normalize("NFD"), ["đéo"])).toBe(true);
  });
  it("cuts at a word boundary", () => {
    expect(truncateWords("một hai ba bốn", 10)).toBe("một hai ba");
    expect(truncateWords("x".repeat(50), 20)).toHaveLength(20);
  });
});

describe("CommentFilter", () => {
  it("builds the spoken sentence, with or without the name", () => {
    expect(new CommentFilter().process(c("chào ad"), S, 0)).toEqual({ ok: true, text: "An nói: chào ad" });
    expect(new CommentFilter().process(c("chào ad"), { ...S, readName: false }, 0)).toEqual({ ok: true, text: "chào ad" });
  });
  it("never speaks a blocked or unreadable name", () => {
    for (const displayName of ["đm nha", "🔥🔥"])
      expect(new CommentFilter().process(c("hello", { displayName }), S, 0)).toEqual({ ok: true, text: "Một bạn nói: hello" });
  });
  it("skips by reason", () => {
    const f = new CommentFilter();
    const reason = (m: string, over = {}, s = S, now = 0) => {
      const r = f.process(c(m, over), s, now);
      return r.ok ? "ok" : r.reason;
    };
    expect(reason("vcl thật")).toBe("blocked-word");
    expect(reason("vcllll")).toBe("blocked-word");
    expect(reason("🔥")).toBe("empty");
    expect(reason("hi", {}, { ...S, blockedUsers: ["@AN"] })).toBe("blocked-user");
    expect(reason("hi", { isDemo: true }, { ...S, readDemo: false })).toBe("demo");
    expect(reason("hi")).toBe("ok");
    expect(reason("hi", {}, S, 1000)).toBe("repeat");
    expect(reason("khác", {}, { ...S, userCooldownSec: 5 }, 1000)).toBe("cooldown");
    expect(reason("khác", {}, { ...S, userCooldownSec: 5 }, 6000)).toBe("ok");
  });
});

describe("SpeechQueue", () => {
  it("reads one at a time in order and drops the oldest waiting items", async () => {
    const log: string[] = [];
    const finish: (() => void)[] = [];
    const q = new SpeechQueue(
      () => new Promise<boolean>((r) => finish.push(() => r(true))),
      { start: (i) => log.push(`start ${i.id}`), end: (i, ok) => log.push(`end ${i.id} ${ok}`), drop: (i) => log.push(`drop ${i.id}`) },
    );
    for (const id of ["1", "2", "3", "4"]) q.push({ id, text: id }, 2);
    expect(log).toEqual(["start 1", "drop 2"]);
    finish[0]();
    await new Promise((r) => setTimeout(r));
    expect(log.slice(2)).toEqual(["end 1 true", "start 3"]);
    q.clear();
    expect(log.at(-1)).toBe("drop 4");
  });
  it("continues after a failed item", async () => {
    const spoken: string[] = [];
    const q = new SpeechQueue(
      async (i) => {
        if (i.id === "1") throw new Error("x");
        return true;
      },
      { start: () => {}, end: (i, ok) => spoken.push(`${i.id}:${ok}`), drop: () => {} },
    );
    q.push({ id: "1", text: "" }, 5);
    q.push({ id: "2", text: "" }, 5);
    await new Promise((r) => setTimeout(r));
    expect(spoken).toEqual(["1:false", "2:true"]);
  });
});

describe("TikFinity messages", () => {
  const parse = (m: unknown) => parseTikfinityMessage(JSON.stringify(m), () => "fallback");
  it("maps a comment and prefers TikFinity's message id", () => {
    const data = { comment: "Bình an", uniqueId: "an", nickname: "An", userId: 12, msgId: "77", profilePictureUrl: "javascript:1" };
    expect(parse({ event: "chat", data })).toEqual({
      kind: "comment",
      comment: { externalId: "77", userId: "12", username: "an", displayName: "An", avatarUrl: undefined, message: "Bình an" },
    });
  });
  it("derives a stable id from the time, else uses the fallback", () => {
    const id = (data: object) => {
      const r = parse({ event: "chat", data: { uniqueId: "an", ...data } });
      return r?.kind === "comment" ? r.comment.externalId : null;
    };
    expect(id({ comment: "a", createTime: "1" })).toBe(id({ comment: "a", createTime: "1" }));
    expect(id({ comment: "a", createTime: "1" })).not.toBe(id({ comment: "b", createTime: "1" }));
    expect(id({ comment: "a" })).toBe("fallback");
  });
  it("distinguishes other LIVE events, stream end and noise", () => {
    expect(parse({ event: "gift", data: {} })).toEqual({ kind: "live" });
    expect(parse({ event: "chat", data: { uniqueId: "an", comment: "" } })).toEqual({ kind: "live" });
    expect(parse({ event: "streamEnd" })).toEqual({ kind: "ended" });
    expect(parse({ event: "hello", data: {} })).toBeNull();
    expect(parseTikfinityMessage("not json", () => "x")).toBeNull();
  });
});

describe("voice settings", () => {
  it("falls back to defaults on invalid data", () => {
    expect(normalizeVoiceSettings({ rate: 99 })).toEqual(S);
    expect(() => voiceSettingsSchema.parse({ rate: 99 })).toThrow();
  });
});
