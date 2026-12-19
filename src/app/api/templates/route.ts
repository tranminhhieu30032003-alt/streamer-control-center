import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";
import { snapshotOf } from "@/server/overlays/content";
import { OVERLAY_PRESETS } from "@/lib/overlay/templates";
import { EFFECTS } from "@/lib/overlay/effects";

const MAX_TEMPLATES = 100;

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const templates = await db().template.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: { id: true, name: true, width: true, height: true, createdAt: true, data: true },
  });
  return json({
    presets: OVERLAY_PRESETS.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      accent: p.accent,
      effects: p.background.map((b) => EFFECTS[b.effect].label),
    })),
    // hasFrame: saved from a Gaming Frame overlay (listed as a personal frame preset)
    templates: templates.map(({ data, ...t }) => ({ ...t, hasFrame: !!(data && typeof data === "object" && "frame" in data && data.frame) })),
  });
});

/** Saves the current content of an overlay as a personal template. */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("template-create", user.id, 60, 60 * 60_000);
  const input = await readJson(req, z.object({ name: z.string().trim().min(1).max(60), overlayId: z.string().max(40) }));
  if ((await db().template.count({ where: { userId: user.id } })) >= MAX_TEMPLATES)
    throw new HttpError(400, "limit_reached", `Tối đa ${MAX_TEMPLATES} template`);
  const { snapshot, width, height } = await snapshotOf(user.id, input.overlayId);
  const t = await db().template.create({ data: { userId: user.id, name: input.name, width, height, data: snapshot as object } });
  return json({ template: { id: t.id, name: t.name, width, height, createdAt: t.createdAt } }, { status: 201 });
});
