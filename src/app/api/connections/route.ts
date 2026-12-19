import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";
import { PROVIDERS, providerInfo } from "@/server/events/registry";
import { publish } from "@/server/realtime/bus";

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const rows = await db().providerConnection.findMany({ where: { userId: user.id } });
  return json({
    providers: PROVIDERS.map((p) => {
      const row = rows.find((r) => r.provider === p.id);
      return {
        ...p,
        enabled: row?.enabled ?? false,
        status: row?.status ?? "DISCONNECTED",
        lastError: row?.lastError ?? null,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      };
    }),
  });
});

/** Connect / disconnect a provider. The realtime engine performs the actual connection. */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("connections", user.id, 30, 60_000);
  const { provider, action } = await readJson(
    req,
    z.object({ provider: z.string().max(32), action: z.enum(["connect", "disconnect"]) }),
  );
  const info = providerInfo(provider);
  if (!info) throw new HttpError(404, "unknown_provider", "Provider không tồn tại");
  if (action === "connect" && !info.available)
    throw new HttpError(409, "provider_unavailable", info.pendingReason ?? "Provider chưa sẵn sàng");
  const enabled = action === "connect";
  await db().providerConnection.upsert({
    where: { userId_provider: { userId: user.id, provider } },
    create: { userId: user.id, provider, enabled, status: enabled ? "CONNECTING" : "DISCONNECTED" },
    update: { enabled, ...(enabled ? { status: "CONNECTING", lastError: null } : {}) },
  });
  await publish({ kind: "provider-control", userId: user.id, provider, action });
  return json({ ok: true });
});
