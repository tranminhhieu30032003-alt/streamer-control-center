"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { PerformanceConfig } from "@/lib/overlay/config";
import { FRAME_PRESETS, buildFrame, type ArtworkRef, type ArtworkSettings, type FrameConfig, type GameArea } from "@/lib/overlay/frame";
import { api } from "@/components/dashboard/api";
import type { OverlayDTO } from "@/components/dashboard/types";
import { Button, Card, ErrorText, PageHeader, Select, StatusBadge, Toggle, cx } from "@/components/dashboard/ui";
import { Slider } from "@/components/dashboard/EffectControls";
import { audioState, onAudioState, type AudioState } from "@/components/overlay/frame/audio";
import { ArtworkLibrary, ArtworkThumb, type MediaDTO } from "@/components/frame-editor/ArtworkLibrary";
import { FramePreview } from "@/components/frame-editor/FramePreview";
import { AnimationSection, BottomSection, GameSection, ParticleSection, TopSection } from "@/components/frame-editor/FrameSections";

const TABS = [
  ["library", "Artwork Library"],
  ["top", "Top Frame"],
  ["bottom", "Bottom Frame"],
  ["game", "Gameplay Area"],
  ["animation", "Animation"],
  ["particle", "Particle"],
  ["gift", "Gift Reaction"],
  ["audio", "Audio Reaction"],
  ["export", "Export Overlay"],
] as const;
type Tab = (typeof TABS)[number][0];

interface TemplateRow {
  id: string;
  name: string;
  hasFrame: boolean;
}

const AUDIO_LABEL: Record<AudioState, string> = {
  off: "Đang tắt",
  requesting: "Đang xin quyền…",
  active: "Đang nhận âm thanh thật",
  denied: "Bị từ chối / không có thiết bị",
  unsupported: "Trình duyệt không hỗ trợ",
};

