"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/dashboard/AuthCard";
import { api } from "@/components/dashboard/api";
import { Button, ErrorText, Field, Input } from "@/components/dashboard/ui";

export default function ResetPasswordPage() {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setError("Mật khẩu nhập lại không khớp");
      return;
    }
    const token = new URLSearchParams(window.location.search).get("token") ?? "";
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: { token, password: f.get("password") } });
      setDone(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Đặt lại mật khẩu" subtitle="Sau khi đổi, mọi thiết bị đang đăng nhập sẽ bị đăng xuất.">
      {done ? (
        <div className="space-y-4">
          <p className="rounded-lg border border-green/30 bg-green/10 px-3 py-2 text-sm text-green">Đã đổi mật khẩu.</p>
          <Link href="/login" className="block text-center text-cyan hover:underline">
            Đăng nhập
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự">
            <Input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          </Field>
          <Field label="Nhập lại mật khẩu">
            <Input name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" busy={busy} className="w-full">
            Đổi mật khẩu
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
