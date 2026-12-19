"use client";

import type { ReactNode } from "react";
import { PERFORMANCE_MODES, type PerformanceConfig, type PerformanceMode } from "@/lib/overlay/config";
import { FONTS, type FontName } from "@/lib/overlay/elements";
import {
  ASPECT_RATIO,
  GAME_ASPECTS,
  MAGIC_IDS,
  MAGIC_LABEL,
  MAX_MAGIC_PER_AREA,
  MOTION_LABEL,
  MOTION_TYPES,
  PARTICLE_LABEL,
  PARTICLE_TYPES,
  clampGame,
  frameAreas,
  type FrameConfig,
  type FrameText,
  type GameArea,
  type GameAspect,
  type MagicId,
} from "@/lib/overlay/frame";
import { ColorField, Slider } from "@/components/dashboard/EffectControls";
import { Button, Field, Input, Select, Toggle, cx } from "@/components/dashboard/ui";
import type { MediaDTO } from "./ArtworkLibrary";

export type SetFrame = (fn: (f: FrameConfig) => FrameConfig) => void;

const pct = (v: number) => `${Math.round(v * 100)}%`;
const x2 = (v: number) => `${v.toFixed(2)}x`;
const px = (v: number) => `${Math.round(v)} px`;

function Group({ title, children, hint }: { title: string; children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-line/70 bg-bg/30 p-4">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-cyan">{title}</h4>
      {hint && <p className="-mt-1 text-xs text-muted">{hint}</p>}
      {children}
    </div>
  );
}

function TextItem({ label, item, onChange }: { label: string; item: FrameText; onChange: (t: FrameText) => void }) {
  return (
    <div className="space-y-2 rounded-lg border border-line/50 p-3">
      <Toggle checked={item.enabled} onChange={(v) => onChange({ ...item, enabled: v })} label={label} />
      {item.enabled && (
        <div className="grid gap-2 sm:grid-cols-[1fr_120px]">
          <Input value={item.text} maxLength={60} placeholder="Nhập chữ…" onChange={(e) => onChange({ ...item, text: e.target.value })} />
          <ColorField label="Màu" value={item.color} onChange={(c) => onChange({ ...item, color: c })} />
          <div className="sm:col-span-2">
            <Slider label="Cỡ chữ" value={item.size} min={12} max={220} step={1} onChange={(v) => onChange({ ...item, size: v })} format={px} />
          </div>
        </div>
      )}
    </div>
  );
}

function MagicPicker({ value, onChange }: { value: MagicId[]; onChange: (v: MagicId[]) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {MAGIC_IDS.map((id) => {
        const on = value.includes(id);
        const full = !on && value.length >= MAX_MAGIC_PER_AREA;
        return (
          <button
            key={id}
            type="button"
            disabled={full}
            onClick={() => onChange(on ? value.filter((v) => v !== id) : [...value, id])}
            className={cx(
              "rounded-full border px-3 py-1 text-xs transition disabled:opacity-40",
              on ? "border-purple/70 bg-purple/15 text-text" : "border-line text-muted hover:text-text",
            )}
          >
            {on ? "✓ " : ""}
            {MAGIC_LABEL[id]}
          </button>
        );
      })}
    </div>
  );
}

function FontPick({ value, onChange }: { value: FontName; onChange: (f: FontName) => void }) {
  return (
    <Field label="Font chữ">
      <Select value={value} onChange={(e) => onChange(e.target.value as FontName)}>
        {FONTS.map((f) => (
          <option key={f}>{f}</option>
        ))}
      </Select>
    </Field>
  );
}

// ───────────────────────────── Top / Bottom ─────────────────────────────

