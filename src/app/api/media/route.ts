import type { NextRequest } from "next/server";
import { ARTWORK_CATEGORIES } from "@/lib/overlay/frame";
import { requireUser } from "@/server/auth/guard";
import { db } from "@/server/db";
import { HttpError, json, rateLimit, route } from "@/server/http";
import { MAX_MEDIA_BYTES, sniffImage } from "@/server/media/image";
import { MAX_MEDIA_ITEMS, MAX_MEDIA_TOTAL_BYTES, mediaSelect } from "@/server/media/service";

/** Artwork Library: the user's uploaded images (metadata only). */
export const GET = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  const media = await db().media.findMany({ where: { userId: user.id }, orderBy: [{ favorite: "desc" }, { createdAt: "desc" }], select: mediaSelect });
  const total = media.reduce((s, m) => s + m.size, 0);
  return json({ media, limits: { items: MAX_MEDIA_ITEMS, totalBytes: MAX_MEDIA_TOTAL_BYTES, fileBytes: MAX_MEDIA_BYTES, used: total } });
});

/** Upload (multipart/form-data: file, name?, category?). JPG / PNG / WEBP checked by content, ≤ 8 MB. */
export const POST = route(async (req: NextRequest) => {
  const { user } = await requireUser(req);
  rateLimit("media-upload", user.id, 40, 60 * 60_000);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_MEDIA_BYTES + 64 * 1024) throw new HttpError(413, "payload_too_large", "Ảnh tối đa 8 MB");
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    throw new HttpError(400, "invalid_form", "Dữ liệu tải lên không hợp lệ");
  }
  const file = form.get("file");
  if (!(file instanceof File)) throw new HttpError(400, "missing_file", "Chưa chọn ảnh");
  if (file.size > MAX_MEDIA_BYTES) throw new HttpError(413, "payload_too_large", "Ảnh tối đa 8 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const info = sniffImage(bytes);
  if (!info) throw new HttpError(400, "unsupported_type", "Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP");

  const agg = await db().media.aggregate({ where: { userId: user.id }, _count: true, _sum: { size: true } });
  if (agg._count >= MAX_MEDIA_ITEMS) throw new HttpError(400, "limit_reached", `Tối đa ${MAX_MEDIA_ITEMS} ảnh`);
  if ((agg._sum.size ?? 0) + bytes.length > MAX_MEDIA_TOTAL_BYTES) throw new HttpError(400, "storage_full", "Thư viện đã đầy (150 MB) – hãy xoá bớt ảnh");

  const rawName = String(form.get("name") ?? "") || file.name.replace(/\.[a-z0-9]+$/i, "");
  const name = rawName.trim().slice(0, 60) || "Artwork";
  const cat = String(form.get("category") ?? "fantasy");
  const category = (ARTWORK_CATEGORIES as readonly string[]).includes(cat) ? cat : "fantasy";
  const media = await db().media.create({
    data: { userId: user.id, name, category, mime: info.mime, size: bytes.length, width: info.width, height: info.height, data: bytes },
    select: mediaSelect,
  });
  return json({ media }, { status: 201 });
});
