import type { NextRequest } from "next/server";
import { z } from "zod";
import { voiceSettingsSchema } from "@/lib/voice/settings";
import { db } from "@/server/db";
import { requireUser } from "@/server/auth/guard";
import { displayNameSchema } from "@/server/auth/validation";
import { json, readJson, route } from "@/server/http";

const prefsSchema = z
  .object({
    performanceMode: z.boolean().optional(),
    reducedMotion: z.boolean().optional(),
    chatVoice: voiceSettingsSchema.optional(),
  })
  .strict();

export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const settings = await db().userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} });
  return json({ user, prefs: settings.prefs });
});

export const PATCH = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const input = await readJson(req, z.object({ displayName: displayNameSchema.optional(), prefs: prefsSchema.optional() }));
  if (input.displayName) await db().user.update({ where: { id: user.id }, data: { displayName: input.displayName } });
  let prefs: unknown = undefined;
  if (input.prefs) {
    const current = await db().userSettings.upsert({ where: { userId: user.id }, create: { userId: user.id }, update: {} });
    const merged = { ...(current.prefs as object), ...input.prefs };
    prefs = (await db().userSettings.update({ where: { userId: user.id }, data: { prefs: merged } })).prefs;
  }
  return json({ ok: true, prefs });
});
