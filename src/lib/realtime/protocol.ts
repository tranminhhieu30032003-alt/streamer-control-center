import type { StreamEventDTO } from "@/lib/events/schema";
import type { OverlayKindName } from "@/lib/overlay/config";

/** Path of the WebSocket endpoint served by the realtime engine. */
export const WS_PATH = "/ws";

/** Close codes used by the realtime engine (4000-4999 is the application range). */
export const WS_CLOSE = {
  UNAUTHORIZED: 4401,
  TOKEN_REVOKED: 4403,
  REPLACED: 4409,
  SERVER_SHUTDOWN: 4503,
} as const;

export type ConnectionStatusName =
  | "DISCONNECTED"
  | "CONNECTING"
  | "CONNECTED"
  | "RECONNECTING"
  | "DEMO"
  | "ERROR";

export interface ProviderStatusDTO {
  provider: string;
  status: ConnectionStatusName;
  enabled: boolean;
  lastError: string | null;
  updatedAt: string;
}

export interface OverlayPresence {
  overlayId: string;
  connections: number;
}

/** Messages sent from server → client. */
export type ServerMessage =
  | { t: "hello"; role: "dashboard" | "overlay"; serverTime: string; overlayId?: string; kind?: OverlayKindName }
  | { t: "event"; event: StreamEventDTO }
  | { t: "config"; overlayId: string; version: number }
  | { t: "command"; command: OverlayCommand }
  | { t: "provider"; status: ProviderStatusDTO }
  | { t: "presence"; overlays: OverlayPresence[] }
  | { t: "stats"; reason: string }
  | { t: "pong"; ts: number };

/** Messages sent from client → server (kept intentionally tiny; commands go through the HTTP API). */
export type ClientMessage = { t: "ping"; ts: number };

/** Commands the dashboard can push to overlays in realtime. */
export type OverlayCommand =
  | { type: "clear-queue" }
  | { type: "reload" };

/**
 * Messages carried on the internal bus (PostgreSQL LISTEN/NOTIFY) between the API layer,
 * the event processor and the WebSocket hub. Always scoped to one user.
 */
export type BusMessage =
  | { kind: "event"; userId: string; event: StreamEventDTO }
  | { kind: "config"; userId: string; overlayId: string; version: number }
  | { kind: "command"; userId: string; overlayId?: string; command: OverlayCommand }
  | { kind: "token-revoked"; userId: string; overlayId: string; tokenHash?: string }
  | { kind: "overlay-deleted"; userId: string; overlayId: string }
  | { kind: "provider-control"; userId: string; provider: string; action: "connect" | "disconnect" }
  | { kind: "provider-status"; userId: string; status: ProviderStatusDTO }
  | { kind: "stats"; userId: string; reason: string }
  | { kind: "session-revoked"; userId: string; sessionId?: string };

export function parseServerMessage(raw: string): ServerMessage | null {
  try {
    const msg = JSON.parse(raw) as ServerMessage;
    return msg && typeof msg === "object" && typeof msg.t === "string" ? msg : null;
  } catch {
    return null;
  }
}
