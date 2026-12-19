"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OverlayKindName, ResolvedOverlayConfig } from "@/lib/overlay/config";
import { RealtimeClient, type SocketState } from "@/lib/realtime/client";
import { bumpEnergy } from "./effects/energy";
import { tickerStats } from "./effects/ticker";
import { LiveBus, LiveBusCtx } from "./LiveBus";
import { OverlayStage } from "./OverlayStage";

export interface OverlayInitial {
  overlayId: string;
  kind: OverlayKindName;
  width: number;
  height: number;
  version: number;
  config: ResolvedOverlayConfig;
}

const ENERGY: Record<string, number> = { GIFT: 0.7, LIKE: 0.15, SHARE: 0.3, FOLLOW: 0.25, CHAT: 0.1 };

/**
 * Overlay runtime. Holds exactly one WebSocket, reloads its config when the dashboard changes
 * it (and after every reconnect, to catch changes missed while offline), and goes blank when
 * its token is revoked.
 */
export function OverlayRenderer({ token, initial }: { token: string; initial: OverlayInitial }) {
  const [state, setState] = useState(initial);
  const [socket, setSocket] = useState<SocketState>("connecting");
  const [revoked, setRevoked] = useState(false);
  const [viewport, setViewport] = useState<{ w: number; h: number } | null>(null);
  const versionRef = useRef(initial.version);
  const bus = useMemo(() => new LiveBus(), []);
  const [debug] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug"));
  const [stats, setStats] = useState("");
  const mediaUrl = useCallback((id: string) => `/api/public/overlay/${token}/media/${encodeURIComponent(id)}`, [token]);

  const reloadConfig = useCallback(async () => {
    const res = await fetch(`/api/public/overlay/${token}`, { cache: "no-store" });
    if (res.status === 404) {
      setRevoked(true);
      return;
    }
    if (!res.ok) return;
    const next = (await res.json()) as OverlayInitial;
    if (next.version >= versionRef.current) {
      versionRef.current = next.version;
      setState(next);
    }
  }, [token]);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    const preview = new URLSearchParams(window.location.search).get("preview") === "1";
    const client = new RealtimeClient({ token, params: preview ? { preview: "1" } : undefined });
    let wasDisconnected = false;
    const offState = client.onState((s) => {
      setSocket(s);
      if (s === "unauthorized") setRevoked(true);
      if (s === "reconnecting") wasDisconnected = true;
      if (s === "open" && wasDisconnected) {
        wasDisconnected = false;
        void reloadConfig();
      }
    });
    const offMsg = client.onMessage((m) => {
      if (m.t === "config" && m.version > versionRef.current) void reloadConfig();
      else if (m.t === "command") {
        if (m.command.type === "reload") window.location.reload();
        if (m.command.type === "clear-queue") bus.emit({ kind: "clear" });
      } else if (m.t === "event") {
        bumpEnergy(ENERGY[m.event.type] ?? 0.05);
        bus.emit({ kind: "event", event: m.event });
      }
    });
    client.start();
    return () => {
      offState();
      offMsg();
      client.stop();
    };
  }, [token, reloadConfig, bus]);

  useEffect(() => {
    if (!debug) return;
    const id = setInterval(() => {
      const s = tickerStats();
      setStats(`q ${s.quality.toFixed(2)} · ${s.workMs}ms · ${s.subscribers} fx`);
    }, 1000);
    return () => clearInterval(id);
  }, [debug]);

  if (revoked) return <div className="ov-root" data-overlay-state="revoked" />;

  const { width, height, config } = state;
  // LIVE Studio sizes the source to the overlay resolution (scale 1); other windows letterbox.
  const scale = viewport ? Math.min(viewport.w / width, viewport.h / height) : 1;
  const offsetX = viewport ? (viewport.w - width * scale) / 2 : 0;
  const offsetY = viewport ? (viewport.h - height * scale) / 2 : 0;
  const bgEffects = config.background.enabled ? config.background.layers.filter((l) => l.enabled).map((l) => l.effect).join(",") : "";
  return (
    <div
      className="ov-root"
      data-overlay-state="ready"
      data-socket={socket}
      data-version={state.version}
      data-bg={bgEffects || "none"}
      data-frame-enabled={config.frame?.enabled ? "on" : "off"}
    >
      <LiveBusCtx.Provider value={bus}>
        <div style={{ position: "absolute", left: offsetX, top: offsetY }}>
          <OverlayStage config={config} width={width} height={height} scale={scale} mediaUrl={mediaUrl} />
        </div>
      </LiveBusCtx.Provider>
      {debug && (
        <div className="ov-debug">
          {state.kind} · v{state.version} · ws: {socket} · {stats}
        </div>
      )}
    </div>
  );
}
