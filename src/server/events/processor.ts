import { Prisma } from "@/generated/prisma/client";
import { parseEventData, rawEventSchema, type RawEvent, type StreamEventDTO } from "@/lib/events/schema";
import { db } from "../db";
import { log } from "../log";
import { publish } from "../realtime/bus";
import { RateLimiter } from "../rate-limit";
import { LruSet } from "./dedupe";
import { currentLiveSessionId } from "./live-session";

export type IngestResult =
  | { status: "accepted"; event: StreamEventDTO }
  | { status: "duplicate" }
  | { status: "dropped"; reason: string };

const g = globalThis as unknown as { __sccDedupe?: LruSet; __sccIngestLimit?: RateLimiter };
const dedupe = (g.__sccDedupe ??= new LruSet(20_000));
/** Hard cap per user to protect the pipeline during floods (likes can burst very high). */
const ingestLimit = (g.__sccIngestLimit ??= new RateLimiter(60, 1000));

/**
 * Event Processor: validate → dedupe → persist → publish.
 * Every provider (demo, simulator, real adapters) goes through here.
 */
export async function ingestEvent(
  userId: string,
  provider: string,
  raw: RawEvent,
  opts: { isDemo: boolean },
): Promise<IngestResult> {
  const parsed = rawEventSchema.parse(raw);
  const data = parseEventData(parsed.type, parsed.data);
  const key = `${userId}:${provider}:${parsed.externalId}`;

  if (dedupe.seen(key)) return { status: "duplicate" };
  if (!ingestLimit.take(userId) && parsed.type !== "GIFT") {
    // Gifts are never dropped; low-value events are shed under load.
    dedupe.delete(key);
    return { status: "dropped", reason: "rate_limited" };
  }

  const liveSessionId = await currentLiveSessionId(userId);
  let row;
  try {
    row = await db().streamEvent.create({
      data: {
        userId,
        provider,
        externalId: parsed.externalId,
        type: parsed.type,
        isDemo: opts.isDemo,
        occurredAt: parsed.occurredAt,
        liveSessionId,
        payload: { viewer: parsed.viewer ?? null, data } as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { status: "duplicate" };
    }
    dedupe.delete(key);
    log.error("processor", "persist failed", { err: String(err) });
    throw err;
  }

  const event: StreamEventDTO = {
    id: row.id,
    type: parsed.type,
    provider,
    externalId: parsed.externalId,
    isDemo: opts.isDemo,
    occurredAt: parsed.occurredAt.toISOString(),
    viewer: parsed.viewer,
    data,
  };
  await publish({ kind: "event", userId, event });
  return { status: "accepted", event };
}

export function rowToDTO(row: {
  id: string;
  type: string;
  provider: string;
  externalId: string;
  isDemo: boolean;
  occurredAt: Date;
  payload: unknown;
}): StreamEventDTO {
  const payload = (row.payload ?? {}) as { viewer?: StreamEventDTO["viewer"] | null; data?: Record<string, unknown> };
  return {
    id: row.id,
    type: row.type as StreamEventDTO["type"],
    provider: row.provider,
    externalId: row.externalId,
    isDemo: row.isDemo,
    occurredAt: row.occurredAt.toISOString(),
    viewer: payload.viewer ?? undefined,
    data: payload.data ?? {},
  };
}
