import type { IncomingMessage, Server } from "node:http";
import type { Duplex } from "node:stream";
import { WebSocketServer, type WebSocket } from "ws";
import type { OverlayKindName } from "@/lib/overlay/config";
import { WS_CLOSE, WS_PATH, type BusMessage, type ServerMessage } from "@/lib/realtime/protocol";
import { readSessionFromCookieHeader, validateSessionToken } from "../auth/session";
import { log } from "../log";
import { RateLimiter } from "../rate-limit";
import { resolveOverlayToken, touchToken } from "../overlays/service";
import type { BusSubscriber } from "./bus";

interface ClientBase {
  ws: WebSocket;
  userId: string;
  alive: boolean;
}
interface DashboardClient extends ClientBase {
  role: "dashboard";
  sessionId: string;
}
interface OverlayClient extends ClientBase {
  role: "overlay";
  overlayId: string;
  kind: OverlayKindName;
  tokenId: string;
  /** Dashboard previews are real connections but are not counted as "live" overlays. */
  preview: boolean;
}
type Client = DashboardClient | OverlayClient;

const MAX_DASHBOARD_PER_USER = 10;
const MAX_SOCKETS_PER_OVERLAY = 8;

/**
 * WebSocket hub of the Realtime Event Engine. Authenticates every upgrade (session cookie for
 * the dashboard, overlay token for overlays), keeps per-user rooms and fans out bus messages.
 */
