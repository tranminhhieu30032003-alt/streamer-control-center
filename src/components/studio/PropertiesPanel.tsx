"use client";

import { useState, type ReactNode } from "react";
import { ENTER_ANIMATIONS, ENTER_LABEL, LOOP_ANIMATIONS, LOOP_LABEL, type EnterAnimation, type LoopAnimation } from "@/lib/overlay/animations";
import { ELEMENT_LABEL, FONTS, WEBCAM_STYLES, type ElementOf, type FontName, type OverlayElement } from "@/lib/overlay/elements";
import { ColorField, EffectLayerControls, Slider } from "@/components/dashboard/EffectControls";
import { Button, Field, Input, Select, Toggle } from "@/components/dashboard/ui";

type Change = (el: OverlayElement, coalesce?: string) => void;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-line pt-3">
      <h3 className="mb-2.5 font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{title}</h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/** Numeric input that commits valid numbers only (keeps typing state locally). */
function Num({ label, value, onChange, min, max, step = 1 }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number }) {
  const [text, setText] = useState(String(Math.round(value * 100) / 100));
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    // Sync with outside changes (drag on canvas, undo) – derived state, no effect needed.
    setPrev(value);
    setText(String(Math.round(value * 100) / 100));
  }
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-wider text-muted">{label}</span>
      <input
        type="number"
        value={text}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          setText(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value !== "" && Number.isFinite(v) && (min === undefined || v >= min) && (max === undefined || v <= max)) onChange(v);
        }}
        className="w-full rounded-lg border border-line bg-bg/60 px-2 py-1.5 text-xs tabular-nums text-text outline-none focus:border-cyan/60"
      />
    </label>
  );
}

function UrlField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const [text, setText] = useState(value);
  const [bad, setBad] = useState(false);
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    setText(value);
  }
  return (
    <Field label={label} hint={bad ? "Chỉ chấp nhận URL http(s) hợp lệ" : "Dán URL ảnh/video công khai (Upload thư viện media: Milestone 4)"}>
      <Input
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          let ok = false;
          try {
            ok = /^https?:$/.test(new URL(e.target.value).protocol);
          } catch {
            ok = false;
          }
          setBad(!ok);
          if (ok) onChange(e.target.value.trim());
        }}
        className="font-mono text-xs"
      />
    </Field>
  );
}

