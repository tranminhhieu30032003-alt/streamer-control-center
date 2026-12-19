"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";

export type LiveSignal = { kind: "event"; event: StreamEventDTO } | { kind: "clear" };
type Listener = (s: LiveSignal) => void;

/** Tiny pub/sub that fans realtime events out to every widget on the stage. */
export class LiveBus {
  private listeners = new Set<Listener>();
  on(fn: Listener) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }
  emit(s: LiveSignal) {
    for (const l of this.listeners) l(s);
  }
}

export const LiveBusCtx = createContext<LiveBus | null>(null);

export function useLive(fn: Listener) {
  const bus = useContext(LiveBusCtx);
  const ref = useRef(fn);
  useEffect(() => {
    ref.current = fn;
  });
  useEffect(() => bus?.on((s) => ref.current(s)), [bus]);
}
