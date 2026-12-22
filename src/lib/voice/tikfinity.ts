import { z } from "zod";

/**
 * TikFinity Desktop pushes LIVE events to local apps as `{ event, data }` JSON messages.
 * Only comments are used; other events just prove that TikFinity is attached to a running LIVE.
 */
const envelopeSchema = z.object({ event: z.string().max(64), data: z.unknown().optional() });

const id = z.union([z.string(), z.number()]).transform(String).nullish();
const chatSchema = z.object({
  comment: z.string(),
  uniqueId: z.string().min(1),
  nickname: z.string().nullish(),
  userId: id,
  msgId: id,
  createTime: id,
  profilePictureUrl: z.string().nullish(),
});

/** One comment as posted to /api/connections/tikfinity/events. */
export const bridgeCommentSchema = z.object({
  externalId: z.string().min(1).max(200),
  userId: z.string().max(128).optional(),
  username: z.string().trim().min(1).max(64),
  displayName: z.string().trim().max(64).optional(),
  avatarUrl: z.string().url().max(1024).startsWith("https://").optional(),
  message: z.string().trim().min(1).max(500),
});
export type BridgeComment = z.infer<typeof bridgeCommentSchema>;
export const BRIDGE_BATCH_MAX = 30;

export type TikfinityMessage = { kind: "comment"; comment: BridgeComment } | { kind: "live" } | { kind: "ended" };

/** Small stable hash (FNV-1a) – only used to derive an id when TikFinity sends no msgId. */
function hash(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}

const LIVE_EVENTS = new Set(["chat", "gift", "like", "member", "follow", "share", "social", "subscribe", "roomUser"]);

export function parseTikfinityMessage(raw: string, fallbackId: () => string): TikfinityMessage | null {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const env = envelopeSchema.safeParse(json);
  if (!env.success) return null;
  if (env.data.event === "streamEnd") return { kind: "ended" };
  if (!LIVE_EVENTS.has(env.data.event)) return null;
  if (env.data.event !== "chat") return { kind: "live" };

  const chat = chatSchema.safeParse(env.data.data);
  if (!chat.success) return { kind: "live" };
  const d = chat.data;
  const externalId = d.msgId || (d.createTime ? `${d.uniqueId}:${d.createTime}:${hash(d.comment)}` : fallbackId());
  const avatar = bridgeCommentSchema.shape.avatarUrl.safeParse(d.profilePictureUrl ?? undefined);
  const comment = bridgeCommentSchema.safeParse({
    externalId,
    userId: d.userId || undefined,
    username: d.uniqueId.slice(0, 64),
    displayName: d.nickname?.slice(0, 64) || undefined,
    avatarUrl: avatar.success ? avatar.data : undefined,
    message: d.comment.slice(0, 500),
  });
  // Sticker-only comments have no text.
  return comment.success ? { kind: "comment", comment: comment.data } : { kind: "live" };
}
