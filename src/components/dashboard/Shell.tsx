"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { CURRENT_MILESTONE, NAV } from "./nav";
import { RealtimeProvider, useRealtime } from "./RealtimeProvider";
import { socketStatus } from "./status";
import { StatusBadge, cx } from "./ui";
import { api } from "./api";
import { VoiceProvider, useVoice } from "./voice/VoiceProvider";

export interface ShellUser {
  id: string;
  email: string;
  displayName: string;
}

export function DashboardShell({ user, children }: { user: ShellUser; children: ReactNode }) {
  return (
    <RealtimeProvider>
      <VoiceProvider>
        <div className="flex min-h-screen">
          <Sidebar user={user} />
          <main className="min-w-0 flex-1 px-5 py-6 lg:px-10 lg:py-8">{children}</main>
        </div>
      </VoiceProvider>
    </RealtimeProvider>
  );
}

function Sidebar({ user }: { user: ShellUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const { state } = useRealtime();
  const ws = socketStatus(state);
  const { state: voice } = useVoice();
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function logout() {
    setLoggingOut(true);
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    router.replace("/login");
    router.refresh();
  }

  return (
    <>
      <button
        className="glass fixed left-3 top-3 z-40 rounded-xl px-3 py-2 text-sm lg:hidden"
        onClick={() => setOpen((v) => !v)}
        aria-label="Mở menu"
      >
        ☰
      </button>
      <aside
        className={cx(
          "glass fixed inset-y-0 left-0 z-30 flex w-64 flex-col rounded-none border-y-0 border-l-0 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="px-5 pb-4 pt-6">
          <div className="font-display text-[11px] font-semibold uppercase tracking-[0.3em] text-cyan">Streamer</div>
          <div className="font-display text-lg font-extrabold leading-tight text-gradient">CONTROL CENTER</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.25em] text-muted">Gaming Neon Edition</div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {NAV.map((item) => {
            const active = item.href === "/dashboard" ? pathname === "/dashboard" : (pathname === item.href || pathname.startsWith(`${item.href}/`));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                className={cx(
                  "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition",
                  active ? "bg-cyan/10 text-cyan glow-cyan" : "text-muted hover:bg-white/5 hover:text-text",
                )}
              >
                <span className="w-4 text-center opacity-80">{item.icon}</span>
                <span className="flex-1 truncate">{item.label}</span>
                {item.milestone > CURRENT_MILESTONE && (
                  <span className="rounded bg-white/5 px-1.5 text-[9px] font-semibold text-muted">M{item.milestone}</span>
                )}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line px-4 py-4 text-xs">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-muted">Realtime</span>
            <StatusBadge tone={ws.tone} pulse={state === "reconnecting"}>
              {ws.label}
            </StatusBadge>
          </div>
          {voice.reading && (
            <div className="mb-3 flex items-center justify-between">
              <span className="text-muted">Giọng đọc</span>
              <StatusBadge tone="ok">Đang bật</StatusBadge>
            </div>
          )}
          <div className="truncate font-medium text-text">{user.displayName}</div>
          <div className="truncate text-muted">{user.email}</div>
          <button onClick={logout} disabled={loggingOut} className="mt-3 text-muted underline-offset-4 hover:text-pink hover:underline">
            Đăng xuất
          </button>
        </div>
      </aside>
    </>
  );
}
