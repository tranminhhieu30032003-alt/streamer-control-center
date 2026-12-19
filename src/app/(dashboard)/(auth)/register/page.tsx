"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthCard } from "@/components/dashboard/AuthCard";
import { api } from "@/components/dashboard/api";
import { Button, ErrorText, Field, Input } from "@/components/dashboard/ui";

export default function RegisterPage() {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get("password") !== f.get("confirm")) {
      setError("Mật khẩu nhập lại không khớp");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await api("/api/auth/register", {
        method: "POST",
        body: { displayName: f.get("displayName"), email: f.get("email"), password: f.get("password") },
      });
      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Tạo tài khoản"
      subtitle="Cấu hình overlay, preset và scene được lưu trên cloud theo tài khoản."
      footer={
        <>
          Đã có tài khoản?{" "}
          <Link href="/login" className="text-cyan hover:underline">
            Đăng nhập
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Tên hiển thị">
          <Input name="displayName" required minLength={2} maxLength={40} autoComplete="nickname" />
        </Field>
        <Field label="Email">
          <Input name="email" type="email" required autoComplete="email" />
        </Field>
        <Field label="Mật khẩu" hint="Tối thiểu 8 ký tự">
          <Input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </Field>
        <Field label="Nhập lại mật khẩu">
          <Input name="confirm" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
        </Field>
        <ErrorText>{error}</ErrorText>
        <Button type="submit" busy={busy} className="w-full">
          Tạo tài khoản
        </Button>
      </form>
    </AuthCard>
  );
}
