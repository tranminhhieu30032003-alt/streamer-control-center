import type { NextRequest } from "next/server";
import { z } from "zod";
import { BRIDGE_BATCH_MAX, bridgeCommentSchema } from "@/lib/voice/tikfinity";
import { requireUser } from "@/server/auth/guard";
import { ingestEvent } from "@/server/events/processor";
import { json, rateLimit, readJson, route } from "@/server/http";

const schema = z.object({ comments: z.array(bridgeCommentSchema).min(1).max(BRIDGE_BATCH_MAX) });

/**
 * Real LIVE comments forwarded by the streamer's own dashboard tab, which reads them from TikFinity
 * Desktop on the same computer (a cloud server cannot reach that local socket). Stored as real
 * events of the logged-in account only.
 */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("tikfinity-events", user.id, 240, 60_000);
  const { comments } = await readJson(req, schema);
  const results = [];
  for (const c of comments) {
    const r = await ingestEvent(
      user.id,
      "tikfinity",
      {
        type: "CHAT",
        externalId: c.externalId,
        occurredAt: new Date(),
        viewer: { id: c.userId, username: c.username, displayName: c.displayName, avatarUrl: c.avatarUrl },
        data: { message: c.message },
      },
      { isDemo: false },
    );
    results.push(r.status);
  }
  return json({ ok: true, results });
});
