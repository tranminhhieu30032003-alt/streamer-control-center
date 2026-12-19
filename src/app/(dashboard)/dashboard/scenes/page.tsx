"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KIND_LABEL, normalizeOverlayConfig, type ResolvedOverlayConfig } from "@/lib/overlay/config";
import { EFFECTS } from "@/lib/overlay/effects";
import { layoutSchema } from "@/lib/overlay/elements";
import { OverlayStage } from "@/components/overlay/OverlayStage";
import { api } from "@/components/dashboard/api";
import { useRealtime, useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import type { OverlayDTO } from "@/components/dashboard/types";
import { Button, Card, ErrorText, Field, Input, PageHeader, Select, StatusBadge, cx } from "@/components/dashboard/ui";

interface SceneTemplateRow {
  id: string;
  name: string;
  description: string;
  guide: string;
}
interface SceneRow {
  id: string;
  name: string;
  templateId: string | null;
  width: number;
  height: number;
  data: unknown;
  updatedAt: string;
  activeOn: string[];
}
type ScenesResponse = { templates: SceneTemplateRow[]; scenes: SceneRow[] };

/** Turns stored scene data into a renderable config (static preview: low-power, no motion). */
function sceneConfig(data: unknown): ResolvedOverlayConfig {
  const base = normalizeOverlayConfig(data);
  const layout = layoutSchema.safeParse((data as { layout?: unknown } | null)?.layout);
  return {
    ...base,
    layout: layout.success ? layout.data : { elements: [] },
    performance: { ...base.performance, mode: "low-power", fpsLimit: 30, reducedMotion: true },
  };
}

function ScenePreview({ scene, live, maxH = 220 }: { scene: SceneRow; live: boolean; maxH?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(200);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = Math.min(w / scene.width, maxH / scene.height);
  const config = useMemo(() => sceneConfig(scene.data), [scene.data]);
  const effects = config.background.enabled ? config.background.layers.filter((l) => l.enabled).map((l) => EFFECTS[l.effect].label) : [];
  return (
    <div ref={box} className="w-full">
      <div
        className="relative mx-auto overflow-hidden rounded-lg border border-line"
        style={{ width: scene.width * scale, height: scene.height * scale, background: "#0b101b" }}
      >
        {/* Only the selected scene animates its background, to keep the page light. */}
        <OverlayStage config={config} width={scene.width} height={scene.height} scale={scale} editor showBackground={live} />
        {!live && effects.length > 0 && (
          <span className="absolute bottom-1 left-1 right-1 truncate rounded bg-black/60 px-1.5 py-0.5 text-[9px] text-muted">{effects.join(" · ")}</span>
        )}
      </div>
    </div>
  );
}

export default function ScenesPage() {
  const { presence } = useRealtime();
  const [scenes, setScenes] = useState<SceneRow[]>([]);
  const [templates, setTemplates] = useState<SceneTemplateRow[]>([]);
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [target, setTarget] = useState<string>("");
  const [selected, setSelected] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const [s, o] = await Promise.all([api<ScenesResponse>("/api/scenes"), api<{ overlays: OverlayDTO[] }>("/api/overlays")]);
    setScenes(s.scenes);
    setTemplates(s.templates);
    setOverlays(o.overlays);
    setTarget((t) => t || (o.overlays.find((x) => x.kind === "ALL_IN_ONE" || x.kind === "MAIN") ?? o.overlays[0])?.id || "");
    setSelected((sel) => sel ?? s.scenes[0]?.id ?? null);
    setLoaded(true);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    reload().catch((e: Error) => setError(e.message));
  }, [reload]);

  // Keep "active" badges in sync when a scene is switched from another device.
  useRealtimeMessages((m) => {
    if (m.t === "config") void reload().catch(() => {});
  });

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(undefined);
    setNotice(undefined);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      setConfirmDelete(null);
    }
  }

  const targetOverlay = overlays.find((o) => o.id === target) ?? null;
  const current = scenes.find((s) => s.id === selected) ?? null;
  const guide = templates.find((t) => t.id === current?.templateId)?.guide;
  const liveCount = (id: string) => presence.find((p) => p.overlayId === id)?.connections ?? 0;

  const activate = (s: SceneRow) =>
    run(`act:${s.id}`, async () => {
      await api(`/api/scenes/${s.id}/activate`, { method: "POST", body: { overlayId: target } });
      await reload();
      setNotice(`Đã chuyển "${targetOverlay?.name}" sang scene "${s.name}". Overlay đang mở cập nhật ngay.`);
    });

  return (
    <>
      <PageHeader
        title="Scene Manager"
        subtitle="Mỗi scene là một bố cục overlay hoàn chỉnh (nền + layer). Bấm Chuyển scene để overlay đang mở trong TikTok LIVE Studio đổi ngay lập tức."
      />
      <div className="mb-4 grid gap-4 lg:grid-cols-[1fr_auto]">
        <Card>
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Overlay nhận scene">
              <Select value={target} onChange={(e) => setTarget(e.target.value)} className="min-w-64" data-testid="scene-target">
                {overlays.length === 0 && <option value="">Chưa có overlay</option>}
                {overlays.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} · {KIND_LABEL[o.kind]} · {o.width}×{o.height}
                  </option>
                ))}
              </Select>
            </Field>
            {targetOverlay && (
              <>
                <StatusBadge tone={liveCount(targetOverlay.id) > 0 ? "ok" : "off"}>{liveCount(targetOverlay.id)} đang mở</StatusBadge>
                <Link href={`/dashboard/overlays/${targetOverlay.id}/studio`} className="text-sm text-cyan hover:underline">
                  Mở trong Studio
                </Link>
              </>
            )}
          </div>
          <p className="mt-3 text-xs text-muted">
            TikTok LIVE Studio chưa có API công khai để website tự đổi scene của LIVE Studio. Cách dùng: thêm <b>một</b> URL overlay vào LIVE Studio, rồi đổi
            scene tại đây – nội dung overlay đó sẽ đổi theo. Nếu muốn dùng scene riêng của LIVE Studio, tạo mỗi scene một overlay riêng.
          </p>
        </Card>
        <NewScene
          templates={templates}
          overlay={targetOverlay}
          onCreated={async (id) => {
            await reload();
            setSelected(id);
          }}
        />
      </div>
      {error && (
        <div className="mb-3">
          <ErrorText>{error}</ErrorText>
        </div>
      )}
      {notice && (
        <p className="mb-3 rounded-lg border border-green/30 bg-green/10 px-3 py-2 text-xs text-green" data-testid="scene-notice">
          {notice}
        </p>
      )}
      {!loaded ? (
        <p className="text-sm text-muted">Đang tải…</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[1fr_360px]">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4" data-testid="scene-list">
            {scenes.map((s) => {
              const isActive = !!target && s.activeOn.includes(target);
              return (
                <div
                  key={s.id}
                  data-scene={s.id}
                  data-active={isActive ? "1" : "0"}
                  onClick={() => setSelected(s.id)}
                  className={cx(
                    "cursor-pointer rounded-2xl border bg-surface/80 p-2.5 transition",
                    selected === s.id ? "border-cyan/60 shadow-[0_0_18px_rgba(0,229,255,.18)]" : "border-line hover:border-white/20",
                  )}
                >
                  <ScenePreview scene={s} live={selected === s.id} maxH={180} />
                  <div className="mt-2 flex items-center gap-2">
                    {renaming === s.id ? (
                      <Input
                        autoFocus
                        defaultValue={s.name}
                        maxLength={60}
                        className="py-1 text-xs"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => {
                          if (e.key === "Escape") setRenaming(null);
                          if (e.key === "Enter") e.currentTarget.blur();
                        }}
                        onBlur={(e) => {
                          const name = e.currentTarget.value.trim();
                          setRenaming(null);
                          if (name && name !== s.name)
                            void run(`ren:${s.id}`, async () => {
                              await api(`/api/scenes/${s.id}`, { method: "PATCH", body: { name } });
                              setScenes((l) => l.map((x) => (x.id === s.id ? { ...x, name } : x)));
                            });
                        }}
                      />
                    ) : (
                      <span className="flex-1 truncate text-sm font-semibold text-text" onDoubleClick={() => setRenaming(s.id)} title="Nhấp đúp để đổi tên">
                        {s.name}
                      </span>
                    )}
                    {isActive && <StatusBadge tone="ok">Đang chạy</StatusBadge>}
                  </div>
                  <p className="text-[10px] text-muted">
                    {s.width}×{s.height}
                    {targetOverlay && (s.width !== targetOverlay.width || s.height !== targetOverlay.height) && " · tự co giãn theo overlay"}
                  </p>
                  <Button
                    className="mt-2 w-full py-1.5 text-xs"
                    variant={isActive ? "outline" : "primary"}
                    disabled={!target}
                    busy={busy === `act:${s.id}`}
                    data-activate={s.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      void activate(s);
                    }}
                  >
                    {isActive ? "Áp dụng lại" : "Chuyển scene"}
                  </Button>
                </div>
              );
            })}
          </div>

          {current && (
            <Card title={current.name} className="h-fit xl:sticky xl:top-4">
              <ScenePreview scene={current} live maxH={360} />
              {guide && <p className="mt-3 text-xs leading-relaxed text-muted">{guide}</p>}
              <div className="mt-4 grid gap-2">
                <Button disabled={!target} busy={busy === `act:${current.id}`} onClick={() => void activate(current)}>
                  Chuyển {targetOverlay ? `"${targetOverlay.name}"` : "overlay"} sang scene này
                </Button>
                {targetOverlay && current.activeOn.includes(targetOverlay.id) && (
                  <Link
                    href={`/dashboard/overlays/${targetOverlay.id}/studio`}
                    className="rounded-xl border border-line px-3 py-2 text-center text-sm text-muted hover:text-text"
                  >
                    Chỉnh scene trong Studio
                  </Link>
                )}
                <Button
                  variant="outline"
                  disabled={!target}
                  busy={busy === `cap:${current.id}`}
                  title="Lưu nội dung hiện tại của overlay (đã chỉnh trong Studio) vào scene này"
                  onClick={() =>
                    run(`cap:${current.id}`, async () => {
                      await api(`/api/scenes/${current.id}/capture`, { method: "POST", body: { overlayId: target } });
                      await reload();
                      setNotice(`Đã lưu nội dung của "${targetOverlay?.name}" vào scene "${current.name}".`);
                    })
                  }
                >
                  Lưu overlay hiện tại vào scene này
                </Button>
                <Button variant="ghost" onClick={() => setRenaming(current.id)}>
                  Đổi tên
                </Button>
                {confirmDelete === current.id ? (
                  <Button
                    variant="danger"
                    busy={busy === `del:${current.id}`}
                    onClick={() =>
                      run(`del:${current.id}`, async () => {
                        await api(`/api/scenes/${current.id}`, { method: "DELETE" });
                        setSelected(null);
                        await reload();
                      })
                    }
                  >
                    Xác nhận xóa scene
                  </Button>
                ) : (
                  <Button variant="danger" onClick={() => setConfirmDelete(current.id)}>
                    Xóa scene
                  </Button>
                )}
              </div>
              <p className="mt-3 text-[11px] text-muted">
                Quy trình chỉnh scene: Chuyển overlay sang scene → chỉnh trong Studio → bấm &quot;Lưu overlay hiện tại vào scene này&quot;.
              </p>
            </Card>
          )}
        </div>
      )}
    </>
  );
}

