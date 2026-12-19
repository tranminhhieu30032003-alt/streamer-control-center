import type { SocketState } from "@/lib/realtime/client";
import type { ConnectionStatusName } from "@/lib/realtime/protocol";
import type { StatusTone } from "./ui";

export function socketStatus(s: SocketState): { tone: StatusTone; label: string } {
  switch (s) {
    case "open":
      return { tone: "ok", label: "Connected" };
    case "connecting":
      return { tone: "pending", label: "Connecting" };
    case "reconnecting":
      return { tone: "warn", label: "Reconnecting" };
    case "unauthorized":
      return { tone: "error", label: "Error" };
    default:
      return { tone: "off", label: "Disconnected" };
  }
}

export function providerStatus(s: ConnectionStatusName): { tone: StatusTone; label: string } {
  switch (s) {
    case "CONNECTED":
      return { tone: "ok", label: "Connected" };
    case "CONNECTING":
      return { tone: "pending", label: "Connecting" };
    case "RECONNECTING":
      return { tone: "warn", label: "Reconnecting" };
    case "DEMO":
      return { tone: "demo", label: "Demo Mode" };
    case "ERROR":
      return { tone: "error", label: "Error" };
    default:
      return { tone: "off", label: "Disconnected" };
  }
}
