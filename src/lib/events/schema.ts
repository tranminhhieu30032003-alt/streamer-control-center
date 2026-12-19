import { z } from "zod";

/**
 * Normalized stream event – the single shape every provider adapter must produce.
 * Shared by the server (validation) and the overlay/dashboard (rendering).
 */

export const EVENT_TYPES = [
  "GIFT",
  "CHAT",
  "FOLLOW",
  "LIKE",
  "SHARE",
  "VIEWER_COUNT",
  "MEMBER",
  "GOAL",
  "MUSIC",
  "CUSTOM",
] as const;
export type EventTypeName = (typeof EVENT_TYPES)[number];

const text = (max: number) => z.string().trim().min(1).max(max);
const optionalUrl = z
  .string()
  .url()
  .max(1024)
  .refine((v) => v.startsWith("https://") || v.startsWith("http://"), "http(s) only")
  .optional();

export const viewerSchema = z.object({
  /** Provider-side stable user id (if available). */
  id: z.string().max(128).optional(),
  username: text(64),
  displayName: z.string().trim().max(64).optional(),
  avatarUrl: optionalUrl,
  badges: z.array(z.string().max(32)).max(8).optional(),
});
export type Viewer = z.infer<typeof viewerSchema>;

export const giftDataSchema = z.object({
  giftId: z.string().max(64).optional(),
  giftName: text(64),
  quantity: z.number().int().min(1).max(100_000),
  /** Value per gift in provider units (e.g. diamonds) – only when the source provides it. */
  unitValue: z.number().nonnegative().max(1_000_000).optional(),
  imageUrl: optionalUrl,
  /** Provider combo/streak id – used by the combo system to merge streaks without double counting. */
  comboId: z.string().max(128).optional(),
  /** True when the provider marks the streak as finished. */
  comboEnded: z.boolean().optional(),
});

export const chatDataSchema = z.object({ message: text(500) });
export const likeDataSchema = z.object({
  count: z.number().int().min(1).max(100_000),
  total: z.number().int().nonnegative().optional(),
});
export const viewerCountDataSchema = z.object({ count: z.number().int().nonnegative() });
export const customDataSchema = z.object({
  name: text(64),
  data: z.record(z.string(), z.unknown()).optional(),
});
const emptyData = z.object({}).strict();

export const eventDataSchemas = {
  GIFT: giftDataSchema,
  CHAT: chatDataSchema,
  FOLLOW: emptyData,
  LIKE: likeDataSchema,
  SHARE: emptyData,
  VIEWER_COUNT: viewerCountDataSchema,
  MEMBER: emptyData,
  GOAL: customDataSchema,
  MUSIC: customDataSchema,
  CUSTOM: customDataSchema,
} satisfies Record<EventTypeName, z.ZodTypeAny>;

/** Raw input coming from an adapter, before the processor assigns storage ids. */
export const rawEventSchema = z.object({
  type: z.enum(EVENT_TYPES),
  /** Provider-side unique id. Required for dedupe; adapters must derive a stable one. */
  externalId: z.string().min(1).max(200),
  occurredAt: z.coerce.date(),
  viewer: viewerSchema.optional(),
  data: z.unknown(),
});
export type RawEvent = z.input<typeof rawEventSchema>;

export interface StreamEventDTO {
  id: string;
  type: EventTypeName;
  provider: string;
  externalId: string;
  isDemo: boolean;
  occurredAt: string;
  viewer?: Viewer;
  data: Record<string, unknown>;
}

/** Validates the data payload for the given event type. Throws ZodError on invalid input. */
export function parseEventData(type: EventTypeName, data: unknown): Record<string, unknown> {
  return eventDataSchemas[type].parse(data ?? {}) as Record<string, unknown>;
}
