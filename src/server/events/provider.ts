import type { ConnectionStatusName } from "@/lib/realtime/protocol";
import type { RawEvent } from "@/lib/events/schema";

export type ProviderEventType = "gift" | "chat" | "follow" | "like" | "share" | "viewerCount" | "member";
export type EventHandler = (event: RawEvent) => void;
export type StatusHandler = (status: ConnectionStatusName, error?: string) => void;

/**
 * Contract every event source must implement (TikTok adapters, OBS bridge, demo...).
 * Adapters only translate provider data into RawEvent; validation, dedupe, persistence and
 * fan-out are done by the EventProcessor so every provider behaves the same.
 */
export interface EventProvider {
  readonly id: string;
  /** True for providers that generate synthetic data. Their events are always stored as demo. */
  readonly isDemo: boolean;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  reconnect(): Promise<void>;
  onGift(fn: EventHandler): () => void;
  onChat(fn: EventHandler): () => void;
  onFollow(fn: EventHandler): () => void;
  onLike(fn: EventHandler): () => void;
  onShare(fn: EventHandler): () => void;
  onAny(fn: EventHandler): () => void;
  onStatus(fn: StatusHandler): () => void;
  getStatus(): { status: ConnectionStatusName; error?: string };
}

const TYPE_TO_KEY: Record<string, ProviderEventType> = {
  GIFT: "gift",
  CHAT: "chat",
  FOLLOW: "follow",
  LIKE: "like",
  SHARE: "share",
  VIEWER_COUNT: "viewerCount",
  MEMBER: "member",
};

/** Shared plumbing: listener registry, status tracking and reconnect with backoff. */
export abstract class BaseProvider implements EventProvider {
  abstract readonly id: string;
  abstract readonly isDemo: boolean;
  private handlers = new Map<ProviderEventType | "*", Set<EventHandler>>();
  private statusHandlers = new Set<StatusHandler>();
  private status: ConnectionStatusName = "DISCONNECTED";
  private lastError?: string;
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  protected wantConnected = false;

  protected abstract doConnect(): Promise<void>;
  protected abstract doDisconnect(): Promise<void>;
  /** Status reported once the underlying connection is live. */
  protected connectedStatus(): ConnectionStatusName {
    return "CONNECTED";
  }

  async connect() {
    this.wantConnected = true;
    this.setStatus("CONNECTING");
    try {
      await this.doConnect();
      this.reconnectAttempt = 0;
      this.setStatus(this.connectedStatus());
    } catch (err) {
      this.handleConnectionLost(err);
    }
  }

  async disconnect() {
    this.wantConnected = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    await this.doDisconnect().catch(() => {});
    this.setStatus("DISCONNECTED");
  }

  async reconnect() {
    await this.doDisconnect().catch(() => {});
    await this.connect();
  }

  /** Adapters call this when the upstream connection drops unexpectedly. */
  protected handleConnectionLost(err?: unknown) {
    const message = err instanceof Error ? err.message : err ? String(err) : undefined;
    if (!this.wantConnected) return;
    this.reconnectAttempt += 1;
    if (this.reconnectAttempt > 8) {
      this.setStatus("ERROR", message ?? "Không thể kết nối lại");
      return;
    }
    this.setStatus("RECONNECTING", message);
    const delay = Math.min(30_000, 1000 * 2 ** (this.reconnectAttempt - 1));
    this.reconnectTimer = setTimeout(() => void this.connect(), delay);
  }

  protected emit(event: RawEvent) {
    const key = TYPE_TO_KEY[event.type];
    if (key) for (const h of this.handlers.get(key) ?? []) h(event);
    for (const h of this.handlers.get("*") ?? []) h(event);
  }

  private add(key: ProviderEventType | "*", fn: EventHandler) {
    if (!this.handlers.has(key)) this.handlers.set(key, new Set());
    this.handlers.get(key)!.add(fn);
    return () => void this.handlers.get(key)?.delete(fn);
  }

  onGift = (fn: EventHandler) => this.add("gift", fn);
  onChat = (fn: EventHandler) => this.add("chat", fn);
  onFollow = (fn: EventHandler) => this.add("follow", fn);
  onLike = (fn: EventHandler) => this.add("like", fn);
  onShare = (fn: EventHandler) => this.add("share", fn);
  onAny = (fn: EventHandler) => this.add("*", fn);
  onStatus = (fn: StatusHandler) => {
    this.statusHandlers.add(fn);
    return () => void this.statusHandlers.delete(fn);
  };

  getStatus() {
    return { status: this.status, error: this.lastError };
  }

  protected setStatus(status: ConnectionStatusName, error?: string) {
    this.status = status;
    this.lastError = error;
    for (const h of this.statusHandlers) h(status, error);
  }
}