export default function GamingFramePage() {
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [baseUrl, setBaseUrl] = useState("");
  const [selected, setSelected] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [tab, setTab] = useState<Tab>("library");
  const [media, setMedia] = useState<MediaDTO[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<string>();
  const [editing, setEditing] = useState(true);
  const [paused, setPaused] = useState(false);
  const [replay, setReplay] = useState(0);
  const [sampleGame, setSampleGame] = useState(true);
  const [audioTest, setAudioTest] = useState(false);
  const [audio, setAudio] = useState<AudioState>(audioState);
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; run: () => Promise<void> } | null>(null);

  useEffect(() => onAudioState(setAudio), []);

  useEffect(() => {
    Promise.all([
      api<{ baseUrl: string; overlays: OverlayDTO[] }>("/api/overlays"),
      api<{ media: MediaDTO[] }>("/api/media"),
      api<{ templates: TemplateRow[] }>("/api/templates"),
    ])
      .then(([o, m, t]) => {
        setOverlays(o.overlays);
        setBaseUrl(o.baseUrl);
        const wanted = new URLSearchParams(window.location.search).get("id");
        setSelected((s) => s || o.overlays.find((x) => x.id === wanted)?.id || o.overlays.find((x) => x.kind === "GAMING_FRAME")?.id || "");
        setMedia(m.media);
        setTemplates(t.templates.filter((x) => x.hasFrame));
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoaded(true));
  }, []);

  const frameOverlays = overlays.filter((o) => o.kind === "GAMING_FRAME" || o.config.frame);
  const current = overlays.find((o) => o.id === selected);
  const frame = current?.config.frame;

  const save = useCallback((next: OverlayDTO, body: object) => {
    if (pending.current) clearTimeout(pending.current.timer);
    const run = async () => {
      pending.current = null;
      setSaving("saving");
      setError(undefined);
      try {
        const r = await api<{ overlay: OverlayDTO }>(`/api/overlays/${next.id}`, { method: "PATCH", body: { config: body } });
        setOverlays((l) => l.map((o) => (o.id === r.overlay.id ? { ...o, version: r.overlay.version } : o)));
        setSaving("saved");
      } catch (e) {
        setError((e as Error).message);
        setSaving("idle");
      }
    };
    pending.current = { timer: setTimeout(run, 300), run };
  }, []);

  async function flush() {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    await p.run();
  }

  /** Optimistic local update + debounced save → the server pushes it to every open overlay URL. */
  const setFrame = useCallback(
    (fn: (f: FrameConfig) => FrameConfig) => {
      setOverlays((list) =>
        list.map((o) => {
          if (o.id !== selected || !o.config.frame) return o;
          const next = { ...o, config: { ...o.config, frame: fn(o.config.frame) } };
          save(next, { frame: next.config.frame });
          return next;
        }),
      );
    },
    [selected, save],
  );

  function setConfigPart(part: { performance?: Partial<PerformanceConfig>; alerts?: { showDemo: boolean } }) {
    if (!current) return;
    const next: OverlayDTO = {
      ...current,
      config: {
        ...current.config,
        performance: { ...current.config.performance, ...part.performance },
        alerts: { ...current.config.alerts, ...part.alerts },
      },
    };
    setOverlays((l) => l.map((o) => (o.id === next.id ? next : o)));
    save(next, { frame: next.config.frame, performance: next.config.performance, alerts: next.config.alerts });
  }

  async function createOverlay() {
    setError(undefined);
    try {
      const r = await api<{ overlay: OverlayDTO }>("/api/overlays", { method: "POST", body: { kind: "GAMING_FRAME", name: "Gaming Animated Frame", width: 1080, height: 1920 } });
      setOverlays((l) => [...l, r.overlay]);
      setSelected(r.overlay.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function addFrameToOverlay() {
    if (!current) return;
    const next = { ...current, config: { ...current.config, frame: buildFrame("fantasy-warrior", current.width, current.height) } };
    setOverlays((l) => l.map((o) => (o.id === next.id ? next : o)));
    save(next, { frame: next.config.frame });
  }

  function applyPreset(id: string) {
    if (!current) return;
    setFrame((f) => buildFrame(id, current.width, current.height, f.game));
  }

  async function applyTemplate(id: string) {
    if (!current) return;
    await flush();
    try {
      const r = await api<{ overlay: OverlayDTO }>(`/api/overlays/${current.id}/apply`, { method: "POST", body: { source: "template", id } });
      setOverlays((l) => l.map((o) => (o.id === r.overlay.id ? r.overlay : o)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function savePreset() {
    if (!current) return;
    const name = prompt("Tên preset của bạn:", frame?.presetId ? `${FRAME_PRESETS.find((p) => p.id === frame.presetId)?.name ?? "Frame"} (của tôi)` : "Frame của tôi");
    if (!name?.trim()) return;
    await flush();
    try {
      const r = await api<{ template: TemplateRow }>("/api/templates", { method: "POST", body: { name: name.trim().slice(0, 60), overlayId: current.id } });
      setTemplates((t) => [{ ...r.template, hasFrame: true }, ...t]);
      setTab("library");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function deleteTemplate(t: TemplateRow) {
    if (!confirm(`Xoá preset "${t.name}"?`)) return;
    try {
      await api(`/api/templates/${t.id}`, { method: "DELETE" });
      setTemplates((list) => list.filter((x) => x.id !== t.id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  function reset() {
    if (!current || !frame) return;
    const name = FRAME_PRESETS.find((p) => p.id === frame.presetId)?.name;
    if (!confirm(`Khôi phục khung về ${name ? `preset ${name}` : "mặc định"}? Vị trí khung game được giữ nguyên.`)) return;
    setFrame((f) => buildFrame(f.presetId, current.width, current.height, f.game));
  }

  async function testGift(giftName: string) {
    setTesting(giftName);
    setError(undefined);
    try {
      await api("/api/simulator", { method: "POST", body: { type: "GIFT", giftName } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTesting(null);
    }
  }

  const url = current?.urlPath ? `${baseUrl}${current.urlPath}` : null;

  async function copyUrl() {
    if (!url) return;
    await navigator.clipboard.writeText(url).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  const pickArtwork = (a: ArtworkRef, settings?: ArtworkSettings) =>
    setFrame((f) => ({ ...f, artwork: a, motion: { ...f.motion, ...(settings ?? {}) } }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Gaming Animated Frame"
        subtitle="Khung dọc 1080×1920: artwork động phía trên và dưới, vùng gameplay ở giữa trong suốt hoàn toàn."
        actions={
          frameOverlays.length > 0 && (
            <div className="flex items-center gap-2">
              <Select value={selected} onChange={(e) => setSelected(e.target.value)} className="w-56" data-testid="frame-overlay-select">
                {frameOverlays.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </Select>
              <Button variant="outline" className="whitespace-nowrap" onClick={createOverlay}>
                + Khung mới
              </Button>
            </div>
          )
        }
      />
      <ErrorText>{error}</ErrorText>

      {loaded && frameOverlays.length === 0 && (
        <Card title="Chưa có Gaming Frame">
          <p className="mb-4 text-sm text-muted">Tạo một overlay Gaming Frame để có link riêng thêm vào TikTok LIVE Studio. Link này giữ nguyên khi bạn đổi artwork hay hiệu ứng.</p>
          <Button onClick={createOverlay} data-testid="create-frame">
            Tạo Gaming Frame
          </Button>
        </Card>
      )}

      {current && !frame && (
        <Card title="Overlay này chưa có khung">
          <Button onClick={addFrameToOverlay}>Thêm Gaming Frame vào overlay này</Button>
        </Card>
      )}

      {current && frame && (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(340px,440px)]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap gap-1 rounded-2xl border border-line bg-surface/60 p-1" role="tablist">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  aria-selected={tab === id}
                  data-testid={`tab-${id}`}
                  onClick={() => setTab(id)}
                  className={cx("rounded-xl px-3 py-2 text-xs font-medium transition", tab === id ? "bg-cyan/15 text-cyan" : "text-muted hover:text-text")}
                >
                  {label}
                </button>
              ))}
            </div>

            <Card>
              {tab === "library" && (
                <div className="space-y-6">
                  <div>
                    <h3 className="mb-3 text-sm font-semibold text-text">Preset khung</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="frame-presets">
                      {FRAME_PRESETS.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`frame-preset-${p.id}`}
                          onClick={() => applyPreset(p.id)}
                          className={cx("rounded-xl border p-1.5 text-left transition", frame.presetId === p.id ? "border-cyan shadow-[0_0_14px_-4px_rgb(0_229_255/0.8)]" : "border-line hover:border-cyan/40")}
                        >
                          <ArtworkThumb art={{ kind: "builtin", id: p.artwork }} className="aspect-[9/12] w-full" />
                          <p className="mt-1.5 truncate text-xs font-semibold" style={{ color: p.accent }}>
                            {p.name}
                          </p>
                          <p className="line-clamp-2 text-[10px] text-muted">{p.description}</p>
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-muted">Áp preset giữ nguyên vị trí khung game bạn đã căn chỉnh.</p>
                  </div>
                  <div>
                    <h3 className="mb-2 text-sm font-semibold text-text">Preset của bạn</h3>
                    {templates.length === 0 ? (
                      <p className="text-xs text-muted">Chưa có. Chỉnh khung theo ý rồi bấm “Save Preset”.</p>
                    ) : (
                      <ul className="space-y-1.5" data-testid="my-presets">
                        {templates.map((t) => (
                          <li key={t.id} className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm">
                            <span className="truncate">{t.name}</span>
                            <Button variant="outline" className="ml-auto px-3 py-1 text-xs" onClick={() => applyTemplate(t.id)}>
                              Áp dụng
                            </Button>
                            <Button variant="danger" className="px-3 py-1 text-xs" onClick={() => deleteTemplate(t)}>
                              Xoá
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <ArtworkLibrary
                    current={frame.artwork}
                    bottom={frame.bottomArtwork}
                    motion={frame.motion}
                    onPick={pickArtwork}
                    onPickBottom={(a) => setFrame((f) => ({ ...f, bottomArtwork: a }))}
                    media={media}
                    setMedia={setMedia}
                  />
                </div>
              )}
              {tab === "top" && <TopSection frame={frame} set={setFrame} />}
              {tab === "bottom" && <BottomSection frame={frame} set={setFrame} media={media} />}
              {tab === "game" && <GameSection frame={frame} set={setFrame} width={current.width} height={current.height} />}
              {tab === "animation" && <AnimationSection frame={frame} set={setFrame} perf={current.config.performance} setPerf={(p) => setConfigPart({ performance: p })} />}
              {tab === "particle" && <ParticleSection frame={frame} set={setFrame} />}
              {tab === "gift" && (
                <div className="space-y-4">
                  <p className="text-sm text-muted">
                    Khung phản ứng khi có quà thật từ nguồn sự kiện đã kết nối. Hiệu ứng tự tắt sau vài giây và không bao giờ che vùng gameplay.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Toggle checked={frame.gift.enabled} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, enabled: v } }))} label="Bật phản ứng quà" />
                    <Toggle checked={frame.gift.rose} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, rose: v } }))} label="Rose → hoa hồng bay + tăng hạt" />
                    <Toggle checked={frame.gift.special} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, special: v } }))} label="Quà đặc biệt → sáng artwork, chớp sáng, sóng năng lượng" />
                    <Toggle checked={frame.gift.legendary} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, legendary: v } }))} label="Legendary → ánh sáng toàn khung + âm thanh" />
                    <Toggle checked={frame.gift.sound} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, sound: v } }))} label="Âm thanh hiệu ứng" />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <Slider label="Âm lượng" value={frame.gift.volume} min={0} max={1} step={0.05} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, volume: v } }))} format={(v) => `${Math.round(v * 100)}%`} />
                    <Slider label="Đặc biệt từ (xu)" value={frame.gift.specialMin} min={2} max={2000} step={1} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, specialMin: v } }))} />
                    <Slider label="Legendary từ (xu)" value={frame.gift.legendaryMin} min={100} max={20000} step={50} onChange={(v) => setFrame((f) => ({ ...f, gift: { ...f.gift, legendaryMin: v } }))} />
                  </div>
                  <div className="rounded-xl border border-amber/40 bg-amber/5 p-4">
                    <div className="mb-3 flex items-center gap-2">
                      <StatusBadge tone="demo">DEMO</StatusBadge>
                      <span className="text-sm text-text">Thử phản ứng bằng quà giả lập (không tính vào thống kê thật)</span>
                    </div>
                    <Toggle checked={current.config.alerts.showDemo} onChange={(v) => setConfigPart({ alerts: { showDemo: v } })} label="Overlay hiển thị sự kiện DEMO" />
                    <div className="mt-3 flex flex-wrap gap-2">
                      {[
                        ["Rose", "Thử Rose"],
                        ["Diamond", "Thử quà đặc biệt (Diamond 99)"],
                        ["Galaxy", "Thử Legendary (Galaxy 1000)"],
                      ].map(([g, label]) => (
                        <Button key={g} variant="outline" busy={testing === g} onClick={() => testGift(g)} data-testid={`test-gift-${g}`}>
                          {label}
                        </Button>
                      ))}
                    </div>
                    {!current.config.alerts.showDemo && <p className="mt-2 text-xs text-amber">Đang tắt hiển thị DEMO nên overlay sẽ không phản ứng với quà thử.</p>}
                  </div>
                  <p className="text-xs text-muted">Ăn mừng khi đạt Gift Goal: chưa có – cần module Goals (Milestone 3).</p>
                </div>
              )}
              {tab === "audio" && (
                <div className="space-y-4">
                  <p className="text-sm text-muted">
                    Khung có thể nháy theo âm thanh <b className="text-text">thật</b> (micro hoặc dây âm thanh ảo) qua Web Audio. Không có âm thanh hoặc không được cấp quyền thì khung đứng yên – không giả lập.
                  </p>
                  <Toggle checked={frame.audio.enabled} onChange={(v) => setFrame((f) => ({ ...f, audio: { ...f.audio, enabled: v } }))} label="Bật Audio Reaction trên overlay" />
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Slider label="Độ nhạy" value={frame.audio.sensitivity} min={0.2} max={3} step={0.05} onChange={(v) => setFrame((f) => ({ ...f, audio: { ...f.audio, sensitivity: v } }))} format={(v) => `${v.toFixed(2)}x`} />
                    <div className="space-y-2">
                      <Toggle checked={frame.audio.particles} onChange={(v) => setFrame((f) => ({ ...f, audio: { ...f.audio, particles: v } }))} label="Hạt tăng tốc theo nhạc" />
                      <Toggle checked={frame.audio.glow} onChange={(v) => setFrame((f) => ({ ...f, audio: { ...f.audio, glow: v } }))} label="Thanh năng lượng sáng theo nhạc" />
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3">
                    <Button variant="outline" disabled={!frame.audio.enabled} onClick={() => setAudioTest((v) => !v)} data-testid="audio-test">
                      {audioTest ? "Dừng thử micro" : "Thử với micro trên máy này"}
                    </Button>
                    <StatusBadge tone={audio === "active" ? "ok" : audio === "denied" || audio === "unsupported" ? "error" : "off"}>{AUDIO_LABEL[audio]}</StatusBadge>
                  </div>
                  <p className="text-xs text-muted">
                    Lưu ý: nguồn Link trong TikTok LIVE Studio có thể không cho trang web dùng micro. Khi đó overlay báo “bị từ chối” và chỉ phản ứng với quà. Trong OBS có thể bật quyền này.
                  </p>
                </div>
              )}
              {tab === "export" && (
                <div className="space-y-4 text-sm">
                  <div>
                    <p className="mb-1 text-xs uppercase tracking-wider text-muted">Link overlay (HTTPS, có token riêng)</p>
                    {url ? (
                      <div className="flex gap-2">
                        <code className="min-w-0 flex-1 truncate rounded-lg border border-line bg-bg px-3 py-2 text-xs" data-testid="frame-url">
                          {url}
                        </code>
                        <Button onClick={copyUrl}>{copied ? "Đã copy ✓" : "Copy"}</Button>
                        <a href={url} target="_blank" rel="noreferrer" className="rounded-xl border border-line px-3 py-2 text-xs text-muted hover:text-text">
                          Mở
                        </a>
                      </div>
                    ) : (
                      <p className="text-amber">Link đã bị thu hồi. Tạo link mới ở trang Overlay Studio.</p>
                    )}
                  </div>
                  <ol className="list-decimal space-y-1.5 pl-5 text-muted">
                    <li>Mở TikTok LIVE Studio, chọn bố cục dọc (Portrait).</li>
                    <li>
                      Lớp dưới: thêm nguồn <b className="text-text">Game / Chụp cửa sổ / Chụp màn hình</b> như bình thường.
                    </li>
                    <li>
                      Lớp trên cùng: <b className="text-text">Thêm nguồn → Liên kết (Link)</b>, dán link ở trên, kích thước 1080 × 1920, kéo phủ toàn khung.
                    </li>
                    <li>
                      Bật “khung hướng dẫn” ở tab Gameplay Area, kéo nguồn game cho khớp khung xanh lá, rồi tắt hướng dẫn.
                    </li>
                    <li>Webcam / widget khác (nếu có) đặt trên lớp game, trong phần artwork trên hoặc dưới.</li>
                  </ol>
                  <p className="text-xs text-muted">
                    Đổi artwork, preset, hiệu ứng ở đây sẽ cập nhật ngay trên LIVE mà không cần dán lại link. Quản lý / thu hồi link tại{" "}
                    <Link href="/dashboard/overlays" className="text-cyan hover:underline">
                      Overlay Studio
                    </Link>
                    .
                  </p>
                </div>
              )}
            </Card>
          </div>

          <div className="space-y-3 xl:sticky xl:top-4 xl:self-start">
            <Card
              title="Preview"
              actions={
                <span className="text-xs text-muted" data-testid="frame-save-state">
                  {saving === "saving" ? "Đang lưu…" : saving === "saved" ? "Đã lưu · overlay đã cập nhật" : ""}
                </span>
              }
            >
              <div className="mb-3 flex flex-wrap gap-1.5">
                <Button variant={editing ? "outline" : "primary"} className="px-3 py-1.5 text-xs" onClick={() => setEditing((v) => !v)} data-testid="btn-preview">
                  {editing ? "Preview" : "Chỉnh sửa"}
                </Button>
                <Button
                  variant="outline"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => {
                    setPaused(false);
                    setReplay((n) => n + 1);
                  }}
                  data-testid="btn-play"
                >
                  ▶ Play Animation
                </Button>
                <Button variant="outline" className="px-3 py-1.5 text-xs" disabled={paused} onClick={() => setPaused(true)} data-testid="btn-pause">
                  ❚❚ Pause
                </Button>
                <Button variant="ghost" className="px-3 py-1.5 text-xs" onClick={reset} data-testid="btn-reset">
                  Reset
                </Button>
                <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={savePreset} data-testid="btn-save-preset">
                  Save Preset
                </Button>
                <Button className="px-3 py-1.5 text-xs" disabled={!url} onClick={copyUrl} data-testid="btn-copy-url">
                  {copied ? "Đã copy ✓" : "Copy Overlay URL"}
                </Button>
              </div>
              <FramePreview
                config={current.config}
                width={current.width}
                height={current.height}
                editing={editing}
                paused={paused}
                replay={replay}
                showSampleGame={sampleGame}
                audioTest={audioTest && frame.audio.enabled}
                onGame={(g: GameArea) => setFrame((f) => ({ ...f, game: g }))}
              />
              <div className="mt-2 flex justify-center">
                <Toggle checked={sampleGame} onChange={setSampleGame} label="Hiện game mẫu trong xem trước" />
              </div>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
