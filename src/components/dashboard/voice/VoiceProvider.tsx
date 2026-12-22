"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { useRealtimeMessages } from "../RealtimeProvider";
import { VoiceController } from "./controller";

const Ctx = createContext<VoiceController | null>(null);

export function VoiceProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() => new VoiceController());
  useEffect(() => {
    void controller.load();
    return () => controller.dispose();
  }, [controller]);
  useRealtimeMessages((m) => {
    if (m.t === "event") controller.onEvent(m.event);
  });
  return <Ctx.Provider value={controller}>{children}</Ctx.Provider>;
}

export function useVoice() {
  const controller = useContext(Ctx);
  if (!controller) throw new Error("useVoice must be used inside VoiceProvider");
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  return { controller, state };
}
