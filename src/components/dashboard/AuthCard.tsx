"use client";

import type { ReactNode } from "react";

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="font-display text-xs font-semibold uppercase tracking-[0.35em] text-cyan">Streamer</div>
          <div className="font-display text-3xl font-extrabold text-gradient">CONTROL CENTER</div>
          <div className="mt-1 text-[11px] uppercase tracking-[0.3em] text-muted">Gaming Neon Edition</div>
        </div>
        <div className="glass neon-border rounded-2xl p-7">
          <h1 className="font-display text-lg font-bold text-text">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </div>
    </div>
  );
}