export function PropertiesPanel({
  el,
  onChange,
  onDelete,
  onDuplicate,
  onArrange,
  onPlayAnim,
}: {
  el: OverlayElement;
  onChange: Change;
  onDelete: () => void;
  onDuplicate: () => void;
  onArrange: (where: "front" | "back" | "up" | "down") => void;
  onPlayAnim: () => void;
}) {
  const set = (patch: Partial<OverlayElement>, key: string) => onChange({ ...el, ...patch } as OverlayElement, `${el.id}:${key}`);
  const setProps = (patch: Record<string, unknown>, key: string) => onChange({ ...el, props: { ...el.props, ...patch } } as OverlayElement, `${el.id}:p:${key}`);

  return (
    <div className="space-y-3 text-sm" data-testid="properties">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full border border-cyan/30 bg-cyan/10 px-2.5 py-0.5 text-[11px] font-semibold text-cyan">{ELEMENT_LABEL[el.type]}</span>
        <div className="flex gap-1">
          <Button variant="ghost" className="px-2 py-1 text-xs" onClick={onDuplicate} title="Nhân bản (Ctrl+D)">
            Nhân bản
          </Button>
          <Button variant="danger" className="px-2 py-1 text-xs" onClick={onDelete} title="Xóa (Delete)">
            Xóa
          </Button>
        </div>
      </div>
      <Field label="Tên">
        <Input value={el.name} maxLength={40} onChange={(e) => e.target.value.trim() && set({ name: e.target.value }, "name")} />
      </Field>

      <Section title="Vị trí & kích thước">
        <div className="grid grid-cols-2 gap-2">
          <Num label="X" value={el.x} min={-8192} max={8192} onChange={(v) => set({ x: Math.round(v) }, "x")} />
          <Num label="Y" value={el.y} min={-8192} max={8192} onChange={(v) => set({ y: Math.round(v) }, "y")} />
          <Num label="Rộng" value={el.w} min={8} max={8192} onChange={(v) => set({ w: Math.round(v) }, "w")} />
          <Num label="Cao" value={el.h} min={8} max={8192} onChange={(v) => set({ h: Math.round(v) }, "h")} />
          <Num label="Xoay (°)" value={el.rotation} min={-360} max={360} step={0.5} onChange={(v) => set({ rotation: v }, "rot")} />
        </div>
        <Slider label="Độ trong suốt" value={el.opacity} min={0} max={1} step={0.01} onChange={(v) => set({ opacity: v }, "opacity")} format={(v) => `${Math.round(v * 100)}%`} />
        <div className="flex flex-wrap gap-4">
          <Toggle checked={el.visible} onChange={(v) => set({ visible: v }, "visible")} label="Hiện" />
          <Toggle checked={el.locked} onChange={(v) => set({ locked: v }, "locked")} label="Khóa vị trí" />
        </div>
        <div className="grid grid-cols-4 gap-1">
          {(
            [
              ["front", "Trên cùng"],
              ["up", "Lên"],
              ["down", "Xuống"],
              ["back", "Dưới cùng"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} onClick={() => onArrange(k)} className="rounded-lg border border-line px-1 py-1 text-[11px] text-muted hover:border-cyan/40 hover:text-cyan">
              {label}
            </button>
          ))}
        </div>
      </Section>

      <TypeProps el={el} setProps={setProps} onChange={onChange} />

      <Section title="Animation">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Xuất hiện">
            <Select value={el.anim.enter} onChange={(e) => set({ anim: { ...el.anim, enter: e.target.value as EnterAnimation } }, "anim")}>
              {ENTER_ANIMATIONS.map((a) => (
                <option key={a} value={a}>
                  {ENTER_LABEL[a]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Lặp lại">
            <Select value={el.anim.loop} onChange={(e) => set({ anim: { ...el.anim, loop: e.target.value as LoopAnimation } }, "anim")}>
              {LOOP_ANIMATIONS.map((a) => (
                <option key={a} value={a}>
                  {LOOP_LABEL[a]}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <Slider label="Thời lượng" value={el.anim.duration} min={0.2} max={10} step={0.1} onChange={(v) => set({ anim: { ...el.anim, duration: v } }, "animd")} format={(v) => `${v.toFixed(1)}s`} />
        <Slider label="Độ trễ" value={el.anim.delay} min={0} max={10} step={0.1} onChange={(v) => set({ anim: { ...el.anim, delay: v } }, "animl")} format={(v) => `${v.toFixed(1)}s`} />
        <Button variant="outline" className="w-full py-1.5 text-xs" onClick={onPlayAnim}>
          ▶ Xem animation
        </Button>
      </Section>
    </div>
  );
}

function TypeProps({ el, setProps, onChange }: { el: OverlayElement; setProps: (p: Record<string, unknown>, k: string) => void; onChange: Change }) {
  switch (el.type) {
    case "text":
      return <TextProps el={el} setProps={setProps} />;
    case "shape": {
      const p = el.props;
      return (
        <Section title="Shape">
          <Field label="Hình">
            <Select value={p.shape} onChange={(e) => setProps({ shape: e.target.value }, "shape")}>
              <option value="rect">Chữ nhật</option>
              <option value="ellipse">Elip</option>
              <option value="line">Đường kẻ</option>
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Nền" value={p.fill} onChange={(v) => setProps({ fill: v }, "fill")} />
            <ColorField label="Viền" value={p.stroke} onChange={(v) => setProps({ stroke: v }, "stroke")} />
          </div>
          <Slider label="Độ đậm nền" value={p.fillOpacity} min={0} max={1} step={0.01} onChange={(v) => setProps({ fillOpacity: v }, "fo")} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Độ dày viền" value={p.strokeWidth} min={0} max={40} step={1} onChange={(v) => setProps({ strokeWidth: v }, "sw")} />
          <Slider label="Bo góc" value={p.radius} min={0} max={500} step={1} onChange={(v) => setProps({ radius: v }, "r")} />
          <Slider label="Glow" value={p.glow} min={0} max={80} step={1} onChange={(v) => setProps({ glow: v }, "glow")} />
          <Toggle checked={p.gradientStroke} onChange={(v) => setProps({ gradientStroke: v }, "gs")} label="Viền gradient" />
          {p.gradientStroke && <ColorField label="Màu viền 2" value={p.stroke2} onChange={(v) => setProps({ stroke2: v }, "s2")} />}
        </Section>
      );
    }
    case "image":
    case "video": {
      const p = el.props;
      return (
        <Section title={el.type === "image" ? "Image" : "Video"}>
          <UrlField label="URL" value={p.src} onChange={(v) => setProps({ src: v }, "src")} />
          <Field label="Hiển thị">
            <Select value={p.fit} onChange={(e) => setProps({ fit: e.target.value }, "fit")}>
              <option value="contain">Vừa khung (contain)</option>
              <option value="cover">Phủ kín (cover)</option>
              <option value="fill">Kéo giãn (fill)</option>
            </Select>
          </Field>
          <Slider label="Bo góc" value={p.radius} min={0} max={1000} step={1} onChange={(v) => setProps({ radius: v }, "r")} />
          {el.type === "video" && <Toggle checked={el.props.loop} onChange={(v) => setProps({ loop: v }, "loop")} label="Lặp video (luôn tắt tiếng)" />}
        </Section>
      );
    }
    case "webcam": {
      const p = el.props;
      return (
        <Section title="Webcam Frame">
          <p className="text-[11px] text-muted">Bên trong khung trong suốt. Đặt nguồn Camera của LIVE Studio nằm dưới overlay, trùng khung này.</p>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Kiểu">
              <Select value={p.style} onChange={(e) => setProps({ style: e.target.value }, "style")}>
                {WEBCAM_STYLES.map((s) => (
                  <option key={s} value={s}>
                    {{ neon: "Neon", rgb: "RGB động", hud: "HUD", corners: "Góc", double: "Viền đôi" }[s]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Hình">
              <Select value={p.shape} onChange={(e) => setProps({ shape: e.target.value }, "shape")}>
                <option value="rect">Vuông góc</option>
                <option value="rounded">Bo góc</option>
                <option value="circle">Tròn</option>
              </Select>
            </Field>
            <ColorField label="Màu" value={p.color} onChange={(v) => setProps({ color: v }, "c")} />
            <ColorField label="Màu phụ" value={p.color2} onChange={(v) => setProps({ color2: v }, "c2")} />
          </div>
          <Slider label="Độ dày" value={p.thickness} min={1} max={40} step={1} onChange={(v) => setProps({ thickness: v }, "t")} />
          <Slider label="Glow" value={p.glow} min={0} max={80} step={1} onChange={(v) => setProps({ glow: v }, "g")} />
          {p.shape === "rounded" && <Slider label="Bo góc" value={p.radius} min={0} max={400} step={1} onChange={(v) => setProps({ radius: v }, "r")} />}
          <div className="grid grid-cols-2 gap-2">
            <Field label="Nhãn">
              <Input value={p.label} maxLength={40} onChange={(e) => setProps({ label: e.target.value }, "label")} />
            </Field>
            <ColorField label="Màu chữ nhãn" value={p.labelColor} onChange={(v) => setProps({ labelColor: v }, "lc")} />
          </div>
        </Section>
      );
    }
    case "gift-alert": {
      const p = el.props;
      return (
        <Section title="Gift Alert">
          <p className="text-[11px] text-muted">Khung hiển thị alert quà (hàng đợi, không chồng nhau). Thư viện hiệu ứng, cấp độ và combo: Milestone 3.</p>
          <div className="grid grid-cols-2 gap-2">
            <ColorField label="Màu viền" value={p.accent} onChange={(v) => setProps({ accent: v }, "a")} />
            <ColorField label="Màu số lượng" value={p.accent2} onChange={(v) => setProps({ accent2: v }, "a2")} />
          </div>
        </Section>
      );
    }
    case "chat": {
      const p = el.props;
      return (
        <Section title="Chat">
          <Slider label="Số dòng tối đa" value={p.maxLines} min={1} max={30} step={1} onChange={(v) => setProps({ maxLines: v }, "ml")} />
          <Slider label="Cỡ chữ" value={p.fontSize} min={10} max={120} step={1} onChange={(v) => setProps({ fontSize: v }, "fs")} format={(v) => `${v}px`} />
          <Slider label="Nền dòng chat" value={p.background} min={0} max={1} step={0.01} onChange={(v) => setProps({ background: v }, "bg")} format={(v) => `${Math.round(v * 100)}%`} />
          <ColorField label="Màu nhấn" value={p.accent} onChange={(v) => setProps({ accent: v }, "a")} />
        </Section>
      );
    }
    case "countdown":
      return <CountdownProps el={el} setProps={setProps} />;
    case "effect":
      return (
        <Section title="Effect">
          <EffectLayerControls layer={el.props.layer} onChange={(layer) => onChange({ ...el, props: { ...el.props, layer } }, `${el.id}:fx`)} />
          <Slider label="Bo góc khung" value={el.props.radius} min={0} max={1000} step={1} onChange={(v) => setProps({ radius: v }, "r")} />
        </Section>
      );
  }
}

function TextProps({ el, setProps }: { el: ElementOf<"text">; setProps: (p: Record<string, unknown>, k: string) => void }) {
  const p = el.props;
  return (
    <Section title="Text">
      <Field label="Nội dung">
        <textarea
          value={p.text}
          maxLength={300}
          rows={2}
          onChange={(e) => setProps({ text: e.target.value }, "text")}
          className="w-full rounded-xl border border-line bg-bg/60 px-3 py-2 text-sm text-text outline-none focus:border-cyan/60"
        />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Font">
          <Select value={p.font} onChange={(e) => setProps({ font: e.target.value as FontName }, "font")}>
            {FONTS.map((f) => (
              <option key={f} value={f}>
                {f}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Độ đậm">
          <Select value={p.weight} onChange={(e) => setProps({ weight: Number(e.target.value) }, "weight")}>
            <option value={400}>Thường</option>
            <option value={600}>Đậm vừa</option>
            <option value={800}>Đậm</option>
          </Select>
        </Field>
      </div>
      <Slider label="Cỡ chữ" value={p.size} min={8} max={600} step={1} onChange={(v) => setProps({ size: v }, "size")} format={(v) => `${v}px`} />
      <div className="grid grid-cols-3 gap-1">
        {(["left", "center", "right"] as const).map((a) => (
          <button key={a} onClick={() => setProps({ align: a }, "align")} className={`rounded-lg border px-1 py-1 text-[11px] ${p.align === a ? "border-cyan/60 text-cyan" : "border-line text-muted"}`}>
            {{ left: "Trái", center: "Giữa", right: "Phải" }[a]}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <ColorField label="Màu chữ" value={p.color} onChange={(v) => setProps({ color: v }, "color")} />
        <ColorField label="Màu glow" value={p.glowColor} onChange={(v) => setProps({ glowColor: v }, "gc")} />
      </div>
      <Toggle checked={p.gradient} onChange={(v) => setProps({ gradient: v }, "grad")} label="Chữ gradient" />
      {p.gradient && <ColorField label="Màu gradient 2" value={p.color2} onChange={(v) => setProps({ color2: v }, "c2")} />}
      <Slider label="Glow" value={p.glow} min={0} max={80} step={1} onChange={(v) => setProps({ glow: v }, "glow")} />
      <Slider label="Giãn chữ" value={p.letterSpacing} min={-10} max={60} step={1} onChange={(v) => setProps({ letterSpacing: v }, "ls")} />
      <Slider label="Viền chữ" value={p.stroke} min={0} max={12} step={0.5} onChange={(v) => setProps({ stroke: v }, "st")} />
      {p.stroke > 0 && <ColorField label="Màu viền chữ" value={p.strokeColor} onChange={(v) => setProps({ strokeColor: v }, "sc")} />}
      <Toggle checked={p.uppercase} onChange={(v) => setProps({ uppercase: v }, "upper")} label="IN HOA" />
    </Section>
  );
}

function CountdownProps({ el, setProps }: { el: ElementOf<"countdown">; setProps: (p: Record<string, unknown>, k: string) => void }) {
  const p = el.props;
  const [minutes, setMinutes] = useState(5);
  return (
    <Section title="Countdown">
      <div className="flex items-end gap-2">
        <Num label="Số phút" value={minutes} min={1} max={600} onChange={setMinutes} />
        <Button className="py-1.5 text-xs" onClick={() => setProps({ endsAt: new Date(Date.now() + minutes * 60_000).toISOString() }, "start")}>
          Bắt đầu
        </Button>
        {p.endsAt && (
          <Button variant="ghost" className="py-1.5 text-xs" onClick={() => setProps({ endsAt: null }, "stop")}>
            Dừng
          </Button>
        )}
      </div>
      <p className="text-[11px] text-muted">{p.endsAt ? `Kết thúc lúc ${new Date(p.endsAt).toLocaleTimeString("vi-VN")} – đồng bộ tới overlay đang mở.` : "Chưa chạy – overlay hiển thị --:--."}</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Tiêu đề">
          <Input value={p.label} maxLength={60} onChange={(e) => setProps({ label: e.target.value }, "label")} />
        </Field>
        <Field label="Khi hết giờ">
          <Input value={p.doneText} maxLength={60} onChange={(e) => setProps({ doneText: e.target.value }, "done")} />
        </Field>
        <ColorField label="Màu chữ" value={p.color} onChange={(v) => setProps({ color: v }, "c")} />
        <ColorField label="Màu glow" value={p.accent} onChange={(v) => setProps({ accent: v }, "a")} />
      </div>
      <Field label="Font">
        <Select value={p.font} onChange={(e) => setProps({ font: e.target.value }, "font")}>
          {FONTS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </Field>
    </Section>
  );
}
