"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";
import type { ElementOf } from "@/lib/overlay/elements";
import { rgba } from "../effects/color";
import { useLive } from "../LiveBus";
import { useRender } from "../RenderContext";
import { ensureFont, fontStack } from "./fonts";

const SAMPLE_GIFT: StreamEventDTO = {
  id: "sample",
  type: "GIFT",
  provider: "sample",
  externalId: "sample",
  isDemo: true,
  occurredAt: new Date(0).toISOString(),
  viewer: { username: "player_123", displayName: "PLAYER_123" },
  data: { giftName: "Rose", quantity: 10 },
};

const MAX_QUEUE = 50;

/** Gift alert widget: bounded FIFO queue, one alert at a time (full tiers/combos in Milestone 3). */
export function GiftAlertWidget({ el, durationMs, showDemo }: { el: ElementOf<"gift-alert">; durationMs: number; showDemo: boolean }) {
  const { editor } = useRender();
  const queue = useRef<StreamEventDTO[]>([]);
  const [current, setCurrent] = useState<StreamEventDTO | null>(null);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const duration = useRef(durationMs);
  useEffect(() => {
    duration.current = durationMs;
  }, [durationMs]);

  const next = useCallback(function showNext() {
    timers.current = [];
    const e = queue.current.shift();
    if (!e) {
      busy.current = false;
      setCurrent(null);
      return;
    }
    busy.current = true;
    setLeaving(false);
    setCurrent(e);
    const ms = duration.current;
    timers.current.push(setTimeout(() => setLeaving(true), Math.max(600, ms - 350)));
    timers.current.push(setTimeout(showNext, ms));
  }, []);

  useLive((s) => {
    if (s.kind === "clear") {
      queue.current = [];
      timers.current.forEach(clearTimeout);
      timers.current = [];
      busy.current = false;
      setCurrent(null);
      return;
    }
    if (s.event.type !== "GIFT" || (s.event.isDemo && !showDemo)) return;
    if (queue.current.length >= MAX_QUEUE) queue.current.shift();
    queue.current.push(s.event);
    if (!busy.current) next();
  });
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const shown = current ?? (editor ? SAMPLE_GIFT : null);
  if (!shown) return null;
  const d = shown.data as { giftName?: string; quantity?: number };
  const name = shown.viewer?.displayName ?? shown.viewer?.username ?? "";
  const style = { "--a1": el.props.accent, "--a2": el.props.accent2 } as CSSProperties;
  return (
    <div className="ov-gift" data-testid="gift-alert" style={style}>
      <div key={shown.id} data-event-id={shown.id} className={`ov-gift-card${leaving ? " out" : ""}`}>
        {shown.isDemo && <span className="ov-demo-tag">{shown.id === "sample" ? "XEM TRƯỚC" : "DEMO"}</span>}
        <div className="ov-gift-avatar">
          {shown.viewer?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shown.viewer.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            name.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="ov-gift-text">
          <div className="ov-gift-user">{name}</div>
          <div className="ov-gift-name">{d.giftName}</div>
        </div>
        <div className="ov-gift-qty">x{d.quantity}</div>
      </div>
    </div>
  );
}

const SAMPLE_CHAT: StreamEventDTO[] = [
  { id: "s1", type: "CHAT", provider: "sample", externalId: "s1", isDemo: true, occurredAt: "", viewer: { username: "viewer_01" }, data: { message: "GG! Pha xử lý quá đỉnh 🔥" } },
  { id: "s2", type: "FOLLOW", provider: "sample", externalId: "s2", isDemo: true, occurredAt: "", viewer: { username: "new_fan" }, data: {} },
  { id: "s3", type: "CHAT", provider: "sample", externalId: "s3", isDemo: true, occurredAt: "", viewer: { username: "pro_gamer" }, data: { message: "Leo rank thôi!" } },
];

/** Chat widget. Text is rendered as React text nodes – never HTML (XSS-safe). */
export function ChatWidget({ el, showDemo }: { el: ElementOf<"chat">; showDemo: boolean }) {
  const { editor } = useRender();
  const [lines, setLines] = useState<StreamEventDTO[]>([]);
  const max = el.props.maxLines;
  useLive((s) => {
    if (s.kind !== "event") return;
    const e = s.event;
    if (e.isDemo && !showDemo) return;
    if (e.type === "CHAT" || e.type === "FOLLOW" || e.type === "GIFT") setLines((l) => [...l, e].slice(-max));
  });
  const shown = lines.length === 0 && editor ? SAMPLE_CHAT : lines.slice(-max);
  const style = { "--a1": el.props.accent, fontSize: el.props.fontSize } as CSSProperties;
  return (
    <div className="ov-chat" data-testid="chat-feed" style={style}>
      {shown.map((e) => {
        const d = e.data as { message?: string; giftName?: string; quantity?: number };
        const cls = e.type === "FOLLOW" ? "follow" : e.type === "GIFT" ? "gift" : "";
        const text = e.type === "CHAT" ? d.message : e.type === "FOLLOW" ? "đã theo dõi" : `tặng ${d.giftName} x${d.quantity}`;
        return (
          <div key={e.id} className={`ov-chat-line ${cls}`} style={{ background: `rgba(8,11,18,${el.props.background})` }}>
            <span className="ov-chat-user">{e.viewer?.displayName ?? e.viewer?.username}</span>
            <span className="ov-chat-msg">{text}</span>
            {e.isDemo && <span className="ov-chat-demo">{e.provider === "sample" ? "MẪU" : "DEMO"}</span>}
          </div>
        );
      })}
    </div>
  );
}

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function CountdownWidget({ el }: { el: ElementOf<"countdown"> }) {
  const { endsAt, label, doneText, color, accent, font } = el.props;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => ensureFont(font), [font]);
  useEffect(() => {
    if (!endsAt) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [endsAt]);
  const left = endsAt ? new Date(endsAt).getTime() - now : null;
  const text = left === null ? "--:--" : left <= 0 ? doneText : fmt(left);
  return (
    <div className="ov-count" style={{ color, fontFamily: fontStack(font) }} data-testid="countdown">
      {label && <div className="ov-count-label">{label}</div>}
      <div className="ov-count-time" style={{ textShadow: `0 0 4cqh ${rgba(accent, 0.8)}, 0 0 12cqh ${rgba(accent, 0.45)}` }}>
        {text}
      </div>
    </div>
  );
}
