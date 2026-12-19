"use client";

import { useEffect, useMemo, type ReactNode } from "react";
import type { ResolvedOverlayConfig } from "@/lib/overlay/config";
import { BackgroundStack } from "./effects/EffectCanvas";
import { configureQuality } from "./effects/ticker";
import { ElementView } from "./elements/ElementView";
import { frameClipPath } from "@/lib/overlay/frame";
import { FrameLayer } from "./frame/FrameLayer";
import { RenderCtx, dashboardMediaUrl, modeLimits, type RenderSettings } from "./RenderContext";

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
  paused = false,
  mediaUrl = dashboardMediaUrl,
  frameAudioTest = false,
  children,
}: {
  config: ResolvedOverlayConfig;
  width: number;
  height: number;
  scale: number;
  editor?: boolean;
  animNonce?: number;
  showBackground?: boolean;
  paused?: boolean;
  mediaUrl?: (id: string) => string;
  /** Editor only: let the frame open the audio input (otherwise only the live overlay does). */
  frameAudioTest?: boolean;
  children?: ReactNode;
}) {
  const perf = config.performance;
  const settings = useMemo<RenderSettings>(
    () => ({ displayScale: scale, perf, editor, animNonce, paused, mediaUrl }),
    [scale, perf, editor, animNonce, paused, mediaUrl],
  );
  const frame = config.frame?.enabled ? config.frame : null;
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
        {showBackground &&
          (frame ? (
            // with a frame, the background is limited to the artwork areas (gameplay stays transparent)
            <div style={{ position: "absolute", inset: 0, clipPath: frameClipPath(frame, width, height) }}>
              <BackgroundStack layers={config.background.layers} enabled={config.background.enabled} />
            </div>
          ) : (
            <BackgroundStack layers={config.background.layers} enabled={config.background.enabled} />
          ))}
        {frame && <FrameLayer frame={frame} width={width} height={height} showDemo={config.alerts.showDemo} audioTest={frameAudioTest} />}
        {config.layout.elements.map((el) => (
          <ElementView key={el.id} el={el} widgets={widgets} />
        ))}
        {children}
      </div>
    </RenderCtx.Provider>
  );
}
