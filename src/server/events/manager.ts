import type { ConnectionStatus } from "@/generated/prisma/client";
import type { ConnectionStatusName } from "@/lib/realtime/protocol";
import { db } from "../db";
import { log } from "../log";
import { publish } from "../realtime/bus";
import { ingestEvent } from "./processor";
import type { EventProvider } from "./provider";
import { createProvider } from "./registry";

/**
 * Runs long-lived provider connections inside the realtime engine process.
 * Desired state lives in ProviderConnection.enabled so connections are restored after a restart.
 */
export class ProviderManager {
  private running = new Map<string, EventProvider>();

  private key(userId: string, provider: string) {
    return `${userId}:${provider}`;
  }

  async restore() {
    const enabled = await db().providerConnection.findMany({ where: { enabled: true } });
    for (const c of enabled) await this.start(c.userId, c.provider);
    log.info("providers", "restored", { count: enabled.length });
  }

  async start(userId: string, providerId: string) {
    const key = this.key(userId, providerId);
    if (this.running.has(key)) return;
    const provider = createProvider(providerId);
    if (!provider) {
      await this.saveStatus(userId, providerId, "ERROR", "Provider chưa được hỗ trợ");
      return;
    }
    this.running.set(key, provider);
    provider.onStatus((status, error) => void this.saveStatus(userId, providerId, status, error));
    provider.onAny((raw) => {
      ingestEvent(userId, providerId, raw, { isDemo: provider.isDemo }).catch((err) =>
        log.error("providers", "ingest failed", { providerId, err: String(err) }),
      );
    });
    await provider.connect();
  }

  async stop(userId: string, providerId: string) {
    const key = this.key(userId, providerId);
    const provider = this.running.get(key);
    this.running.delete(key);
    if (provider) await provider.disconnect();
    else await this.saveStatus(userId, providerId, "DISCONNECTED");
  }

  async stopAll() {
    await Promise.all([...this.running.values()].map((p) => p.disconnect().catch(() => {})));
    this.running.clear();
  }

  /** Status writes are queued per user+provider so a late CONNECTING can never overwrite DEMO/CONNECTED. */
  private statusQueue = new Map<string, Promise<void>>();

  private saveStatus(userId: string, provider: string, status: ConnectionStatusName, error?: string): Promise<void> {
    const key = this.key(userId, provider);
    const next = (this.statusQueue.get(key) ?? Promise.resolve()).then(() => this.writeStatus(userId, provider, status, error));
    this.statusQueue.set(key, next);
    void next.then(() => {
      if (this.statusQueue.get(key) === next) this.statusQueue.delete(key);
    });
    return next;
  }

  private async writeStatus(userId: string, provider: string, status: ConnectionStatusName, error?: string) {
    try {
      const row = await db().providerConnection.update({
        where: { userId_provider: { userId, provider } },
        data: { status: status as ConnectionStatus, lastError: error ?? null },
      });
      await publish({
        kind: "provider-status",
        userId,
        status: {
          provider,
          status,
          enabled: row.enabled,
          lastError: row.lastError,
          updatedAt: row.updatedAt.toISOString(),
        },
      });
    } catch (err) {
      log.error("providers", "status save failed", { err: String(err) });
    }
  }
}
