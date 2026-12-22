"use client";

import type { StreamEventDTO } from "@/lib/events/schema";
import { SpeechQueue, type SpeechItem } from "@/lib/voice/queue";
import { normalizeVoiceSettings, type VoiceSettings } from "@/lib/voice/settings";
import { CommentFilter, type SkipReason } from "@/lib/voice/text";
import { api } from "../api";
import { speak, stopSpeaking } from "./speech";
import { TikfinityBridge, type BridgeState } from "./tikfinity-bridge";

export type LogStatus = "waiting" | "speaking" | "done" | "failed" | "dropped" | SkipReason;
export interface VoiceLogEntry {
  id: string;
  name: string;
  message: string;
  isDemo: boolean;
  status: LogStatus;
}

export interface VoiceSnapshot {
  settings: VoiceSettings;
  loaded: boolean;
  save: "idle" | "saving" | "saved" | "error";
  reading: boolean;
  bridge: BridgeState;
  /** The feature that is already running in another tab, if the last start was refused. */
  busyElsewhere: "voice" | "bridge" | null;
  bridgeError: string | null;
  log: VoiceLogEntry[];
}

/**
 * Comment reader + TikFinity bridge. Lives in the dashboard shell (outside any page), so changing
 * dashboard pages never interrupts the voice or the comment source.
 */
export class VoiceController {
  private snap: VoiceSnapshot = {
    settings: normalizeVoiceSettings({}),
    loaded: false,
    save: "idle",
    reading: false,
    bridge: "off",
    busyElsewhere: null,
    bridgeError: null,
    log: [],
  };
  private listeners = new Set<() => void>();
  private filter = new CommentFilter();
  private releases = new Map<string, () => void>();
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private testId = 0;

  private queue = new SpeechQueue<SpeechItem>((item) => speak(item.text, this.snap.settings), {
    start: (i) => this.mark(i.id, "speaking"),
    end: (i, spoken) => this.mark(i.id, spoken ? "done" : "failed"),
    drop: (i) => this.mark(i.id, "dropped"),
  });

  private bridge = new TikfinityBridge(
    (bridge) => this.snap.bridge !== bridge && this.set({ bridge }),
    (bridgeError) => this.snap.bridgeError !== bridgeError && this.set({ bridgeError }),
  );

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  getSnapshot = () => this.snap;

  private set(patch: Partial<VoiceSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    for (const l of this.listeners) l();
  }

  async load() {
    try {
      const r = await api<{ prefs: { chatVoice?: unknown } }>("/api/account");
      if (!this.snap.loaded) this.set({ settings: normalizeVoiceSettings(r.prefs.chatVoice), loaded: true });
    } catch {
      /* defaults stay active; saving is blocked until loaded so nothing is overwritten */
    }
  }

  update(patch: Partial<VoiceSettings>) {
    if (!this.snap.loaded) return;
    this.set({ settings: { ...this.snap.settings, ...patch }, save: "saving" });
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => void this.persist(), 600);
  }

  private async persist() {
    const sent = this.snap.settings;
    try {
      await api("/api/account", { method: "PATCH", body: { prefs: { chatVoice: sent } } });
      if (this.snap.settings === sent) this.set({ save: "saved" });
    } catch {
      if (this.snap.settings === sent) this.set({ save: "error" });
    }
  }

  /** Only one tab of this browser may run each feature, otherwise every comment is read twice. */
  private async acquire(name: "voice" | "bridge"): Promise<boolean> {
    if (this.releases.has(name)) return false;
    if (!navigator.locks) return true;
    return new Promise((resolve) => {
      void navigator.locks.request(`scc-${name}`, { ifAvailable: true }, (lock) => {
        if (!lock) {
          this.set({ busyElsewhere: name });
          resolve(false);
          return;
        }
        this.set({ busyElsewhere: null });
        return new Promise<void>((release) => {
          this.releases.set(name, release);
          resolve(true);
        });
      });
    });
  }

  private release(name: string) {
    this.releases.get(name)?.();
    this.releases.delete(name);
  }

  async startReading() {
    if (this.snap.reading || !(await this.acquire("voice"))) return;
    this.filter.reset();
    this.set({ reading: true });
  }

  stopReading() {
    this.set({ reading: false });
    this.queue.clear();
    stopSpeaking();
    this.release("voice");
  }

  skip() {
    stopSpeaking();
  }

  test(text: string) {
    this.queue.push({ id: `test-${++this.testId}`, text }, this.snap.settings.maxQueue);
  }

  async startBridge() {
    if (this.snap.bridge !== "off" || !(await this.acquire("bridge"))) return;
    this.bridge.start(this.snap.settings.tikfinityPort);
  }

  stopBridge() {
    this.bridge.stop();
    this.set({ bridgeError: null });
    this.release("bridge");
  }

  onEvent(e: StreamEventDTO) {
    if (!this.snap.reading || e.type !== "CHAT" || !e.viewer) return;
    const message = String(e.data.message ?? "");
    const result = this.filter.process({ ...e.viewer, message, isDemo: e.isDemo }, this.snap.settings, Date.now());
    const entry: VoiceLogEntry = {
      id: e.id,
      name: e.viewer.displayName || e.viewer.username,
      message,
      isDemo: e.isDemo,
      status: result.ok ? "waiting" : result.reason,
    };
    this.set({ log: [entry, ...this.snap.log].slice(0, 40) });
    if (result.ok) this.queue.push({ id: e.id, text: result.text }, this.snap.settings.maxQueue);
  }

  private mark(id: string, status: LogStatus) {
    this.set({ log: this.snap.log.map((l) => (l.id === id ? { ...l, status } : l)) });
  }

  dispose() {
    if (this.snap.reading) this.stopReading();
    if (this.snap.bridge !== "off") this.stopBridge();
  }
}
