import { z } from "zod";

/**
 * Server-only environment. Never import this from client components.
 * Values are validated lazily so `next build` can run without a database.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  /** Public base URL used to build overlay links, e.g. https://overlay.example.com */
  APP_URL: z.string().url().optional(),
  /** 32-byte key (base64) used to encrypt overlay tokens at rest. */
  APP_ENCRYPTION_KEY: z
    .string()
    .refine((v) => Buffer.from(v, "base64").length === 32, "APP_ENCRYPTION_KEY must be 32 bytes, base64"),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /** Set to "true" behind a TLS-terminating proxy so client IPs / protocol are read from X-Forwarded-*. */
  TRUST_PROXY: z.enum(["true", "false"]).default("false"),
  /** Optional e-mail delivery for password reset (Resend HTTP API). */
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
});

export type ServerEnv = z.infer<typeof envSchema>;

let cached: ServerEnv | null = null;

export function env(): ServerEnv {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid server environment – ${issues}. See .env.example.`);
  }
  cached = parsed.data;
  return cached;
}

export const isProd = () => process.env.NODE_ENV === "production";
