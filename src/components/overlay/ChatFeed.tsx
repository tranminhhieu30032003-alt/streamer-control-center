"use client";

import type { StreamEventDTO } from "@/lib/events/schema";
import type { OverlayKindName } from "@/lib/overlay/config";

/** Basic chat feed (Milestone 1). Text is rendered as React text nodes – never as HTML (XSS-safe). */
export function ChatFeed({ events, kind }: { events: StreamEventDTO[]; kind: OverlayKindName }) {
  const shown = kind === "CHAT" ? events : events.filter((e) => e.type === "CHAT");
  return (
    <div className="chat-wrap" data-testid="chat-feed">
      {shown.map((e) => {
        const d = e.data as { message?: string; giftName?: string; quantity?: number };
        const cls = e.type === "FOLLOW" ? "follow" : e.type === "GIFT" ? "gift" : "";
        const text =
          e.type === "CHAT" ? d.message : e.type === "FOLLOW" ? "đã theo dõi" : `tặng ${d.giftName} x${d.quantity}`;
        return (
          <div key={e.id} className={`chat-line ${cls}`}>
            <span className="chat-user">{e.viewer?.displayName ?? e.viewer?.username}</span>
            <span className="chat-msg">{text}</span>
            {e.isDemo && <span className="chat-demo">DEMO</span>}
          </div>
        );
      })}
    </div>
  );
}
