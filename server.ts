/**
 * Streamer Control Center – process entry point.
 *
 * Hosts on one port:
 *   • Next.js (Dashboard + Overlay pages + REST API)
 *   • Realtime Event Engine (WebSocket hub at /ws, provider manager, bus listener)
 *
 * The three systems only talk through the REST API, the PostgreSQL bus and WebSocket, so the
 * realtime engine can be split into its own service later.
 */
import "dotenv/config";
import { createServer } from "node:http";
import next from "next";
import { env } from "@/server/env";
import { log } from "@/server/log";
import { BusSubscriber } from "@/server/realtime/bus";
import { RealtimeHub } from "@/server/realtime/hub";
import { ProviderManager } from "@/server/events/manager";

const dev = process.env.NODE_ENV !== "production";
const port = Number(process.env.PORT ?? 3000);
const hostname = process.env.HOST ?? "0.0.0.0";

async function main() {
  const config = env(); // fail fast on invalid configuration
  const server = createServer();
  const app = next({ dev, httpServer: server, port, hostname: "localhost" });
  const handle = app.getRequestHandler();
  await app.prepare();
  const nextUpgrade = app.getUpgradeHandler();

  const bus = new BusSubscriber();
  const providers = new ProviderManager();
  const hub = new RealtimeHub(bus, {
    trustProxy: config.TRUST_PROXY === "true",
    onProviderControl: (m) => {
      const op = m.action === "connect" ? providers.start(m.userId, m.provider) : providers.stop(m.userId, m.provider);
      op.catch((err) => log.error("providers", "control failed", { err: String(err) }));
    },
  });
  (globalThis as { __sccHub?: RealtimeHub }).__sccHub = hub;

  server.on("request", (req, res) => {
    if (req.url === "/healthz") {
      res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ ok: true, realtime: hub.stats() }));
      return;
    }
    void handle(req, res);
  });
  hub.attach(server, (req, socket, head) => void nextUpgrade(req, socket, head));

  await bus.start();
  await providers.restore();

  server.listen(port, hostname, () => {
    log.info("server", `ready on http://${hostname}:${port} (${dev ? "development" : "production"})`);
  });

  const shutdown = async (signal: string) => {
    log.info("server", `${signal} received, shutting down`);
    await hub.close();
    await providers.stopAll();
    await bus.stop();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  log.error("server", "fatal", { err: err instanceof Error ? err.stack : String(err) });
  process.exit(1);
});
