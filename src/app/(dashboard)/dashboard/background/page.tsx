"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BACKGROUND_EFFECTS, KIND_LABEL, type BackgroundEffect, type OverlayConfig } from "@/lib/overlay/config";
import { api } from "@/components/dashboard/api";
import { OverlayPreview } from "@/components/dashboard/OverlayPreview";
import type { OverlayDTO } from "@/components/dashboard/types";
import { Card, ErrorText, Field, Input, PageHeader, Select, StatusBadge, Toggle, cx } from "@/components/dashboard/ui";

const EFFECT_LABEL: Record<BackgroundEffect, string> = {
  none: "Không có (trong suốt)",
  "neon-grid": "Neon Grid",
  "gradient-pulse": "RGB Gradient Pulse",
  starfield: "Starfield",
};

const SUPPORTS_BG = new Set(["BACKGROUND", "MAIN", "ALL_IN_ONE"]);

export default function BackgroundPage() {
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [selected, setSelected] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api<{ overlays: OverlayDTO[] }>("/api/overlays").then((r) => {
      const list = r.overlays.filter((o) => SUPPORTS_BG.has(o.kind));
      setOverlays(list);
      setSelected((s) => s || list[0]?.id || "");
    });
  }, []);

  const current = overlays.find((o) => o.id === selected);

  /** Optimistic local update + debounced save; the server pushes the change to every open overlay. */
  function update(patch: Partial<OverlayConfig["background"]> | null, perf?: Partial<OverlayConfig["performance"]>) {
    if (!current) return;
    const next: OverlayDTO = {
      ...current,
      config: {
        ...current.config,
        background: { ...current.config.background, ...(patch ?? {}) },
        performance: { ...current.config.performance, ...(perf ?? {}) },
      },
    };
    setOverlays((l) => l.map((o) => (o.id === next.id ? next : o)));
    if (pending.current) clearTimeout(pending.current);
    pending.current = setTimeout(async () => {
      setSaving(true);
      setError(undefined);
      try {
        const r = await api<{ overlay: OverlayDTO }>(`/api/overlays/${next.id}`, {
          method: "PATCH",
          body: { config: { background: next.config.background, performance: next.config.performance } },
        });
        setOverlays((l) => l.map((o) => (o.id === r.overlay.id ? r.overlay : o)));
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSaving(false);
      }
    }, 250);
  }

  return (
    <>
      <PageHeader
        title="Gaming Background"
        subtitle="Milestone 1 có 3 hiệu ứng nhẹ để kiểm tra đồng bộ realtime Dashboard → Overlay. Thư viện 15+ hiệu ứng Canvas/WebGL, phối hợp nhiều lớp và Performance Mode đầy đủ sẽ có ở Milestone 2."
      />
      {overlays.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            Cần một overlay loại Background, Main hoặc All-in-One. Tạo ở{" "}
            <Link href="/dashboard/overlays" className="text-cyan hover:underline">
              Overlay Studio
            </Link>
            .
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
          <Card title="Cài đặt" actions={saving ? <StatusBadge tone="pending">Đang lưu</StatusBadge> : current && <StatusBadge tone="ok">v{current.version}</StatusBadge>}>
            <div className="space-y-4">
              <Field label="Overlay">
                <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
                  {overlays.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name} ({KIND_LABEL[o.kind]})
                    </option>
                  ))}
                </Select>
              </Field>
              {current && (
                <>
                  <Field label="Hiệu ứng">
                    <div className="grid grid-cols-2 gap-2">
                      {BACKGROUND_EFFECTS.map((fx) => (
                        <button
                          key={fx}
                          onClick={() => update({ effect: fx })}
                          className={cx(
                            "rounded-xl border px-3 py-2 text-left text-xs transition",
                            current.config.background.effect === fx ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text",
                          )}
                        >
                          {EFFECT_LABEL[fx]}
                        </button>
                      ))}
                    </div>
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Màu chính">
                      <Input type="color" value={current.config.background.color} onChange={(e) => update({ color: e.target.value })} className="h-10 p-1" />
                    </Field>
                    <Field label="Màu phụ">
                      <Input type="color" value={current.config.background.secondaryColor} onChange={(e) => update({ secondaryColor: e.target.value })} className="h-10 p-1" />
                    </Field>
                  </div>
                  <Field label={`Tốc độ: ${current.config.background.speed.toFixed(1)}x`}>
                    <input type="range" min={0.1} max={3} step={0.1} value={current.config.background.speed} onChange={(e) => update({ speed: Number(e.target.value) })} className="w-full accent-cyan" />
                  </Field>
                  <Field label={`Độ mờ: ${Math.round(current.config.background.opacity * 100)}%`}>
                    <input type="range" min={0} max={1} step={0.05} value={current.config.background.opacity} onChange={(e) => update({ opacity: Number(e.target.value) })} className="w-full accent-cyan" />
                  </Field>
                  <Field label={`Giới hạn FPS: ${current.config.performance.fpsLimit}`}>
                    <input type="range" min={15} max={60} step={15} value={current.config.performance.fpsLimit} onChange={(e) => update(null, { fpsLimit: Number(e.target.value) })} className="w-full accent-cyan" />
                  </Field>
                  <Toggle checked={current.config.performance.reducedMotion} onChange={(v) => update(null, { reducedMotion: v })} label="Giảm chuyển động" />
                  <ErrorText>{error}</ErrorText>
                </>
              )}
            </div>
          </Card>
          {current?.urlPath ? (
            <Card title="Xem trước (cập nhật realtime)">
              <OverlayPreview src={`${current.urlPath}?preview=1`} width={current.width} height={current.height} maxHeight={520} />
            </Card>
          ) : (
            <Card>
              <p className="text-sm text-muted">Overlay này đã bị thu hồi URL.</p>
            </Card>
          )}
        </div>
      )}
    </>
  );
}