export class RealtimeHub {
  private wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 });
  private byUser = new Map<string, Set<Client>>();
  private upgradeLimit = new RateLimiter(60, 60_000);
  private heartbeat: ReturnType<typeof setInterval>;

  constructor(
    private readonly bus: BusSubscriber,
    private readonly opts: { trustProxy: boolean; onProviderControl: (m: Extract<BusMessage, { kind: "provider-control" }>) => void },
  ) {
    bus.on((m) => this.onBus(m));
    this.heartbeat = setInterval(() => this.sweep(), 30_000);
  }

  /** Returns true if the upgrade request was for the realtime endpoint (and was handled). */
  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): boolean {
    const url = new URL(req.url ?? "/", "http://internal");
    if (url.pathname !== WS_PATH) return false;
    void this.authenticate(req, url).then(
      (client) => {
        if (!client) {
          socket.write("HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n");
          socket.destroy();
          return;
        }
        this.wss.handleUpgrade(req, socket, head, (ws) => this.register(ws, client));
      },
      (err) => {
        log.error("ws", "upgrade failed", { err: String(err) });
        socket.write("HTTP/1.1 500 Internal Server Error\r\nConnection: close\r\n\r\n");
        socket.destroy();
      },
    );
    return true;
  }

  attach(server: Server, fallback: (req: IncomingMessage, socket: Duplex, head: Buffer) => void) {
    server.on("upgrade", (req, socket, head) => {
      if (!this.handleUpgrade(req, socket, head)) fallback(req, socket, head);
    });
  }

  private ip(req: IncomingMessage) {
    if (this.opts.trustProxy) {
      const fwd = req.headers["x-forwarded-for"];
      if (typeof fwd === "string") return fwd.split(",")[0].trim();
    }
    return req.socket.remoteAddress ?? "unknown";
  }

  private async authenticate(
    req: IncomingMessage,
    url: URL,
  ): Promise<Omit<DashboardClient, "ws" | "alive"> | Omit<OverlayClient, "ws" | "alive"> | null> {
    if (!this.upgradeLimit.take(this.ip(req))) return null;
    const token = url.searchParams.get("token");
    if (token) {
      const resolved = await resolveOverlayToken(token);
      if (!resolved) return null;
      void touchToken(resolved.tokenId);
      return {
        role: "overlay",
        userId: resolved.userId,
        overlayId: resolved.overlayId,
        kind: resolved.kind,
        tokenId: resolved.tokenId,
        preview: url.searchParams.get("preview") === "1",
      };
    }
    // Dashboard: cookie session + same-origin check (prevents cross-site WebSocket hijacking).
    const origin = req.headers.origin;
    const host = (this.opts.trustProxy && req.headers["x-forwarded-host"]) || req.headers.host;
    if (!origin || new URL(origin).host !== host) return null;
    const session = await validateSessionToken(readSessionFromCookieHeader(req.headers.cookie));
    if (!session) return null;
    return { role: "dashboard", userId: session.user.id, sessionId: session.sessionId };
  }

  private register(ws: WebSocket, info: Omit<DashboardClient, "ws" | "alive"> | Omit<OverlayClient, "ws" | "alive">) {
    const client = { ...info, ws, alive: true } as Client;
    const room = this.byUser.get(client.userId) ?? new Set<Client>();
    this.byUser.set(client.userId, room);

    // Enforce connection caps: the oldest duplicate is replaced (prevents socket leaks).
    const peers = [...room].filter((c) =>
      client.role === "dashboard" ? c.role === "dashboard" : c.role === "overlay" && c.overlayId === client.overlayId,
    );
    const cap = client.role === "dashboard" ? MAX_DASHBOARD_PER_USER : MAX_SOCKETS_PER_OVERLAY;
    if (peers.length >= cap) peers[0].ws.close(WS_CLOSE.REPLACED, "replaced");

    room.add(client);
    ws.on("pong", () => (client.alive = true));
    ws.on("message", (data) => {
      client.alive = true;
      try {
        const msg = JSON.parse(String(data));
        if (msg?.t === "ping") this.send(client, { t: "pong", ts: Number(msg.ts) || Date.now() });
      } catch {
        /* ignore malformed client messages */
      }
    });
    ws.on("close", () => {
      room.delete(client);
      if (room.size === 0) this.byUser.delete(client.userId);
      if (client.role === "overlay") this.pushPresence(client.userId);
    });
    ws.on("error", () => ws.terminate());

    this.send(client, {
      t: "hello",
      role: client.role,
      serverTime: new Date().toISOString(),
      ...(client.role === "overlay" ? { overlayId: client.overlayId, kind: client.kind } : {}),
    });
    if (client.role === "overlay") this.pushPresence(client.userId);
    else this.send(client, { t: "presence", overlays: this.presence(client.userId) });
  }

  private presence(userId: string) {
    const counts = new Map<string, number>();
    for (const c of this.byUser.get(userId) ?? []) {
      if (c.role === "overlay" && !c.preview) counts.set(c.overlayId, (counts.get(c.overlayId) ?? 0) + 1);
    }
    return [...counts].map(([overlayId, connections]) => ({ overlayId, connections }));
  }

  private pushPresence(userId: string) {
    const msg: ServerMessage = { t: "presence", overlays: this.presence(userId) };
    for (const c of this.byUser.get(userId) ?? []) if (c.role === "dashboard") this.send(c, msg);
  }

  private send(c: Client, msg: ServerMessage) {
    if (c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(msg));
  }

  private onBus(m: BusMessage) {
    const room = this.byUser.get(m.userId);
    switch (m.kind) {
      case "provider-control":
        this.opts.onProviderControl(m);
        return;
      case "event":
        // Every overlay receives the (small) event stream: since Milestone 2 any overlay can hold any
        // widget, and effects such as Audio Reactive Particles react to event energy.
        for (const c of room ?? []) this.send(c, { t: "event", event: m.event });
        return;
      case "config":
        for (const c of room ?? []) {
          if (c.role === "dashboard" || c.overlayId === m.overlayId)
            this.send(c, { t: "config", overlayId: m.overlayId, version: m.version });
        }
        return;
      case "command":
        for (const c of room ?? []) {
          if (c.role === "overlay" && (!m.overlayId || c.overlayId === m.overlayId))
            this.send(c, { t: "command", command: m.command });
        }
        return;
      case "token-revoked":
      case "overlay-deleted":
        for (const c of room ?? []) {
          if (c.role === "overlay" && c.overlayId === m.overlayId) c.ws.close(WS_CLOSE.TOKEN_REVOKED, "revoked");
        }
        return;
      case "provider-status":
        for (const c of room ?? []) if (c.role === "dashboard") this.send(c, { t: "provider", status: m.status });
        return;
      case "stats":
        for (const c of room ?? []) if (c.role === "dashboard") this.send(c, { t: "stats", reason: m.reason });
        return;
      case "session-revoked":
        for (const c of room ?? []) {
          if (c.role === "dashboard" && (!m.sessionId || c.sessionId === m.sessionId))
            c.ws.close(WS_CLOSE.UNAUTHORIZED, "session revoked");
        }
        return;
    }
  }

  /** Server-side heartbeat: terminate sockets that did not answer the previous ping. */
  private sweep() {
    for (const room of this.byUser.values()) {
      for (const c of room) {
        if (!c.alive) {
          c.ws.terminate();
          continue;
        }
        c.alive = false;
        c.ws.ping();
      }
    }
  }

  stats() {
    let dashboards = 0;
    let overlays = 0;
    for (const room of this.byUser.values())
      for (const c of room) {
        if (c.role === "dashboard") dashboards++;
        else overlays++;
      }
    return { users: this.byUser.size, dashboards, overlays };
  }

  async close() {
    clearInterval(this.heartbeat);
    for (const room of this.byUser.values()) for (const c of room) c.ws.close(WS_CLOSE.SERVER_SHUTDOWN, "shutdown");
    this.wss.close();
  }
}
