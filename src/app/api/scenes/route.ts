import type { NextRequest } from "next/server";
import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, readJson, route } from "@/server/http";
import { snapshotOf } from "@/server/overlays/content";
import { SCENE_TEMPLATES, buildTemplate } from "@/lib/overlay/templates";
import { dimensionSchema } from "@/lib/overlay/config";

const MAX_SCENES = 60;

async function seedDefaults(userId: string) {
  // Size the sample scenes like the user's main overlay (portrait TikTok by default).
  const main = await db().overlay.findFirst({
    where: { userId, kind: { in: ["ALL_IN_ONE", "MAIN"] } },
    orderBy: { createdAt: "asc" },
  });
  const width = main?.width ?? 1080;
  const height = main?.height ?? 1920;
  await db().scene.createMany({
    data: SCENE_TEMPLATES.map((t, i) => ({
      userId,
      name: t.name,
      templateId: t.id,
      width,
      height,
      sortOrder: i,
      data: buildTemplate(t, width, height) as object,
    })),
  });
}

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  if ((await db().scene.count({ where: { userId: user.id } })) === 0) await seedDefaults(user.id);
  const scenes = await db().scene.findMany({ where: { userId: user.id }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  const active = await db().overlay.findMany({ where: { userId: user.id, activeSceneId: { not: null } }, select: { id: true, activeSceneId: true } });
  return json({
    templates: SCENE_TEMPLATES.map((t) => ({ id: t.id, name: t.name, description: t.description, guide: t.guide })),
    scenes: scenes.map((s) => ({
      id: s.id,
      name: s.name,
      templateId: s.templateId,
      width: s.width,
      height: s.height,
      data: s.data,
      updatedAt: s.updatedAt.toISOString(),
      activeOn: active.filter((a) => a.activeSceneId === s.id).map((a) => a.id),
    })),
  });
});

/** Creates a scene from a built-in template, from an overlay's current content, or blank. */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("scene-create", user.id, 60, 60 * 60_000);
  const input = await readJson(
    req,
    z.object({
      name: z.string().trim().min(1).max(60),
      templateId: z.string().max(40).optional(),
      overlayId: z.string().max(40).optional(),
      width: dimensionSchema.default(1080),
      height: dimensionSchema.default(1920),
    }),
  );
  const count = await db().scene.count({ where: { userId: user.id } });
  if (count >= MAX_SCENES) throw new HttpError(400, "limit_reached", `Tối đa ${MAX_SCENES} scene`);
  let width = input.width;
  let height = input.height;
  let data: object;
  if (input.overlayId) {
    const snap = await snapshotOf(user.id, input.overlayId);
    ({ width, height } = snap);
    data = snap.snapshot;
  } else if (input.templateId) {
    const t = SCENE_TEMPLATES.find((x) => x.id === input.templateId);
    if (!t) throw new HttpError(404, "not_found", "Scene mẫu không tồn tại");
    data = buildTemplate(t, width, height);
  } else {
    data = { background: { enabled: false, layers: [] }, layout: { elements: [] } };
  }
  const s = await db().scene.create({
    data: { userId: user.id, name: input.name, templateId: input.templateId ?? null, width, height, data, sortOrder: count },
  });
  return json({ scene: { id: s.id } }, { status: 201 });
});
