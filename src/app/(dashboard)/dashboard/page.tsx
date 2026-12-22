"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";
import { api } from "@/components/dashboard/api";
import { EventRow } from "@/components/dashboard/EventRow";
import { useRealtime, useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import { providerStatus, socketStatus } from "@/components/dashboard/status";
import type { OverlayDTO, ProviderRow, StatsBucket, StatsDTO } from "@/components/dashboard/types";
import { Button, Card, PageHeader, StatusBadge, cx } from "@/components/dashboard/ui";
import { BRIDGE_STATUS } from "@/components/dashboard/voice/status";
import { useVoice } from "@/components/dashboard/voice/VoiceProvider";

export default function OverviewPage() {
  const { state, presence } = useRealtime();
  const [stats, setStats] = useState<StatsDTO>();
  const [events, setEvents] = useState<StreamEventDTO[]>([]);
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [showDemo, setShowDemo] = useState(false);
  const [resetting, setResetting] = useState(false);
  const statsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadStats = useCallback(() => api<StatsDTO>("/api/stats").then(setStats).catch(() => {}), []);

  useEffect(() => {
    void loadStats();
    api<{ events: StreamEventDTO[] }>("/api/events?limit=25").then((r) => setEvents(r.events)).catch(() => {});
    api<{ providers: ProviderRow[] }>("/api/connections").then((r) => setProviders(r.providers)).catch(() => {});
    api<{ overlays: OverlayDTO[] }>("/api/overlays").then((r) => setOverlays(r.overlays)).catch(() => {});
  }, [loadStats]);

  // Stats are recomputed at most once per second while events stream in.
  const scheduleStats = useCallback(() => {
    if (statsTimer.current) return;
    statsTimer.current = setTimeout(() => {
      statsTimer.current = null;
      void loadStats();
    }, 1000);
  }, [loadStats]);

  useRealtimeMessages((m) => {
    if (m.t === "event") {
      setEvents((prev) => [m.event, ...prev.filter((e) => e.id !== m.event.id)].slice(0, 25));
      scheduleStats();
    } else if (m.t === "stats") {
      void loadStats();
    } else if (m.t === "provider") {
      setProviders((prev) => prev.map((p) => (p.id === m.status.provider ? { ...p, ...m.status } : p)));
    }
  });

  async function newSession() {
    setResetting(true);
    await api("/api/live-session", { method: "POST" }).catch(() => {});
    await loadStats();
    setResetting(false);
  }

  const tiktok = providers.find((p) => p.id === "tiktok");
  const demo = providers.find((p) => p.id === "demo");
  const ws = socketStatus(state);
  const { bridge } = useVoice().state;
  const openOverlays = presence.filter((p) => p.connections > 0).length;
  const bucket: StatsBucket | undefined = stats ? (showDemo ? stats.demo : stats.real) : undefined;

  return (
    <>
      <PageHeader
        title="Overview"
        subtitle={
          stats ? (
            <>Phiên hiện tại bắt đầu lúc {new Date(stats.startedAt).toLocaleString("vi-VN")}. Dữ liệu demo luôn được tách khỏi số liệu LIVE thật.</>
          ) : (
            "Đang tải…"
          )
        }
        actions={
          <Button variant="outline" onClick={newSession} busy={resetting}>
            Bắt đầu phiên mới
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatusCard
          title="TikTok LIVE"
          badge={bridge !== "off" ? BRIDGE_STATUS[bridge] : tiktok ? providerStatus(tiktok.status) : { tone: "off", label: "Disconnected" }}
          note={
            demo?.status === "DEMO"
              ? "Demo Provider đang chạy – không phải kết nối thật."
              : bridge !== "off"
                ? "Bình luận lấy qua TikFinity Desktop trong tab này."
                : (tiktok?.pendingReason ?? "Chưa có nguồn kết nối.")
          }
          extra={demo?.status === "DEMO" ? providerStatus("DEMO") : undefined}
          href="/dashboard/connections"
        />
        <StatusCard
          title="Overlay"
          badge={openOverlays > 0 ? { tone: "ok", label: `${openOverlays}/${overlays.length} đang mở` } : { tone: "off", label: overlays.length ? "Chưa mở" : "Chưa tạo" }}
          note={`${overlays.length} overlay đã tạo. Số liệu theo kết nối thực tế từ trình duyệt/LIVE Studio.`}
          href="/dashboard/overlays"
        />
        <StatusCard title="WebSocket" badge={ws} note="Kết nối realtime của Dashboard tới Event Engine." />
        <StatusCard title="Music Player" badge={{ tone: "off", label: "Not implemented" }} note="Sẽ triển khai ở Milestone 4." href="/dashboard/music" />
      </div>

      <div className="mt-6 flex items-center gap-2 text-xs">
        <span className="text-muted">Thống kê:</span>
        {(["LIVE thật", "Demo"] as const).map((label, i) => (
          <button
            key={label}
            onClick={() => setShowDemo(i === 1)}
            className={cx(
              "rounded-full border px-3 py-1 transition",
              showDemo === (i === 1) ? "border-cyan/50 bg-cyan/10 text-cyan" : "border-line text-muted hover:text-text",
            )}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <Metric label="Gift" value={bucket?.gifts} accent="text-pink" />
        <Metric label="Giá trị quà" value={bucket?.giftValue} accent="text-purple" />
        <Metric label="Bình luận" value={bucket?.comments} accent="text-cyan" />
        <Metric label="Like" value={bucket?.likes} accent="text-pink" />
        <Metric label="Follow" value={bucket?.follows} accent="text-green" />
        <Metric label="Share" value={bucket?.shares} accent="text-blue" />
      </div>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card title="Sự kiện gần đây" className="xl:col-span-2">
          {events.length === 0 ? (
            <p className="text-sm text-muted">
              Chưa có sự kiện. Hãy thử <Link className="text-cyan hover:underline" href="/dashboard/simulator">Event Simulator</Link>.
            </p>
          ) : (
            <ul className="max-h-[420px] space-y-0.5 overflow-y-auto pr-1">
              {events.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </ul>
          )}
        </Card>
        <div className="space-y-4">
          <Card title={`Top người tặng quà${showDemo ? " (demo)" : ""}`}>
            {!bucket?.topGifters.length ? (
              <p className="text-sm text-muted">Chưa có quà trong phiên này.</p>
            ) : (
              <ol className="space-y-2">
                {bucket.topGifters.map((g, i) => (
                  <li key={g.username} className="flex items-center gap-3 text-sm">
                    <span className={cx("w-5 font-display font-bold", ["text-amber", "text-cyan", "text-pink"][i] ?? "text-muted")}>{i + 1}</span>
                    <span className="flex-1 truncate">{g.displayName ?? g.username}</span>
                    <span className="tabular-nums text-muted">{g.value > 0 ? `${g.value} pts` : `${g.gifts} quà`}</span>
                  </li>
                ))}
              </ol>
            )}
          </Card>
          <Card title="Tiến độ Goal">
            <p className="text-sm text-muted">Hệ thống Goal & Leaderboard sẽ triển khai ở Milestone 3.</p>
          </Card>
        </div>
      </div>
    </>
  );
}

function StatusCard({
  title,
  badge,
  note,
  extra,
  href,
}: {
  title: string;
  badge: { tone: Parameters<typeof StatusBadge>[0]["tone"]; label: string };
  note: string;
  extra?: { tone: Parameters<typeof StatusBadge>[0]["tone"]; label: string };
  href?: string;
}) {
  const body = (
    <div className="glass h-full rounded-2xl p-4 transition hover:border-cyan/20">
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-muted">{title}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        <StatusBadge tone={badge.tone} pulse={badge.tone === "warn"}>
          {badge.label}
        </StatusBadge>
        {extra && <StatusBadge tone={extra.tone}>{extra.label}</StatusBadge>}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-muted">{note}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function Metric({ label, value, accent }: { label: string; value?: number; accent: string }) {
  return (
    <div className="glass rounded-2xl px-4 py-3">
      <div className="text-[11px] uppercase tracking-wider text-muted">{label}</div>
      <div className={cx("mt-1 text-2xl font-bold tabular-nums", accent)}>{value === undefined ? "–" : value.toLocaleString("vi-VN")}</div>
    </div>
  );
}
