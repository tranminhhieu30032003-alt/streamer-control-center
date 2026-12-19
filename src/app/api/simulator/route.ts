import type { NextRequest } from "next/server";
import { z } from "zod";
import { randomUUID } from "node:crypto";
import { requireUser } from "@/server/auth/guard";
import { json, rateLimit, readJson, route } from "@/server/http";
import { ingestEvent } from "@/server/events/processor";
import { demoEvent } from "@/server/events/demo-data";

const schema = z.object({
  type: z.enum(["GIFT", "CHAT", "FOLLOW", "LIKE", "SHARE"]),
  giftName: z.string().trim().min(1).max(64).optional(),
  quantity: z.number().int().min(1).max(1000).optional(),
  message: z.string().trim().min(1).max(500).optional(),
  username: z.string().trim().min(1).max(64).optional(),
  /** Send the same gift N times in a row as one combo streak (Test Gift Combo / Multiple Gifts). */
  repeat: z.number().int().min(1).max(30).default(1),
});

/**
 * Event Simulator. Everything created here is stored with isDemo=true under provider
 * "simulator" and is excluded from real LIVE statistics.
 */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("simulator", user.id, 120, 60_000);
  const input = await readJson(req, schema);
  const comboId = input.repeat > 1 ? `sim-combo-${randomUUID()}` : undefined;
  const username = input.username ?? (input.repeat > 1 ? `demo_combo_${Math.floor(Math.random() * 900) + 100}` : undefined);
  const results = [];
  for (let i = 0; i < input.repeat; i++) {
    const raw = demoEvent(input.type, { ...input, username, comboId });
    const r = await ingestEvent(user.id, "simulator", raw, { isDemo: true });
    results.push(r.status);
  }
  return json({ ok: true, results });
});
