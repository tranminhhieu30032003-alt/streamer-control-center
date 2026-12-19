"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import type { ResolvedOverlayConfig } from "@/lib/overlay/config";
import { BackgroundStack } from "./effects/EffectCanvas";
import { configureQuality } from "./effects/ticker";
import { ElementView } from "./elements/ElementView";
import { RenderCtx, modeLimits, type RenderSettings } from "./RenderContext";

/**
 * Renders an overlay at its native canvas size (width × height px) and scales it with a CSS
 * transform. Used by the public overlay page, the Studio editor and scene previews, so what the
 * streamer edits is exactly what LIVE Studio shows.
 */
export function OverlayStage({
  config,
  width,
  height,
  scale,
  editor = false,
  animNonce = 0,
  showBackground = true,
  children,
}: {
  config: ResolvedOverlayConfig;
  width: number;
  height: number;
  scale: number;
  editor?: boolean;
  animNonce?: number;
  showBackground?: boolean;
  children?: ReactNode;
}) {
  const perf = config.performance;
  const settings = useMemo<RenderSettings>(() => ({ displayScale: scale, perf, editor, animNonce }), [scale, perf, editor, animNonce]);
  useEffect(() => {
    if (!editor) configureQuality({ max: modeLimits(perf).maxQuality, auto: perf.autoReduce });
  }, [editor, perf]);
  const widgets = { durationMs: config.alerts.durationMs, showDemo: config.alerts.showDemo };
  return (
    <RenderCtx.Provider value={settings}>
      <div
        className={`ov-stage${perf.reducedMotion ? " ov-reduced" : ""}`}
        style={{ width, height, transform: `scale(${scale})` }}
        data-stage
      >
        {showBackground && <BackgroundStack layers={config.background.layers} enabled={config.background.enabled} />}
        {config.layout.elements.map((el) => (
          <ElementView key={el.id} el={el} widgets={widgets} />
        ))}
        {children}
      </div>
    </RenderCtx.Provider>
  );
}
