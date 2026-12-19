"use client";

import type { StreamEventDTO } from "@/lib/events/schema";
import { DemoTag, cx } from "./ui";

const TYPE_STYLE: Record<string, { icon: string; cls: string }> = {
  GIFT: { icon: "✦", cls: "text-pink" },
  CHAT: { icon: "☰", cls: "text-cyan" },
  FOLLOW: { icon: "+", cls: "text-green" },
  LIKE: { icon: "♥", cls: "text-pink" },
  SHARE: { icon: "↗", cls: "text-blue" },
};

export function describeEvent(e: StreamEventDTO): string {
  const d = e.data as Record<string, unknown>;
  switch (e.type) {
    case "GIFT":
      return `tặng ${String(d.giftName)} x${String(d.quantity)}`;
    case "CHAT":
      return String(d.message ?? "");
    case "FOLLOW":
      return "đã theo dõi";
    case "LIKE":
      return `thả ${String(d.count)} tim`;
    case "SHARE":
      return "đã chia sẻ LIVE";
    case "VIEWER_COUNT":
      return `${String(d.count)} người xem`;
    default:
      return e.type.toLowerCase();
  }
}

export function EventRow({ e }: { e: StreamEventDTO }) {
  const s = TYPE_STYLE[e.type] ?? { icon: "•", cls: "text-muted" };
  return (
    <li className="fade-up flex items-start gap-3 rounded-xl px-2 py-2 hover:bg-white/[0.03]">
      <span className={cx("mt-0.5 w-4 text-center font-bold", s.cls)}>{s.icon}</span>
      <div className="min-w-0 flex-1 text-sm">
        <span className="font-semibold text-text">{e.viewer?.displayName ?? e.viewer?.username ?? "—"}</span>{" "}
        <span className="break-words text-muted">{describeEvent(e)}</span>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {e.isDemo && <DemoTag />}
        <time className="text-[11px] tabular-nums text-muted">
          {new Date(e.occurredAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
        </time>
      </div>
    </li>
  );
}
