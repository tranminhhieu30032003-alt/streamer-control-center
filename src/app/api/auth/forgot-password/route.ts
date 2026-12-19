import type { NextRequest } from "next/server";
import { db } from "@/server/db";
import { randomToken, sha256 } from "@/server/crypto";
import { sendEmail } from "@/server/email";
import { forgotSchema } from "@/server/auth/validation";
import { assertSameOrigin, clientIp, json, publicBaseUrl, rateLimit, readJson, route } from "@/server/http";

/** Always answers the same way whether or not the account exists (no user enumeration). */
export const POST = route(async (req: NextRequest) => {
  assertSameOrigin(req);
  rateLimit("forgot-ip", clientIp(req), 5, 60 * 60_000);
  const { email } = await readJson(req, forgotSchema);
  rateLimit("forgot-email", email, 3, 60 * 60_000);
  const user = await db().user.findUnique({ where: { email } });
  if (user) {
    const token = randomToken(32);
    await db().passwordResetToken.create({
      data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60_000) },
    });
    const link = `${publicBaseUrl(req)}/reset-password?token=${token}`;
    await sendEmail(
      user.email,
      "Đặt lại mật khẩu – Streamer Control Center",
      `Nhấn vào liên kết sau để đặt lại mật khẩu (hết hạn sau 30 phút):\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
    );
  }
  return json({ ok: true, message: "Nếu email tồn tại, liên kết đặt lại mật khẩu đã được gửi." });
});
