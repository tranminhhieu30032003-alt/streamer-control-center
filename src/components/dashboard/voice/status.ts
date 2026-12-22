import type { StatusTone } from "../ui";
import type { LogStatus } from "./controller";
import type { BridgeState } from "./tikfinity-bridge";

export const BRIDGE_STATUS: Record<BridgeState, { tone: StatusTone; label: string }> = {
  off: { tone: "off", label: "Chưa kết nối" },
  connecting: { tone: "pending", label: "Đang kết nối" },
  waiting: { tone: "warn", label: "Đã thấy TikFinity, chờ LIVE" },
  live: { tone: "ok", label: "Đang nhận LIVE" },
  retrying: { tone: "warn", label: "Chưa thấy TikFinity, đang thử lại" },
};

export const LOG_STATUS: Record<LogStatus, { tone: StatusTone; label: string }> = {
  waiting: { tone: "pending", label: "Đang chờ" },
  speaking: { tone: "ok", label: "Đang đọc" },
  done: { tone: "off", label: "Đã đọc" },
  failed: { tone: "error", label: "Chưa đọc hết" },
  dropped: { tone: "off", label: "Bỏ qua: quá nhiều" },
  demo: { tone: "off", label: "Bỏ qua: Demo" },
  "blocked-user": { tone: "off", label: "Bỏ qua: người bị chặn" },
  "blocked-word": { tone: "off", label: "Bỏ qua: từ bị chặn" },
  empty: { tone: "off", label: "Bỏ qua: không có chữ" },
  repeat: { tone: "off", label: "Bỏ qua: lặp lại" },
  cooldown: { tone: "off", label: "Bỏ qua: gửi quá nhanh" },
};