function NewScene({ templates, overlay, onCreated }: { templates: SceneTemplateRow[]; overlay: OverlayDTO | null; onCreated: (id: string) => Promise<void> }) {
  const [source, setSource] = useState<string>("overlay");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Card title="Tạo scene mới" className="lg:w-[360px]">
      <form
        className="space-y-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(undefined);
          try {
            const tpl = templates.find((t) => t.id === source);
            const body: Record<string, unknown> = {
              name: name.trim() || tpl?.name || (source === "overlay" ? overlay?.name : "Scene mới") || "Scene mới",
              width: overlay?.width ?? 1080,
              height: overlay?.height ?? 1920,
            };
            if (source === "overlay" && overlay) body.overlayId = overlay.id;
            else if (tpl) body.templateId = tpl.id;
            const r = await api<{ scene: { id: string } }>("/api/scenes", { method: "POST", body });
            setName("");
            await onCreated(r.scene.id);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Select value={source} onChange={(e) => setSource(e.target.value)} className="text-xs">
          <option value="overlay" disabled={!overlay}>
            Từ overlay đang chọn
          </option>
          <option value="blank">Trống</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              Mẫu: {t.name}
            </option>
          ))}
        </Select>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tên scene (tùy chọn)" maxLength={60} className="text-xs" />
        <ErrorText>{error}</ErrorText>
        <Button type="submit" busy={busy} className="w-full py-1.5 text-xs">
          Tạo scene
        </Button>
      </form>
    </Card>
  );
}
