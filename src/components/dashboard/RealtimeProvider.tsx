"use client";

import { useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { RealtimeClient, type SocketState } from "@/lib/realtime/client";
import type { OverlayPresence, ServerMessage } from "@/lib/realtime/protocol";

interface RealtimeCtx {
  state: SocketState;
  presence: OverlayPresence[];
  subscribe: (fn: (msg: ServerMessage) => void) => () => void;
}

const Ctx = createContext<RealtimeCtx | null>(null);

/**
 * Owns the dashboard's single WebSocket connection (one per tab, shared by every page),
 * so navigating inside the dashboard never opens duplicate sockets.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const clientRef = useRef<RealtimeClient | null>(null);
  const [state, setState] = useState<SocketState>("connecting");
  const [presence, setPresence] = useState<OverlayPresence[]>([]);
  const listeners = useRef(new Set<(m: ServerMessage) => void>());

  useEffect(() => {
    const client = new RealtimeClient();
    clientRef.current = client;
    const offState = client.onState((s) => {
      setState(s);
      if (s === "unauthorized") router.replace("/login");
    });
    const offMsg = client.onMessage((m) => {
      if (m.t === "presence") setPresence(m.overlays);
      for (const l of listeners.current) l(m);
    });
    client.start();
    return () => {
      offState();
      offMsg();
      client.stop();
    };
  }, [router]);

  const value = useMemo<RealtimeCtx>(
    () => ({
      state,
      presence,
      subscribe: (fn) => {
        listeners.current.add(fn);
        return () => listeners.current.delete(fn);
      },
    }),
    [state, presence],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useRealtime() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useRealtime must be used inside RealtimeProvider");
  return ctx;
}

/** Subscribe to server messages for the lifetime of a component. */
export function useRealtimeMessages(fn: (msg: ServerMessage) => void) {
  const { subscribe } = useRealtime();
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => subscribe((m) => ref.current(m)), [subscribe]);
}
