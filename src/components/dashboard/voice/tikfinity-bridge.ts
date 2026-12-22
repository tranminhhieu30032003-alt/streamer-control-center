"use client";

import { BRIDGE_BATCH_MAX, parseTikfinityMessage, type BridgeComment } from "@/lib/voice/tikfinity";
import { ApiError, api } from "../api";

/**
 * waiting: TikFinity answered but no LIVE event arrived yet – it is NOT reported as connected.
 * live: at least one real LIVE event was received.
 */
export type BridgeState = "off" | "connecting" | "waiting" | "live" | "retrying";

const FLUSH_MS = 400;
const MAX_BUFFER = 200;

/** Reads comments from TikFinity Desktop on this computer and forwards them to the Event Engine. */
export class TikfinityBridge {
  private ws: WebSocket | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private buffer: BridgeComment[] = [];
  private sending = false;
  private attempt = 0;
  private port = 0;
  private running = false;

  constructor(
    private readonly onState: (s: BridgeState) => void,
    private readonly onError: (message: string | null) => void,
  ) {}

  start(port: number) {
    this.stop();
    this.running = true;
    this.port = port;
    this.attempt = 0;
    this.connect("connecting");
  }

  stop() {
    this.running = false;
    if (this.timer) clearTimeout(this.timer);
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.timer = this.flushTimer = null;
    this.buffer = [];
    const ws = this.ws;
    this.ws = null;
    ws?.close();
    this.onState("off");
  }

  private connect(state: BridgeState) {
    this.onState(state);
    const ws = new WebSocket(`ws://127.0.0.1:${this.port}/`);
    this.ws = ws;
    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.attempt = 0;
      this.onState("waiting");
    };
    ws.onmessage = (e) => {
      if (this.ws !== ws || typeof e.data !== "string") return;
      const msg = parseTikfinityMessage(e.data, () => crypto.randomUUID());
      if (!msg) return;
      this.onState(msg.kind === "ended" ? "waiting" : "live");
      if (msg.kind !== "comment") return;
      this.buffer.push(msg.comment);
      if (this.buffer.length > MAX_BUFFER) this.buffer.shift();
      this.scheduleFlush(FLUSH_MS);
    };
    ws.onclose = () => {
      if (this.ws !== ws || !this.running) return;
      this.ws = null;
      this.onState("retrying");
      this.timer = setTimeout(() => this.connect("retrying"), Math.min(15_000, 2000 * 2 ** this.attempt++));
    };
  }

  private scheduleFlush(ms: number) {
    if (this.flushTimer || this.sending) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flush();
    }, ms);
  }

  private async flush() {
    const batch = this.buffer.splice(0, BRIDGE_BATCH_MAX);
    if (!batch.length) return;
    this.sending = true;
    let wait = FLUSH_MS;
    try {
      await api("/api/connections/tikfinity/events", { method: "POST", body: { comments: batch } });
      this.onError(null);
    } catch (err) {
      const rejected = err instanceof ApiError && err.status < 500 && err.status !== 429;
      if (!rejected && this.running) {
        // Offline or busy server: keep the comments (deduplicated by id) and try again.
        this.buffer = [...batch, ...this.buffer].slice(-MAX_BUFFER);
        wait = 3000;
      }
      this.onError(`Không gửi được bình luận lên máy chủ: ${(err as Error).message}`);
    } finally {
      this.sending = false;
      if (this.running && this.buffer.length) this.scheduleFlush(wait);
    }
  }
}
