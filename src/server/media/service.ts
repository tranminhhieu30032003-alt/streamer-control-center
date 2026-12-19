import { z } from "zod";
import { ARTWORK_CATEGORIES, artworkSettingsSchema } from "@/lib/overlay/frame";

export const MAX_MEDIA_ITEMS = 60;
export const MAX_MEDIA_TOTAL_BYTES = 150 * 1024 * 1024;

export const mediaSelect = {
  id: true,
  name: true,
  category: true,
  favorite: true,
  mime: true,
  size: true,
  width: true,
  height: true,
  settings: true,
  createdAt: true,
} as const;

export const mediaPatchSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  category: z.enum(ARTWORK_CATEGORIES).optional(),
  favorite: z.boolean().optional(),
  settings: artworkSettingsSchema.optional(),
});

export function imageResponse(m: { data: Uint8Array; mime: string; size: number }, cache: string) {
  return new Response(new Uint8Array(m.data), {
    headers: {
      "Content-Type": m.mime,
      "Content-Length": String(m.size),
      "Cache-Control": cache,
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
