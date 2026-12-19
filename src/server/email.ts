import { env, isProd } from "./env";
import { log } from "./log";

/**
 * Transactional e-mail. Uses the Resend HTTP API when RESEND_API_KEY + EMAIL_FROM are set.
 * In development without a provider the message is printed to the server console.
 * Returns false when no delivery channel is available.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<boolean> {
  const { RESEND_API_KEY, EMAIL_FROM } = env();
  if (RESEND_API_KEY && EMAIL_FROM) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: EMAIL_FROM, to, subject, text }),
    });
    if (!res.ok) {
      log.error("email", "send failed", { status: res.status });
      return false;
    }
    return true;
  }
  if (!isProd()) {
    log.warn("email", "No e-mail provider configured – printing message (development only)", {
      to,
      subject,
      text,
    });
    return true;
  }
  log.error("email", "No e-mail provider configured (RESEND_API_KEY / EMAIL_FROM)");
  return false;
}
