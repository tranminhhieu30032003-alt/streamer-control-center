"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/dashboard/AuthCard";
import { api } from "@/components/dashboard/api";
import { Button, ErrorText, Field, Input } from "@/components/dashboard/ui";

export default function ForgotPasswordPage() {
  const [error, setError] = useState<string>();
  const [done, setDone] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<{ message: string }>("/api/auth/forgot-password", { method: "POST", body: { email: f.get("email") } });
      setDone(r.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Quên mật khẩu"
      subtitle="Nhập email, chúng tôi sẽ gửi liên kết đặt lại mật khẩu (hết hạn sau 30 phút)."
      footer={<Link href="/login" className="text-cyan hover:underline">Quay lại đăng nhập</Link>}
    >
      {done ? (
        <p className="rounded-lg border border-green/30 bg-green/10 px-3 py-2 text-sm text-green">{done}</p>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <Input name="email" type="email" required autoComplete="email" />
          </Field>
          <ErrorText>{error}</ErrorText>
          <Button type="submit" busy={busy} className="w-full">
            Gửi liên kết
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
