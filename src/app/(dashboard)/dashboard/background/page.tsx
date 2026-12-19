"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { KIND_LABEL, PERFORMANCE_MODES, type BackgroundConfig, type PerformanceConfig, type PerformanceMode } from "@/lib/overlay/config";
import { EFFECTS, MAX_EFFECT_LAYERS, newEffectLayer, type EffectId, type EffectLayer } from "@/lib/overlay/effects";
import { newId } from "@/lib/overlay/templates";
import { api } from "@/components/dashboard/api";
import { EffectLayerControls, EffectPicker, Slider } from "@/components/dashboard/EffectControls";
import { OverlayPreview } from "@/components/dashboard/OverlayPreview";
import type { OverlayDTO } from "@/components/dashboard/types";
import { Button, Card, ErrorText, Field, PageHeader, Select, StatusBadge, Toggle, cx } from "@/components/dashboard/ui";

const COMBOS: { name: string; effects: EffectId[] }[] = [
  { name: "Neon Grid + Energy + Lightning", effects: ["neon-grid", "energy-particles", "lightning"] },
  { name: "Galaxy + Starfield", effects: ["starfield", "galaxy"] },
  { name: "Cyber City + Digital Rain", effects: ["cyber-city", "digital-rain"] },
  { name: "Aurora + Fire Sparks", effects: ["aurora", "fire-sparks"] },
  { name: "Matrix + Smoke", effects: ["smoke", "matrix"] },
];

const MODE_LABEL: Record<PerformanceMode, string> = {
  quality: "Quality – độ phân giải cao nhất",
  balanced: "Performance – cân bằng (khuyên dùng)",
  "low-power": "Low Power – 30 FPS, ít hạt, độ phân giải thấp",
};

