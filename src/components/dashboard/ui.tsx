"use client";

import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-wide text-text">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("glass rounded-2xl p-5", className)}>
      {(title || actions) && (
        <header className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="font-display text-sm font-semibold uppercase tracking-[0.14em] text-muted">{title}</h2>}
          {actions}
        </header>
      )}
      {children}
    </section>
  );
}

type Variant = "primary" | "ghost" | "danger" | "outline";
export function Button({ variant = "primary", className, busy, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  const styles: Record<Variant, string> = {
    primary:
      "bg-gradient-to-r from-cyan to-blue text-bg font-semibold hover:brightness-110 shadow-[0_0_20px_-4px_rgb(0_229_255/0.6)]",
    outline: "border border-cyan/40 text-cyan hover:bg-cyan/10",
    ghost: "text-muted hover:text-text hover:bg-white/5",
    danger: "border border-red/40 text-red hover:bg-red/10",
  };
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-50",
        styles[variant],
        className,
      )}
    >
      {busy && <span className="h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-muted">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-line bg-bg/60 px-3 py-2 text-sm text-text outline-none transition placeholder:text-muted/60 focus:border-cyan/60 focus:shadow-[0_0_0_3px_rgb(0_229_255/0.12)]";

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cx(inputCls, props.className)} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={cx(inputCls, "appearance-none", props.className)} />;
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-3 text-left text-sm text-text"
    >
      <span className={cx("relative h-5 w-9 shrink-0 rounded-full transition", checked ? "bg-cyan/80" : "bg-line")}>
        <span className={cx("absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all", checked ? "left-4.5" : "left-0.5")} />
      </span>
      {label}
    </button>
  );
}

export type StatusTone = "ok" | "warn" | "off" | "demo" | "error" | "pending";

const toneStyles: Record<StatusTone, string> = {
  ok: "text-green border-green/30 bg-green/10",
  warn: "text-amber border-amber/30 bg-amber/10",
  off: "text-muted border-line bg-white/5",
  demo: "text-purple border-purple/30 bg-purple/10",
  error: "text-red border-red/30 bg-red/10",
  pending: "text-blue border-blue/30 bg-blue/10",
};
const dotStyles: Record<StatusTone, string> = {
  ok: "bg-green",
  warn: "bg-amber",
  off: "bg-muted",
  demo: "bg-purple",
  error: "bg-red",
  pending: "bg-blue",
};

export function StatusBadge({ tone, children, pulse }: { tone: StatusTone; children: ReactNode; pulse?: boolean }) {
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium", toneStyles[tone])}>
      <span className={cx("h-1.5 w-1.5 rounded-full", dotStyles[tone], pulse && "pulse-dot")} />
      {children}
    </span>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p className="rounded-lg border border-red/30 bg-red/10 px-3 py-2 text-sm text-red">{children}</p>;
}

export function DemoTag() {
  return <span className="rounded bg-purple/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-purple">Demo</span>;
}
