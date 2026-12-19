"use client";

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";

export interface GiftAlertsHandle {
  push: (e: StreamEventDTO) => void;
  clear: () => void;
}

const MAX_QUEUE = 50;

/**
 * Basic gift alert (Milestone 1): one alert at a time from a bounded FIFO queue, so alerts
 * never overlap. Effects library, tiers, combo merge and priority arrive in Milestone 3.
 */
export const GiftAlerts = forwardRef<GiftAlertsHandle, { durationMs: number }>(function GiftAlerts({ durationMs }, ref) {
  const queue = useRef<StreamEventDTO[]>([]);
  const [current, setCurrent] = useState<StreamEventDTO | null>(null);
  const [leaving, setLeaving] = useState(false);
  const busy = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Read at scheduling time so a duration change applies to the next alert immediately.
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

  useImperativeHandle(
    ref,
    () => ({
      push(e) {
        if (queue.current.length >= MAX_QUEUE) queue.current.shift();
        queue.current.push(e);
        if (!busy.current) next();
      },
      clear() {
        queue.current = [];
        for (const t of timers.current) clearTimeout(t);
        timers.current = [];
        busy.current = false;
        setCurrent(null);
      },
    }),
    [next],
  );

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  if (!current) return null;
  const d = current.data as { giftName?: string; quantity?: number };
  const name = current.viewer?.displayName ?? current.viewer?.username ?? "";
  return (
    <div className="gift-wrap" data-testid="gift-alert">
      <div key={current.id} data-event-id={current.id} className={`gift-card${leaving ? " out" : ""}`}>
        {current.isDemo && <span className="demo-tag">DEMO</span>}
        <div className="gift-avatar">
          {current.viewer?.avatarUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={current.viewer.avatarUrl} alt="" referrerPolicy="no-referrer" />
          ) : (
            name.slice(0, 1).toUpperCase()
          )}
        </div>
        <div>
          <div className="gift-user">{name}</div>
          <div className="gift-name">{d.giftName}</div>
        </div>
        <div className="gift-qty">x{d.quantity}</div>
      </div>
    </div>
  );
});
