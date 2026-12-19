"use client";

import { useEffect, useRef, useState } from "react";
import { builtinArtwork } from "@/lib/overlay/artworks";
import {
  ARTWORK_CATEGORIES,
  BUILTIN_ARTWORKS,
  CATEGORY_LABEL,
  type ArtworkCategory,
  type ArtworkRef,
  type ArtworkSettings,
  type FrameMotion,
} from "@/lib/overlay/frame";
import { ApiError, api } from "@/components/dashboard/api";
import { Button, ErrorText, Input, Select, cx } from "@/components/dashboard/ui";

export interface MediaDTO {
  id: string;
  name: string;
  category: ArtworkCategory;
  favorite: boolean;
  mime: string;
  size: number;
  width: number;
  height: number;
  settings: ArtworkSettings;
  createdAt: string;
}

function Thumb({ art }: { art: ArtworkRef }) {
  if (art.kind === "media")
    // eslint-disable-next-line @next/next/no-img-element -- authenticated media endpoint
    return <img src={`/api/media/${art.id}`} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />;
  const l = builtinArtwork(art.id);
  if (!l) return null;
  return (
    <>
      {[l.bg, l.mid, l.fg].map((s, i) => (
        // eslint-disable-next-line @next/next/no-img-element -- generated SVG data URI
        <img key={i} src={s} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ))}
    </>
  );
}

export function ArtworkThumb({ art, className }: { art: ArtworkRef; className?: string }) {
  return (
    <div className={cx("relative overflow-hidden rounded-lg bg-bg", className)}>
      <Thumb art={art} />
    </div>
  );
}

/**
 * Artwork Library: built-in original artworks + the user's uploads (upload, rename, categorise,
 * favourite, delete, per-artwork animation defaults). Picking an artwork only changes the frame
 * config – the overlay URL stays the same and updates in realtime.
 */
