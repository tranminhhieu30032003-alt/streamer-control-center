"use client";

import { EFFECTS, EFFECT_IDS, type EffectId, type EffectLayer } from "@/lib/overlay/effects";
import { Field, Input, Select, Toggle, cx } from "./ui";

/** Slider with label + value, used by every effect / property editor. */
export function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
}) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-[11px] uppercase tracking-wider text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-text">{format ? format(value) : value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-cyan" />
    </label>
  );
}

export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <Input type="color" value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-9 w-12! shrink-0 p-1" />
        <Input
          value={value}
          maxLength={7}
          onChange={(e) => /^#[0-9a-fA-F]{6}$/.test(e.target.value) && onChange(e.target.value.toUpperCase())}
          className="min-w-0 font-mono text-xs"
        />
      </div>
    </Field>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;
const x = (v: number) => `${v.toFixed(2)}x`;

/** Full editor for one effect layer: Speed, Intensity, Density, Brightness, Color, Opacity, Direction, Blur, Particle Size. */
export function EffectLayerControls({ layer, onChange, allowTypeChange = true }: { layer: EffectLayer; onChange: (l: EffectLayer) => void; allowTypeChange?: boolean }) {
  const set = (patch: Partial<EffectLayer>) => onChange({ ...layer, ...patch });
  const info = EFFECTS[layer.effect];
  return (
    <div className="space-y-3">
      {allowTypeChange && (
        <Field label="Hiệu ứng" hint={info.description}>
          <Select value={layer.effect} onChange={(e) => set({ effect: e.target.value as EffectId })}>
            {EFFECT_IDS.map((id) => (
              <option key={id} value={id}>
                {EFFECTS[id].label} {EFFECTS[id].engine === "webgl" ? "(WebGL)" : ""}
              </option>
            ))}
          </Select>
        </Field>
      )}
      <Toggle checked={layer.enabled} onChange={(v) => set({ enabled: v })} label="Bật lớp này" />
      <div className="grid grid-cols-2 gap-3">
        <ColorField label="Màu chính" value={layer.color} onChange={(v) => set({ color: v })} />
        <ColorField label="Màu phụ" value={layer.color2} onChange={(v) => set({ color2: v })} />
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Slider label="Speed" value={layer.speed} min={0.1} max={3} step={0.05} onChange={(v) => set({ speed: v })} format={x} />
        <Slider label="Intensity" value={layer.intensity} min={0} max={2} step={0.05} onChange={(v) => set({ intensity: v })} format={pct} />
        <Slider label="Density" value={layer.density} min={0.1} max={2} step={0.05} onChange={(v) => set({ density: v })} format={pct} />
        <Slider label="Brightness" value={layer.brightness} min={0.2} max={2} step={0.05} onChange={(v) => set({ brightness: v })} format={pct} />
        <Slider label="Opacity" value={layer.opacity} min={0} max={1} step={0.05} onChange={(v) => set({ opacity: v })} format={pct} />
        <Slider label="Direction" value={layer.direction} min={0} max={360} step={5} onChange={(v) => set({ direction: v })} format={(v) => `${v}°`} />
        <Slider label="Blur" value={layer.blur} min={0} max={20} step={0.5} onChange={(v) => set({ blur: v })} format={(v) => `${v}px`} />
        <Slider label="Particle Size" value={layer.particleSize} min={0.25} max={4} step={0.05} onChange={(v) => set({ particleSize: v })} format={x} />
      </div>
    </div>
  );
}

export function EffectPicker({ onPick, disabled }: { onPick: (id: EffectId) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {EFFECT_IDS.map((id) => (
        <button
          key={id}
          disabled={disabled}
          onClick={() => onPick(id)}
          className={cx(
            "rounded-xl border border-line px-3 py-2 text-left text-xs transition hover:border-cyan/50 hover:text-cyan disabled:cursor-not-allowed disabled:opacity-40",
          )}
          title={EFFECTS[id].description}
        >
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: `linear-gradient(90deg, ${EFFECTS[id].color}, ${EFFECTS[id].color2})` }} />
          {EFFECTS[id].label}
        </button>
      ))}
    </div>
  );
}
