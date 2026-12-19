"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/dashboard/AuthCard";
import { api } from "@/components/dashboard/api";
import { Button, ErrorText, Field, Input } from "@/components/dashboard/ui";

function safeNext(): string {
  if (typeof window === "undefined") return "/dashboard";
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/dashboard") ? next : "/dashboard";
}

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/auth/login", { method: "POST", body: { email: f.get("email"), password: f.get("password") } });
      router.replace(safeNext());
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Đăng nhập"
      subtitle="Truy cập bảng điều khiển livestream của bạn."
      footer={
        <>
          Chưa có tài khoản?{" "}
          <Link href="/register" className="text-cyan hover:underline">
            Đăng ký
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Field label="Mật khẩu">
          <Input name="password" type="password" autoComplete="current-password" required />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" busy={busy} className="w-full">
          Đăng nhập
        </Button>
        <div className="text-right text-xs">
          <Link href="/forgot-password" className="text-muted hover:text-cyan">
            Quên mật khẩu?
          </Link>
        </div>
      </form>
    </AuthCard>
  );
}
