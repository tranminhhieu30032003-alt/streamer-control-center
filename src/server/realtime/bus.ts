import pg from "pg";
import type { BusMessage } from "@/lib/realtime/protocol";
import { db } from "../db";
import { env } from "../env";
import { log } from "../log";

/**
 * Internal message bus on PostgreSQL LISTEN/NOTIFY.
 *
 * The API layer (Next.js route handlers), the event processor and the WebSocket hub only
 * talk through this bus, so the realtime engine can later move to its own process / host
 * without code changes, and several instances stay in sync.
 */
export const BUS_CHANNEL = "scc_bus";
const MAX_PAYLOAD = 7900; // PostgreSQL NOTIFY limit is 8000 bytes

export async function publish(msg: BusMessage): Promise<void> {
  const payload = JSON.stringify(msg);
  if (Buffer.byteLength(payload) > MAX_PAYLOAD) {
    log.error("bus", "payload too large, dropped", { kind: msg.kind, bytes: payload.length });
    return;
  }
  await db().$executeRaw`SELECT pg_notify(${BUS_CHANNEL}, ${payload})`;
}

type Handler = (msg: BusMessage) => void;

/** Long-lived LISTEN connection with automatic reconnect. */
export class BusSubscriber {
  private client: pg.Client | null = null;
  private handlers = new Set<Handler>();
  private stopped = false;
  private retry = 0;

  on(fn: Handler) {
    this.handlers.add(fn);
    return () => this.handlers.delete(fn);
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    await this.client?.end().catch(() => {});
    this.client = null;
  }

  private async connect(): Promise<void> {
    const client = new pg.Client({ connectionString: env().DATABASE_URL });
    client.on("notification", (n) => {
      if (n.channel !== BUS_CHANNEL || !n.payload) return;
      try {
        const msg = JSON.parse(n.payload) as BusMessage;
        for (const h of this.handlers) h(msg);
      } catch (err) {
        log.error("bus", "bad payload", { err: String(err) });
      }
    });
    const onDown = (err?: unknown) => {
      if (this.client !== client) return;
      this.client = null;
      if (this.stopped) return;
      log.warn("bus", "listener disconnected, reconnecting", { err: err ? String(err) : undefined });
      this.scheduleReconnect();
    };
    client.on("error", onDown);
    client.on("end", () => onDown());
    try {
      await client.connect();
      await client.query(`LISTEN ${BUS_CHANNEL}`);
      this.client = client;
      this.retry = 0;
      log.info("bus", "listening");
    } catch (err) {
      log.error("bus", "connect failed", { err: String(err) });
      await client.end().catch(() => {});
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    this.retry += 1;
    const delay = Math.min(10_000, 250 * 2 ** this.retry);
    setTimeout(() => {
      if (!this.stopped) void this.connect();
    }, delay);
  }
}
