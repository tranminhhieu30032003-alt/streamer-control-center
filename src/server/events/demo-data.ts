import { randomUUID } from "node:crypto";
import type { RawEvent } from "@/lib/events/schema";

/** Synthetic data for the Demo Provider and Event Simulator. Always stored with isDemo=true. */
export const DEMO_GIFTS = [
  { giftName: "Rose", unitValue: 1 },
  { giftName: "Heart", unitValue: 5 },
  { giftName: "Fire", unitValue: 10 },
  { giftName: "Diamond", unitValue: 99 },
  { giftName: "Galaxy", unitValue: 1000 },
  { giftName: "Legendary", unitValue: 5000 },
] as const;

const DEMO_MESSAGES = [
  "GG! Pha xử lý quá đỉnh 🔥",
  "Hello streamer 👋",
  "Combo đó hay thật",
  "Rank này leo nổi không?",
  "Cho xin config chuột với",
  "Team mình cố lên!!!",
  "Nhạc nền hay quá",
];

const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function demoViewer() {
  const n = Math.floor(Math.random() * 900) + 100;
  return { id: `demo-${n}`, username: `demo_player_${n}`, displayName: `DEMO PLAYER ${n}` };
}

export function demoEvent(type: RawEvent["type"], overrides: Partial<{ giftName: string; quantity: number; message: string; username: string; comboId: string }> = {}): RawEvent {
  const viewer = overrides.username ? { username: overrides.username, displayName: overrides.username } : demoViewer();
  const base = { externalId: `demo-${randomUUID()}`, occurredAt: new Date(), viewer };
  switch (type) {
    case "GIFT": {
      const gift = DEMO_GIFTS.find((g) => g.giftName === overrides.giftName) ?? pick(DEMO_GIFTS);
      return {
        ...base,
        type,
        data: {
          giftName: overrides.giftName ?? gift.giftName,
          quantity: overrides.quantity ?? pick([1, 1, 1, 5, 10]),
          unitValue: gift.unitValue,
          ...(overrides.comboId ? { comboId: overrides.comboId } : {}),
        },
      };
    }
    case "CHAT":
      return { ...base, type, data: { message: overrides.message ?? pick(DEMO_MESSAGES) } };
    case "LIKE":
      return { ...base, type, data: { count: overrides.quantity ?? pick([1, 5, 15]) } };
    case "FOLLOW":
    case "SHARE":
    case "MEMBER":
      return { ...base, type, data: {} };
    case "VIEWER_COUNT":
      return { ...base, type, viewer: undefined, data: { count: overrides.quantity ?? 100 + Math.floor(Math.random() * 400) } };
    default:
      return { ...base, type, data: { name: "demo" } };
  }
}

/** Weighted random event for the ambient demo stream. */
export function randomDemoEvent(): RawEvent {
  const r = Math.random();
  if (r < 0.45) return demoEvent("CHAT");
  if (r < 0.65) return demoEvent("LIKE");
  if (r < 0.82) return demoEvent("GIFT");
  if (r < 0.92) return demoEvent("FOLLOW");
  return demoEvent("SHARE");
}