export function TopSection({ frame, set }: { frame: FrameConfig; set: SetFrame }) {
  const t = frame.top;
  const up = (p: Partial<FrameConfig["top"]>) => set((f) => ({ ...f, top: { ...f.top, ...p } }));
  return (
    <div className="space-y-4">
      <Group title="Hiệu ứng phần trên">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Toggle checked={t.particles} onChange={(v) => up({ particles: v })} label="Hạt (particles)" />
          <Toggle checked={t.lightSweep} onChange={(v) => up({ lightSweep: v })} label="Ánh sáng quét" />
        </div>
        <Field label={`Phép thuật (tối đa ${MAX_MAGIC_PER_AREA})`}>
          <MagicPicker value={t.magic} onChange={(v) => up({ magic: v })} />
        </Field>
      </Group>
      <Group title="Chữ phần trên" hint="Bật mục nào thì mục đó hiện – không nên bật quá nhiều cùng lúc.">
        <TextItem label="Tên game" item={t.gameName} onChange={(v) => up({ gameName: v })} />
        <TextItem label="Tên streamer" item={t.streamerName} onChange={(v) => up({ streamerName: v })} />
        <TextItem label="Chữ tuỳ chỉnh" item={t.customText} onChange={(v) => up({ customText: v })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <FontPick value={t.font} onChange={(v) => up({ font: v })} />
          <ColorField label="Màu phát sáng" value={t.glowColor} onChange={(v) => up({ glowColor: v })} />
          <Slider label="Vị trí ngang" value={t.textX} min={0} max={1} step={0.01} onChange={(v) => up({ textX: v })} format={pct} />
          <Slider label="Vị trí dọc" value={t.textY} min={0} max={1} step={0.01} onChange={(v) => up({ textY: v })} format={pct} />
        </div>
      </Group>
    </div>
  );
}

export function BottomSection({ frame, set, media }: { frame: FrameConfig; set: SetFrame; media: MediaDTO[] }) {
  const b = frame.bottom;
  const up = (p: Partial<FrameConfig["bottom"]>) => set((f) => ({ ...f, bottom: { ...f.bottom, ...p } }));
  return (
    <div className="space-y-4">
      <Group title="Hiệu ứng phần dưới">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Toggle checked={b.energy} onChange={(v) => up({ energy: v })} label="Thanh năng lượng" />
          <Toggle checked={b.particles} onChange={(v) => up({ particles: v })} label="Hạt (particles)" />
          <Toggle checked={b.lightSweep} onChange={(v) => up({ lightSweep: v })} label="Ánh sáng quét" />
        </div>
        <Field label={`Phép thuật (tối đa ${MAX_MAGIC_PER_AREA})`}>
          <MagicPicker value={b.magic} onChange={(v) => up({ magic: v })} />
        </Field>
      </Group>
      <Group title="Chữ & logo">
        <TextItem label="Tên streamer" item={b.streamerName} onChange={(v) => up({ streamerName: v })} />
        <div className="grid gap-3 sm:grid-cols-2">
          <FontPick value={b.font} onChange={(v) => up({ font: v })} />
          <ColorField label="Màu phát sáng" value={b.glowColor} onChange={(v) => up({ glowColor: v })} />
          <Slider label="Vị trí ngang" value={b.textX} min={0} max={1} step={0.01} onChange={(v) => up({ textX: v })} format={pct} />
          <Slider label="Vị trí dọc" value={b.textY} min={0} max={1} step={0.01} onChange={(v) => up({ textY: v })} format={pct} />
        </div>
        <div className="space-y-2 rounded-lg border border-line/50 p-3">
          <Toggle checked={b.logo.enabled} onChange={(v) => up({ logo: { ...b.logo, enabled: v } })} label="Logo" />
          {b.logo.enabled &&
            (media.length ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Ảnh logo (từ thư viện)">
                  <Select value={b.logo.mediaId ?? ""} onChange={(e) => up({ logo: { ...b.logo, mediaId: e.target.value || null } })}>
                    <option value="">— Chọn ảnh —</option>
                    {media.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Slider label="Kích thước" value={b.logo.size} min={40} max={600} step={2} onChange={(v) => up({ logo: { ...b.logo, size: v } })} format={px} />
              </div>
            ) : (
              <p className="text-xs text-muted">Tải logo (PNG nền trong suốt) lên ở tab Artwork Library trước.</p>
            ))}
        </div>
      </Group>
      <Group title="Widget phần dưới">
        <Toggle checked={b.visualizer} onChange={(v) => up({ visualizer: v })} label="Music Visualizer (cột sóng nhạc)" />
        <p className="text-xs text-muted">Chỉ hiện khi Audio Reaction đang nhận âm thanh thật – không có âm thanh thì không vẽ sóng giả.</p>
        <ul className="space-y-1 text-xs text-muted" data-testid="bottom-not-implemented">
          <li>• Gift Goal – chưa có (thuộc Milestone 3: Goals & Leaderboard)</li>
          <li>• Follow Goal – chưa có (Milestone 3)</li>
          <li>• Top Gifters – chưa có (Milestone 3)</li>
        </ul>
      </Group>
    </div>
  );
}

// ───────────────────────────── Gameplay area ─────────────────────────────

export function GameSection({ frame, set, width, height }: { frame: FrameConfig; set: SetFrame; width: number; height: number }) {
  const g = frame.game;
  const areas = frameAreas(frame, width, height);
  const setGame = (p: Partial<GameArea>) => set((f) => ({ ...f, game: clampGame({ ...f.game, ...p }, width, height) }));
  const border = (p: Partial<GameArea["border"]>) => set((f) => ({ ...f, game: { ...f.game, border: { ...f.game.border, ...p } } }));
  return (
    <div className="space-y-4">
      <Group title="Tỉ lệ & kích thước" hint="Kéo khung xanh trên bản xem trước để di chuyển, kéo góc để đổi kích thước. Khung luôn được giữ trong màn hình.">
        <div className="flex flex-wrap gap-1.5" data-testid="aspect-buttons">
          {GAME_ASPECTS.map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setGame({ aspect: a as GameAspect, ...(a !== "custom" ? { h: g.w / ASPECT_RATIO[a as Exclude<GameAspect, "custom">] } : {}) })}
              className={cx("rounded-lg border px-3 py-1.5 text-xs", g.aspect === a ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text")}
            >
              {a === "custom" ? "Tuỳ chỉnh" : a}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Rộng" value={g.w} min={40} max={width} step={1} onChange={(v) => setGame({ w: v })} format={px} />
          <Slider label="Cao" value={g.h} min={40} max={height} step={1} onChange={(v) => setGame({ h: v, aspect: "custom" })} format={px} />
          <Slider label="Vị trí X" value={g.x} min={0} max={Math.max(0, width - g.w)} step={1} onChange={(v) => setGame({ x: v })} format={px} />
          <Slider label="Vị trí Y" value={g.y} min={0} max={Math.max(0, height - g.h)} step={1} onChange={(v) => setGame({ y: v })} format={px} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => setGame({ x: (width - g.w) / 2 })}>
            Căn giữa ngang
          </Button>
          <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => setGame({ y: (height - g.h) / 2 })}>
            Căn giữa dọc
          </Button>
          <Button variant="outline" className="px-3 py-1.5 text-xs" onClick={() => setGame({ x: 0, w: width, ...(g.aspect !== "custom" ? { h: width / ASPECT_RATIO[g.aspect] } : {}) })}>
            Rộng bằng màn hình
          </Button>
        </div>
      </Group>
      <Group title="Chiều cao artwork trên / dưới">
        <Toggle
          checked={frame.areas.link}
          onChange={(v) => set((f) => ({ ...f, areas: { link: v, top: areas.top.h, bottom: areas.bottom.h } }))}
          label="Artwork phủ kín tới mép khung game (khuyên dùng)"
        />
        {!frame.areas.link && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Artwork trên" value={areas.top.h} min={0} max={g.y} step={1} onChange={(v) => set((f) => ({ ...f, areas: { ...f.areas, top: v } }))} format={px} />
            <Slider
              label="Artwork dưới"
              value={areas.bottom.h}
              min={0}
              max={height - g.y - g.h}
              step={1}
              onChange={(v) => set((f) => ({ ...f, areas: { ...f.areas, bottom: v } }))}
              format={px}
            />
          </div>
        )}
        <p className="text-xs text-muted">
          Hiện tại: trên {areas.top.h}px · game {areas.game.h}px · dưới {areas.bottom.h}px
        </p>
      </Group>
      <Group title="Viền neon quanh khung game" hint="Viền nằm bên ngoài mép khung game nên không che hình game.">
        <Toggle checked={g.border.enabled} onChange={(v) => border({ enabled: v })} label="Hiện viền" />
        {g.border.enabled && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Slider label="Độ dày viền" value={g.border.width} min={1} max={24} step={1} onChange={(v) => border({ width: v })} format={px} />
            <Slider label="Độ phát sáng" value={g.border.glow} min={0} max={60} step={1} onChange={(v) => border({ glow: v })} format={px} />
            <ColorField label="Màu 1" value={g.border.color} onChange={(v) => border({ color: v })} />
            <ColorField label="Màu 2" value={g.border.color2} onChange={(v) => border({ color2: v })} />
          </div>
        )}
      </Group>
      <Group title="Căn chỉnh với LIVE Studio">
        <Toggle checked={frame.guide} onChange={(v) => set((f) => ({ ...f, guide: v }))} label="Hiện khung hướng dẫn trên overlay (tạm thời)" />
        <p className="text-xs text-muted">
          Bật lên, rồi trong LIVE Studio kéo nguồn game cho khớp đúng khung xanh lá. Căn xong nhớ tắt – khung hướng dẫn hiện cả trên stream.
        </p>
      </Group>
    </div>
  );
}

