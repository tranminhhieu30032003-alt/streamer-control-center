import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

/**
 * One PrismaClient per process. The custom server (realtime engine) and Next.js route
 * handlers run in the same Node process, so the instance is shared through globalThis
 * to avoid exhausting the connection pool in development hot reloads.
 */
const g = globalThis as unknown as { __sccPrisma?: PrismaClient };

export function db(): PrismaClient {
  if (!g.__sccPrisma) {
    const adapter = new PrismaPg({ connectionString: env().DATABASE_URL, max: 10 });
    g.__sccPrisma = new PrismaClient({ adapter });
  }
  return g.__sccPrisma;
}
