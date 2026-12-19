"use client";

import { useMemo, type CSSProperties } from "react";
import { newEffectLayer, type EffectId } from "@/lib/overlay/effects";
import type { MagicId, Rect } from "@/lib/overlay/frame";
import { EffectCanvas } from "../effects/EffectCanvas";

/** Magic effects that reuse the Gaming Background canvas/WebGL engines. */
const ENGINE_EFFECT: Partial<Record<MagicId, EffectId>> = {
  lightning: "lightning",
  smoke: "smoke",
  fire: "fire-sparks",
  aurora: "aurora",
};

const RUNES = "ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ";

/** One magic effect placed inside a frame area (focal effects are centred on the area). */
export function FrameMagic({ id, area, color, color2, intensity }: { id: MagicId; area: Rect; color: string; color2: string; intensity: number }) {
  const engine = ENGINE_EFFECT[id];
  const layer = useMemo(
    () =>
      engine
        ? newEffectLayer(engine, `gf_${id}`, {
            color,
            color2,
            intensity,
            density: id === "fire" ? 0.8 : 1,
            speed: id === "smoke" ? 0.6 : 1,
            opacity: id === "aurora" ? 0.75 : id === "smoke" ? 0.7 : 1,
          })
        : null,
    [engine, id, color, color2, intensity],
  );
  const vars = { "--c1": color, "--c2": color2, "--mi": intensity } as CSSProperties;

  if (layer) {
    return (
      <div className="gf-box" data-magic={id} style={{ left: area.x, top: area.y, width: area.w, height: area.h, ...vars }}>
        <EffectCanvas layer={layer} />
      </div>
    );
  }

  // focal box centred in the area
  const size = Math.max(40, Math.min(area.w * 0.9, area.h * (id === "rays" ? 1.6 : 0.95)));
  const box: CSSProperties = {
    left: area.x + area.w / 2 - size / 2,
    top: area.y + area.h * 0.5 - size / 2,
    width: size,
    height: size,
    ...vars,
  };
  switch (id) {
    case "aura":
      return <div className="gf-magic gf-aura" data-magic={id} style={{ ...box, left: area.x + area.w / 2 - size * 0.7, width: size * 1.4 }} />;
    case "rays":
      return <div className="gf-magic gf-rays" data-magic={id} style={box} />;
    case "orb": {
      const s = size * 0.32;
      return <div className="gf-magic gf-orb" data-magic={id} style={{ ...vars, left: area.x + area.w / 2 - s / 2, top: area.y + area.h * 0.42 - s / 2, width: s, height: s }} />;
    }
    case "ring":
      return (
        <svg className="gf-magic gf-ring" data-magic={id} style={box} viewBox="0 0 200 200">
          <circle cx="100" cy="100" r="92" fill="none" stroke={color} strokeWidth="2.5" />
          <circle cx="100" cy="100" r="84" fill="none" stroke={color2} strokeWidth="1.5" strokeDasharray="6 10" />
          <g className="rev">
            <circle cx="100" cy="100" r="64" fill="none" stroke={color} strokeWidth="2" strokeDasharray="30 12" />
            <polygon points="100,40 152,130 48,130" fill="none" stroke={color2} strokeWidth="1.5" />
            <polygon points="100,160 48,70 152,70" fill="none" stroke={color2} strokeWidth="1.5" />
          </g>
        </svg>
      );
    case "runes": {
      const r = size * 0.42;
      return (
        <div className="gf-magic gf-runes" data-magic={id} style={box}>
          {RUNES.split("").map((g, i) => {
            const a = (i / RUNES.length) * Math.PI * 2;
            return (
              <span
                key={i}
                style={{
                  fontSize: Math.max(14, size * 0.08),
                  transform: `translate(-50%,-50%) translate(${Math.cos(a) * r}px, ${Math.sin(a) * r}px) rotate(${(a * 180) / Math.PI + 90}deg)`,
                  animationDelay: `${(i % 4) * 0.5}s`,
                }}
              >
                {g}
              </span>
            );
          })}
        </div>
      );
    }
    case "waves":
      return (
        <div className="gf-magic gf-waves" data-magic={id} style={{ ...box, left: area.x + area.w / 2 - size * 0.8, width: size * 1.6 }}>
          <i />
          <i />
          <i />
        </div>
      );
    default:
      return null;
  }
}
