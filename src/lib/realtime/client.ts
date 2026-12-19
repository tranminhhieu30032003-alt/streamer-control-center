import { WS_CLOSE, WS_PATH, parseServerMessage, type ServerMessage } from "./protocol";

export type SocketState = "connecting" | "open" | "reconnecting" | "closed" | "unauthorized";

export interface RealtimeClientOptions {
  /** Overlay token. Omit for the dashboard (authenticated by session cookie). */
  token?: string;
  /** Extra query parameters (e.g. preview=1 so previews are not counted as live overlays). */
  params?: Record<string, string>;
  /** Override base URL (tests). Defaults to the current page origin. */
  baseUrl?: string;
  /** Socket implementation (tests / Node). Defaults to the browser WebSocket. */
  WebSocketImpl?: typeof WebSocket;
  heartbeatMs?: number;
  maxBackoffMs?: number;
}

type Listener = (msg: ServerMessage) => void;
type StateListener = (state: SocketState, info: { attempt: number }) => void;

/**
 * Single, self-healing WebSocket connection:
 *  - exponential backoff with jitter on disconnect
 *  - heartbeat ping; a silent socket is treated as dead and recycled
 *  - reconnects immediately when the browser reports it is back online
 *  - stops permanently on auth failure / token revocation (no reconnect storm)
 */
export class RealtimeClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private stateListeners = new Set<StateListener>();
  private attempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private stopped = false;
  private _state: SocketState = "closed";
  private readonly heartbeatMs: number;
  private readonly maxBackoffMs: number;

  constructor(private readonly opts: RealtimeClientOptions = {}) {
    this.heartbeatMs = opts.heartbeatMs ?? 15_000;
    this.maxBackoffMs = opts.maxBackoffMs ?? 15_000;
  }

  get state(): SocketState {
    return this._state;
  }

  url(): string {
    const base = this.opts.baseUrl ?? window.location.origin;
    const u = new URL(WS_PATH, base);
    u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
    if (this.opts.token) u.searchParams.set("token", this.opts.token);
    for (const [k, v] of Object.entries(this.opts.params ?? {})) u.searchParams.set(k, v);
    return u.toString();
  }

  start(): void {
    this.stopped = false;
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.onOnline);
    }
    this.open();
  }

  stop(): void {
    this.stopped = true;
    if (typeof window !== "undefined") window.removeEventListener("online", this.onOnline);
    this.clearTimers();
    this.ws?.close(1000);
    this.ws = null;
    this.setState("closed");
  }

  onMessage(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onState(fn: StateListener): () => void {
    this.stateListeners.add(fn);
    fn(this._state, { attempt: this.attempt });
    return () => this.stateListeners.delete(fn);
  }

  private onOnline = () => {
    if (this.stopped || this._state === "open") return;
    this.attempt = 0;
    this.open();
  };

  private open(): void {
    this.clearTimers();
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
    }
    const Impl = this.opts.WebSocketImpl ?? WebSocket;
    this.setState(this.attempt === 0 ? "connecting" : "reconnecting");
    let ws: WebSocket;
    try {
      ws = new Impl(this.url());
    } catch {
      this.scheduleReconnect();
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      this.attempt = 0;
      this.lastMessageAt = Date.now();
      this.setState("open");
      this.heartbeatTimer = setInterval(() => this.heartbeat(), this.heartbeatMs);
    };
    ws.onmessage = (ev: MessageEvent) => {
      this.lastMessageAt = Date.now();
      const msg = parseServerMessage(String(ev.data));
      if (!msg || msg.t === "pong") return;
      for (const l of this.listeners) l(msg);
    };
    ws.onclose = (ev: CloseEvent) => {
      this.ws = null;
      this.clearTimers();
      if (ev.code === WS_CLOSE.UNAUTHORIZED || ev.code === WS_CLOSE.TOKEN_REVOKED) {
        this.stopped = true;
        this.setState("unauthorized");
        return;
      }
      if (!this.stopped) this.scheduleReconnect();
    };
    ws.onerror = () => {
      /* onclose follows and handles reconnect */
    };
  }

  private heartbeat(): void {
    if (!this.ws || this.ws.readyState !== 1) return;
    if (Date.now() - this.lastMessageAt > this.heartbeatMs * 2.5) {
      // No pong for too long → connection is half-open; recycle it.
      this.ws.close(4000, "heartbeat timeout");
      return;
    }
    this.ws.send(JSON.stringify({ t: "ping", ts: Date.now() }));
  }

  private scheduleReconnect(): void {
    this.attempt += 1;
    this.setState("reconnecting");
    const base = Math.min(this.maxBackoffMs, 500 * 2 ** Math.min(this.attempt - 1, 6));
    const delay = base / 2 + Math.random() * (base / 2);
    this.reconnectTimer = setTimeout(() => this.open(), delay);
  }

  private clearTimers(): void {
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.reconnectTimer = null;
    this.heartbeatTimer = null;
  }

  private setState(s: SocketState): void {
    if (this._state === s && s !== "reconnecting") return;
    this._state = s;
    for (const l of this.stateListeners) l(s, { attempt: this.attempt });
  }
}