export default function BackgroundPage() {
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [selected, setSelected] = useState("");
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const pending = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    api<{ overlays: OverlayDTO[] }>("/api/overlays").then((r) => {
      setOverlays(r.overlays);
      const first = r.overlays.find((o) => o.kind === "BACKGROUND") ?? r.overlays[0];
      setSelected((s) => s || first?.id || "");
    });
  }, []);

  const current = overlays.find((o) => o.id === selected);
  const bg = current?.config.background;
  const perf = current?.config.performance;
  const layer = bg?.layers.find((l) => l.id === activeLayer) ?? bg?.layers[0];

  /** Optimistic local update + debounced save; the server pushes the change to every open overlay. */
  function update(nextBg: BackgroundConfig | null, nextPerf?: Partial<PerformanceConfig>) {
    if (!current) return;
    const next: OverlayDTO = {
      ...current,
      config: {
        ...current.config,
        background: nextBg ?? current.config.background,
        performance: { ...current.config.performance, ...(nextPerf ?? {}) },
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
        setOverlays((l) => l.map((o) => (o.id === r.overlay.id ? { ...o, version: r.overlay.version } : o)));
      } catch (err) {
        setError((err as Error).message);
      } finally {
        setSaving(false);
      }
    }, 300);
  }

  function setLayers(layers: EffectLayer[]) {
    if (!bg) return;
    update({ enabled: layers.length > 0 ? true : bg.enabled, layers });
  }

  function addLayer(effect: EffectId) {
    if (!bg || bg.layers.length >= MAX_EFFECT_LAYERS) return;
    const l = newEffectLayer(effect, newId("fx"));
    setLayers([...bg.layers, l]);
    setActiveLayer(l.id);
  }

  function move(id: string, dir: -1 | 1) {
    if (!bg) return;
    const i = bg.layers.findIndex((l) => l.id === id);
    const j = i + dir;
    if (j < 0 || j >= bg.layers.length) return;
    const copy = [...bg.layers];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    setLayers(copy);
  }

  return (
    <>
      <PageHeader
        title="Gaming Background"
        subtitle="15 hiệu ứng Canvas/WebGL, phối tối đa 5 lớp, đồng bộ realtime tới overlay. Mẹo: dùng một overlay loại Background đặt dưới Game Capture trong LIVE Studio."
        actions={saving ? <StatusBadge tone="pending">Đang lưu</StatusBadge> : current && <StatusBadge tone="ok">Đã lưu · v{current.version}</StatusBadge>}
      />
      {overlays.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            Chưa có overlay. Tạo ở{" "}
            <Link href="/dashboard/overlays" className="text-cyan hover:underline">
              Overlay Studio
            </Link>{" "}
            (khuyên dùng loại Background).
          </p>
        </Card>
      ) : (
        <div className="grid gap-4 2xl:grid-cols-[420px_1fr_420px] xl:grid-cols-[400px_1fr]">
          <div className="space-y-4">
            <Card title="Overlay">
              <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
                {overlays.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name} ({KIND_LABEL[o.kind]})
                  </option>
                ))}
              </Select>
              {bg && (
                <div className="mt-3">
                  <Toggle checked={bg.enabled} onChange={(v) => update({ ...bg, enabled: v })} label="Hiển thị background trên overlay này" />
                </div>
              )}
            </Card>
            {bg && (
              <Card title={`Các lớp (${bg.layers.length}/${MAX_EFFECT_LAYERS})`}>
                {bg.layers.length === 0 ? (
                  <p className="text-sm text-muted">Chưa có lớp nào. Thêm hiệu ứng bên dưới.</p>
                ) : (
                  <ul className="space-y-1">
                    {[...bg.layers].reverse().map((l) => (
                      <li
                        key={l.id}
                        className={cx("flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm", layer?.id === l.id ? "bg-cyan/10 text-cyan" : "hover:bg-white/5")}
                      >
                        <button className="flex-1 truncate text-left" onClick={() => setActiveLayer(l.id)}>
                          <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: l.color }} />
                          {EFFECTS[l.effect].label}
                          {!l.enabled && <span className="ml-2 text-[10px] text-muted">(tắt)</span>}
                        </button>
                        <button className="px-1 text-muted hover:text-text" title="Lên trên" onClick={() => move(l.id, 1)}>
                          ↑
                        </button>
                        <button className="px-1 text-muted hover:text-text" title="Xuống dưới" onClick={() => move(l.id, -1)}>
                          ↓
                        </button>
                        <button className="px-1 text-muted hover:text-red" title="Xóa lớp" onClick={() => setLayers(bg.layers.filter((x) => x.id !== l.id))}>
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-3 text-[11px] text-muted">Lớp trên cùng của danh sách được vẽ trên cùng.</p>
              </Card>
            )}
            {bg && (
              <Card title="Thêm hiệu ứng">
                <EffectPicker onPick={addLayer} disabled={bg.layers.length >= MAX_EFFECT_LAYERS} />
                <p className="mb-2 mt-4 text-xs uppercase tracking-wider text-muted">Combo phối sẵn</p>
                <div className="flex flex-wrap gap-2">
                  {COMBOS.map((c) => (
                    <Button
                      key={c.name}
                      variant="outline"
                      className="px-3 py-1.5 text-xs"
                      onClick={() => {
                        const layers = c.effects.map((e, i) => newEffectLayer(e, newId("fx"), i > 0 ? { opacity: 0.85 } : {}));
                        update({ enabled: true, layers });
                        setActiveLayer(layers[0].id);
                      }}
                    >
                      {c.name}
                    </Button>
                  ))}
                </div>
              </Card>
            )}
          </div>

          <div className="space-y-4">
            {current?.urlPath ? (
              <Card title="Xem trước trực tiếp">
                <OverlayPreview src={`${current.urlPath}?preview=1`} width={current.width} height={current.height} maxHeight={560} />
              </Card>
            ) : (
              <Card>
                <p className="text-sm text-muted">Overlay này đã bị thu hồi URL – không có bản xem trước.</p>
              </Card>
            )}
            {perf && (
              <Card title="Hiệu năng">
                <div className="space-y-3">
                  <Field label="Chế độ">
                    <Select value={perf.mode} onChange={(e) => update(null, { mode: e.target.value as PerformanceMode })}>
                      {PERFORMANCE_MODES.map((m) => (
                        <option key={m} value={m}>
                          {MODE_LABEL[m]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Slider label="Giới hạn FPS" value={perf.fpsLimit} min={15} max={60} step={5} onChange={(v) => update(null, { fpsLimit: v })} format={(v) => `${v} FPS`} />
                  <Toggle checked={perf.autoReduce} onChange={(v) => update(null, { autoReduce: v })} label="Tự giảm số hạt khi máy chậm" />
                  <Toggle checked={perf.reducedMotion} onChange={(v) => update(null, { reducedMotion: v })} label="Giảm chuyển động (ảnh tĩnh, tắt animation)" />
                  <p className="text-[11px] text-muted">
                    Tổng chi phí ước tính:{" "}
                    {bg?.layers.filter((l) => l.enabled).reduce((s, l) => s + EFFECTS[l.effect].cost, 0) ?? 0} điểm (1 điểm ≈ một hiệu ứng nhẹ). Khi chạy cùng game, nên giữ ≤ 4 điểm hoặc dùng Low Power.
                  </p>
                </div>
              </Card>
            )}
          </div>

          <div className="xl:col-span-2 2xl:col-span-1">
            {layer ? (
              <Card title={`Tùy chỉnh: ${EFFECTS[layer.effect].label}`}>
                <EffectLayerControls
                  layer={layer}
                  onChange={(l) => bg && setLayers(bg.layers.map((x) => (x.id === l.id ? l : x)))}
                />
              </Card>
            ) : (
              <Card>
                <p className="text-sm text-muted">Chọn hoặc thêm một lớp để tùy chỉnh.</p>
              </Card>
            )}
            <div className="mt-3">
              <ErrorText>{error}</ErrorText>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
