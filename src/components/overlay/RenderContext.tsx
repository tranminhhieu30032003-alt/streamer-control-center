"use client";

import { createContext, useContext } from "react";
import type { PerformanceConfig } from "@/lib/overlay/config";

export interface RenderSettings {
  /** On-screen pixels per canvas pixel (overlay scale or Studio zoom) – sizes canvas backing stores. */
  displayScale: number;
  perf: PerformanceConfig;
  /** Studio editing surface: widgets show sample content instead of live data. */
  editor: boolean;
  /** Bumping this replays entrance animations (Studio "play animation"). */
  animNonce: number;
  /** Editor "Pause": freezes animations (canvas effects stop drawing new frames). */
  paused: boolean;
  /** URL of an uploaded media item (dashboard: session-authenticated; overlay: token-scoped). */
  mediaUrl: (id: string) => string;
}

export const dashboardMediaUrl = (id: string) => `/api/media/${encodeURIComponent(id)}`;

export const RenderCtx = createContext<RenderSettings>({
  displayScale: 1,
  perf: { mode: "balanced", fpsLimit: 60, reducedMotion: false, autoReduce: true },
  editor: false,
  animNonce: 0,
  paused: false,
  mediaUrl: dashboardMediaUrl,
});

export const useRender = () => useContext(RenderCtx);

export function modeLimits(perf: PerformanceConfig) {
  switch (perf.mode) {
    case "quality":
      return { fps: perf.fpsLimit, dpr: 2, res: 1, maxQuality: 1 };
    case "low-power":
      return { fps: Math.min(30, perf.fpsLimit), dpr: 1, res: 0.6, maxQuality: 0.55 };
    default:
      return { fps: perf.fpsLimit, dpr: 1, res: 1, maxQuality: 1 };
  }
}