export function ArtworkLibrary({
  current,
  bottom,
  motion,
  onPick,
  onPickBottom,
  media,
  setMedia,
}: {
  current: ArtworkRef | null;
  bottom: ArtworkRef | null;
  motion: FrameMotion;
  onPick: (a: ArtworkRef, settings?: ArtworkSettings) => void;
  onPickBottom: (a: ArtworkRef | null) => void;
  media: MediaDTO[];
  setMedia: (fn: (m: MediaDTO[]) => MediaDTO[]) => void;
}) {
  const [cat, setCat] = useState<ArtworkCategory | "all" | "fav">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [renaming, setRenaming] = useState<string | null>(null);
  const [target, setTarget] = useState<"main" | "bottom">("main");
  const [msg, setMsg] = useState<string>();
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(undefined), 2500);
    return () => clearTimeout(t);
  }, [msg]);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(undefined);
    try {
      for (const f of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", f);
        fd.append("category", cat !== "all" && cat !== "fav" ? cat : "fantasy");
        const res = await fetch("/api/media", { method: "POST", body: fd });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new ApiError(res.status, body.error ?? "error", body.message ?? "Tải ảnh thất bại");
        setMedia((m) => [body.media as MediaDTO, ...m]);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (file.current) file.current.value = "";
    }
  }

  async function patch(id: string, body: Partial<Pick<MediaDTO, "name" | "category" | "favorite" | "settings">>) {
    setError(undefined);
    try {
      const r = await api<{ media: MediaDTO }>(`/api/media/${id}`, { method: "PATCH", body });
      setMedia((m) => m.map((x) => (x.id === id ? r.media : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function remove(m: MediaDTO) {
    const inUse = (current?.kind === "media" && current.id === m.id) || (bottom?.kind === "media" && bottom.id === m.id);
    if (!confirm(`Xoá ảnh "${m.name}"?${inUse ? "\nẢnh đang được dùng trong khung – khung sẽ trống phần artwork cho tới khi bạn chọn ảnh khác." : ""}`)) return;
    try {
      await api(`/api/media/${m.id}`, { method: "DELETE" });
      setMedia((list) => list.filter((x) => x.id !== m.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const pick = (a: ArtworkRef, settings?: ArtworkSettings) => (target === "main" ? onPick(a, settings) : onPickBottom(a));
  const isSel = (a: ArtworkRef) => {
    const ref = target === "main" ? current : bottom;
    return ref?.kind === a.kind && ref.id === a.id;
  };
  const builtins = BUILTIN_ARTWORKS.filter((b) => cat === "all" || cat === b.category);
  const uploads = media.filter((m) => cat === "all" || (cat === "fav" ? m.favorite : m.category === cat));
  const selectedUpload = current?.kind === "media" ? media.find((m) => m.id === current.id) : undefined;

  return (
    <div className="space-y-4" data-testid="artwork-library">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-xl border border-line p-0.5 text-xs">
          {(["main", "bottom"] as const).map((t) => (
            <button key={t} type="button" onClick={() => setTarget(t)} className={cx("rounded-lg px-3 py-1.5", target === t ? "bg-cyan/15 text-cyan" : "text-muted hover:text-text")}>
              {t === "main" ? "Artwork chính (trên + dưới)" : "Artwork riêng phần dưới"}
            </button>
          ))}
        </div>
        {target === "bottom" && bottom && (
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={() => onPickBottom(null)}>
            Dùng chung artwork chính
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={(e) => upload(e.target.files)} data-testid="artwork-upload" />
          <Button variant="outline" busy={busy} onClick={() => file.current?.click()}>
            ⬆ Tải ảnh lên
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted">JPG, PNG, WEBP · tối đa 8 MB/ảnh. Nên dùng ảnh dọc 1080×1920. Đổi artwork không làm đổi link overlay.</p>

      <div className="flex flex-wrap gap-1.5">
        {(["all", "fav", ...ARTWORK_CATEGORIES] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={cx("rounded-full border px-3 py-1 text-xs", cat === c ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text")}
          >
            {c === "all" ? "Tất cả" : c === "fav" ? "★ Yêu thích" : CATEGORY_LABEL[c]}
          </button>
        ))}
      </div>
      <ErrorText>{error}</ErrorText>

      {uploads.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Ảnh của bạn</h4>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {uploads.map((m) => {
              const a: ArtworkRef = { kind: "media", id: m.id };
              return (
                <div key={m.id} className={cx("rounded-xl border p-1.5", isSel(a) ? "border-cyan shadow-[0_0_14px_-4px_rgb(0_229_255/0.8)]" : "border-line")} data-testid="media-item">
                  <button type="button" className="block w-full" onClick={() => pick(a, m.settings)} title="Dùng artwork này">
                    <ArtworkThumb art={a} className="aspect-[9/16] w-full" />
                  </button>
                  {renaming === m.id ? (
                    <Input
                      autoFocus
                      defaultValue={m.name}
                      maxLength={60}
                      className="mt-1 px-2 py-1 text-xs"
                      onBlur={(e) => {
                        setRenaming(null);
                        if (e.target.value.trim() && e.target.value.trim() !== m.name) void patch(m.id, { name: e.target.value.trim() });
                      }}
                      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    />
                  ) : (
                    <button type="button" className="mt-1 block w-full truncate text-left text-xs text-text" onClick={() => setRenaming(m.id)} title="Bấm để đổi tên">
                      {m.name}
                    </button>
                  )}
                  <div className="mt-1 flex items-center gap-1">
                    <Select value={m.category} onChange={(e) => patch(m.id, { category: e.target.value as ArtworkCategory })} className="px-1.5 py-1 text-[10px]">
                      {ARTWORK_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {CATEGORY_LABEL[c]}
                        </option>
                      ))}
                    </Select>
                    <button type="button" onClick={() => patch(m.id, { favorite: !m.favorite })} className={cx("px-1 text-base", m.favorite ? "text-amber" : "text-muted")} title="Yêu thích">
                      {m.favorite ? "★" : "☆"}
                    </button>
                    <button type="button" onClick={() => remove(m)} className="px-1 text-sm text-red/80 hover:text-red" title="Xoá ảnh">
                      ✕
                    </button>
                  </div>
                  <p className="mt-0.5 text-[10px] text-muted">
                    {m.width}×{m.height} · {(m.size / 1024 / 1024).toFixed(1)} MB
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {cat !== "fav" && builtins.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Artwork có sẵn (vẽ gốc, nhiều lớp parallax)</h4>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {builtins.map((b) => {
              const a: ArtworkRef = { kind: "builtin", id: b.id };
              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => pick(a)}
                  data-testid={`builtin-${b.id}`}
                  className={cx("rounded-xl border p-1.5 text-left", isSel(a) ? "border-cyan shadow-[0_0_14px_-4px_rgb(0_229_255/0.8)]" : "border-line hover:border-cyan/40")}
                >
                  <ArtworkThumb art={a} className="aspect-[9/16] w-full" />
                  <p className="mt-1 truncate text-xs text-text">{b.name}</p>
                  <p className="text-[10px] text-muted">{CATEGORY_LABEL[b.category]}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}
      {cat === "fav" && uploads.length === 0 && <p className="text-sm text-muted">Chưa có ảnh yêu thích. Bấm ☆ trên ảnh bạn đã tải lên.</p>}

      {selectedUpload && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line p-3 text-xs text-muted">
          <span>
            Ảnh đang dùng: <b className="text-text">{selectedUpload.name}</b>
          </span>
          <Button
            variant="outline"
            className="ml-auto px-3 py-1.5 text-xs"
            onClick={async () => {
              await patch(selectedUpload.id, {
                settings: { type: motion.type, speed: motion.speed, amount: motion.amount, focusY: motion.focusY, brightness: motion.brightness, saturation: motion.saturation },
              });
              setMsg("Đã lưu chuyển động làm mặc định cho ảnh này");
            }}
          >
            Lưu chuyển động hiện tại cho ảnh này
          </Button>
          {msg && <span className="w-full text-green">{msg}</span>}
        </div>
      )}
    </div>
  );
}
