"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";
import type { OverlayConfig, OverlayKindName } from "@/lib/overlay/config";
import { RealtimeClient, type SocketState } from "@/lib/realtime/client";
import { BackgroundLayer } from "./BackgroundLayer";
import { ChatFeed } from "./ChatFeed";
import { GiftAlerts, type GiftAlertsHandle } from "./GiftAlerts";

export interface OverlayInitial {
  overlayId: string;
  kind: OverlayKindName;
  width: number;
  height: number;
  version: number;
  config: OverlayConfig;
}

const SHOWS_BG = new Set<OverlayKindName>(["BACKGROUND", "MAIN", "ALL_IN_ONE"]);
const SHOWS_GIFT = new Set<OverlayKindName>(["GIFT", "MAIN", "ALL_IN_ONE"]);
const SHOWS_CHAT = new Set<OverlayKindName>(["CHAT", "MAIN", "ALL_IN_ONE"]);

/**
 * Overlay runtime. Holds exactly one WebSocket, reloads its config when the dashboard changes
 * it (and after every reconnect, to catch changes missed while offline), and goes blank when
 * its token is revoked.
 */
export function OverlayRenderer({ token, initial }: { token: string; initial: OverlayInitial }) {
  const [state, setState] = useState(initial);
  const [socket, setSocket] = useState<SocketState>("connecting");
  const [revoked, setRevoked] = useState(false);
  const [chat, setChat] = useState<StreamEventDTO[]>([]);
  const versionRef = useRef(initial.version);
  const configRef = useRef(initial.config);
  const gifts = useRef<GiftAlertsHandle>(null);
  const [debug] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).has("debug"));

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
      configRef.current = next.config;
      setState(next);
    }
  }, [token]);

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
        if (m.command.type === "clear-queue") gifts.current?.clear();
      } else if (m.t === "event") {
        const e = m.event;
        if (e.isDemo && !configRef.current.alerts.showDemo) return;
        if (e.type === "GIFT") gifts.current?.push(e);
        if (e.type === "CHAT" || e.type === "FOLLOW" || e.type === "GIFT") {
          setChat((list) => [...list, e].slice(-configRef.current.chat.maxLines));
        }
      }
    });
    client.start();
    return () => {
      offState();
      offMsg();
      client.stop();
    };
  }, [token, reloadConfig]);

  if (revoked) return <div className="ov-root" data-overlay-state="revoked" />;

  const { kind, config } = state;
  const reduced = config.performance.reducedMotion;
  return (
    <div
      className={`ov-root${reduced ? " reduced" : ""}${kind === "CHAT" ? " chat-only" : ""}`}
      data-overlay-state="ready"
      data-socket={socket}
      data-version={state.version}
      data-bg={config.background.effect}
    >
      {SHOWS_BG.has(kind) && <BackgroundLayer bg={config.background} perf={config.performance} />}
      {SHOWS_CHAT.has(kind) && <ChatFeed events={chat} kind={kind} />}
      {SHOWS_GIFT.has(kind) && <GiftAlerts ref={gifts} durationMs={config.alerts.durationMs} />}
      {debug && (
        <div className="ov-debug">
          {kind} · v{state.version} · ws: {socket}
        </div>
      )}
    </div>
  );
}
