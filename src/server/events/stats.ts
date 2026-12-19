import { db } from "../db";
import { rowToDTO } from "./processor";
import { currentLiveSessionId } from "./live-session";

export interface SessionStats {
  liveSessionId: string;
  startedAt: string;
  real: Bucket;
  demo: Bucket;
}

interface Bucket {
  gifts: number;
  giftValue: number;
  comments: number;
  follows: number;
  likes: number;
  shares: number;
  topGifters: { username: string; displayName?: string; avatarUrl?: string; value: number; gifts: number }[];
}

type GiftPayload = {
  viewer?: { username?: string; displayName?: string; avatarUrl?: string } | null;
  data?: { quantity?: number; unitValue?: number };
};

/**
 * Session statistics. Real and demo events are aggregated into separate buckets so demo
 * data can never inflate real LIVE numbers.
 */
export async function sessionStats(userId: string): Promise<SessionStats> {
  const liveSessionId = await currentLiveSessionId(userId);
  const session = await db().liveSession.findUniqueOrThrow({ where: { id: liveSessionId } });

  const counts = await db().streamEvent.groupBy({
    by: ["type", "isDemo"],
    where: { liveSessionId },
    _count: { _all: true },
  });

  // Gift rows are needed for quantities/values; capped to keep the query bounded.
  const giftRows = await db().streamEvent.findMany({
    where: { liveSessionId, type: "GIFT" },
    select: { isDemo: true, payload: true },
    take: 20_000,
    orderBy: { createdAt: "desc" },
  });
  const likeRows = await db().streamEvent.findMany({
    where: { liveSessionId, type: "LIKE" },
    select: { isDemo: true, payload: true },
    take: 20_000,
    orderBy: { createdAt: "desc" },
  });

  const make = (isDemo: boolean): Bucket => {
    const count = (type: string) => counts.find((c) => c.type === type && c.isDemo === isDemo)?._count._all ?? 0;
    const gifters = new Map<string, Bucket["topGifters"][number]>();
    let gifts = 0;
    let giftValue = 0;
    for (const r of giftRows) {
      if (r.isDemo !== isDemo) continue;
      const p = r.payload as GiftPayload;
      const qty = p.data?.quantity ?? 1;
      const value = qty * (p.data?.unitValue ?? 0);
      gifts += qty;
      giftValue += value;
      const username = p.viewer?.username ?? "unknown";
      const g = gifters.get(username) ?? {
        username,
        displayName: p.viewer?.displayName,
        avatarUrl: p.viewer?.avatarUrl,
        value: 0,
        gifts: 0,
      };
      g.value += value;
      g.gifts += qty;
      gifters.set(username, g);
    }
    let likes = 0;
    for (const r of likeRows) {
      if (r.isDemo !== isDemo) continue;
      likes += (r.payload as { data?: { count?: number } }).data?.count ?? 1;
    }
    return {
      gifts,
      giftValue,
      comments: count("CHAT"),
      follows: count("FOLLOW"),
      likes,
      shares: count("SHARE"),
      topGifters: [...gifters.values()].sort((a, b) => b.value - a.value || b.gifts - a.gifts).slice(0, 5),
    };
  };

  return { liveSessionId, startedAt: session.startedAt.toISOString(), real: make(false), demo: make(true) };
}

export async function recentEvents(userId: string, opts: { limit: number; includeDemo: boolean }) {
  const rows = await db().streamEvent.findMany({
    where: { userId, ...(opts.includeDemo ? {} : { isDemo: false }) },
    orderBy: { createdAt: "desc" },
    take: opts.limit,
  });
  return rows.map(rowToDTO);
}