// ───────────────────────────── Animation / performance ─────────────────────────────

const MODE_LABEL: Record<PerformanceMode, string> = {
  quality: "Quality – đẹp nhất",
  balanced: "Cân bằng (khuyên dùng)",
  "low-power": "Máy yếu – 30 FPS, ít hạt",
};

export function AnimationSection({
  frame,
  set,
  perf,
  setPerf,
}: {
  frame: FrameConfig;
  set: SetFrame;
  perf: PerformanceConfig;
  setPerf: (p: Partial<PerformanceConfig>) => void;
}) {
  const m = frame.motion;
  const up = (p: Partial<FrameConfig["motion"]>) => set((f) => ({ ...f, motion: { ...f.motion, ...p } }));
  const mg = (p: Partial<FrameConfig["magic"]>) => set((f) => ({ ...f, magic: { ...f.magic, ...p } }));
  return (
    <div className="space-y-4">
      <Group title="Chuyển động artwork" hint="Chỉ phóng to/thu nhỏ đều và dịch chuyển – không kéo giãn, không méo mặt/nhân vật.">
        <div className="flex flex-wrap gap-1.5">
          {MOTION_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => up({ type: t })}
              className={cx("rounded-lg border px-3 py-1.5 text-xs", m.type === t ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text")}
            >
              {MOTION_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Tốc độ" value={m.speed} min={0.1} max={3} step={0.05} onChange={(v) => up({ speed: v })} format={x2} />
          <Slider label="Biên độ" value={m.amount} min={0} max={1} step={0.01} onChange={(v) => up({ amount: v })} format={pct} />
          <Slider label="Điểm lấy nét dọc" value={m.focusY} min={0} max={1} step={0.01} onChange={(v) => up({ focusY: v })} format={pct} />
          <Slider label="Độ sáng" value={m.brightness} min={0.3} max={1.6} step={0.01} onChange={(v) => up({ brightness: v })} format={pct} />
          <Slider label="Độ bão hoà màu" value={m.saturation} min={0} max={2} step={0.01} onChange={(v) => up({ saturation: v })} format={pct} />
          <ColorField label="Màu ánh sáng quét" value={m.sweepColor} onChange={(v) => up({ sweepColor: v })} />
        </div>
      </Group>
      <Group title="Màu phép thuật">
        <div className="grid gap-3 sm:grid-cols-2">
          <ColorField label="Màu chính" value={frame.magic.color} onChange={(v) => mg({ color: v })} />
          <ColorField label="Màu phụ" value={frame.magic.color2} onChange={(v) => mg({ color2: v })} />
          <Slider label="Cường độ" value={frame.magic.intensity} min={0.2} max={2} step={0.05} onChange={(v) => mg({ intensity: v })} format={x2} />
        </div>
      </Group>
      <Group title="Hiệu suất">
        <Field label="Chế độ">
          <Select value={perf.mode} onChange={(e) => setPerf({ mode: e.target.value as PerformanceMode })}>
            {PERFORMANCE_MODES.map((md) => (
              <option key={md} value={md}>
                {MODE_LABEL[md]}
              </option>
            ))}
          </Select>
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {[30, 60].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setPerf({ fpsLimit: f })}
              className={cx("rounded-lg border px-3 py-1.5 text-xs", perf.fpsLimit === f ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text")}
            >
              {f} FPS
            </button>
          ))}
        </div>
        <Toggle checked={perf.autoReduce} onChange={(v) => setPerf({ autoReduce: v })} label="Tự giảm hiệu ứng khi máy bị chậm" />
        <Toggle checked={perf.reducedMotion} onChange={(v) => setPerf({ reducedMotion: v })} label="Giảm chuyển động (ảnh tĩnh)" />
      </Group>
    </div>
  );
}

export function ParticleSection({ frame, set }: { frame: FrameConfig; set: SetFrame }) {
  const p = frame.particles;
  const up = (q: Partial<FrameConfig["particles"]>) => set((f) => ({ ...f, particles: { ...f.particles, ...q } }));
  return (
    <div className="space-y-4">
      <Group title="Loại hạt">
        <div className="flex flex-wrap gap-1.5">
          {PARTICLE_TYPES.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => up({ type: t, ...(t === "snow" ? { direction: 100 } : t === "embers" || t === "sparks" ? { direction: 270 } : {}) })}
              className={cx("rounded-lg border px-3 py-1.5 text-xs", p.type === t ? "border-cyan/60 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text")}
            >
              {PARTICLE_LABEL[t]}
            </button>
          ))}
        </div>
      </Group>
      <Group title="Tuỳ chỉnh" hint="Số lượng tối đa 300; chế độ hiệu suất và máy chậm sẽ tự giảm bớt.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Slider label="Số lượng" value={p.count} min={0} max={300} step={1} onChange={(v) => up({ count: v })} />
          <Slider label="Tốc độ" value={p.speed} min={0.1} max={3} step={0.05} onChange={(v) => up({ speed: v })} format={x2} />
          <Slider label="Kích thước" value={p.size} min={0.25} max={4} step={0.05} onChange={(v) => up({ size: v })} format={x2} />
          <Slider label="Độ trong suốt" value={p.opacity} min={0} max={1} step={0.01} onChange={(v) => up({ opacity: v })} format={pct} />
          <Slider label="Hướng bay" value={p.direction} min={0} max={360} step={1} onChange={(v) => up({ direction: v })} format={(v) => `${v}°`} />
          <div />
          <ColorField label="Màu 1" value={p.color} onChange={(v) => up({ color: v })} />
          <ColorField label="Màu 2" value={p.color2} onChange={(v) => up({ color2: v })} />
        </div>
      </Group>
    </div>
  );
}
