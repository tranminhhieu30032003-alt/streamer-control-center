"use client";

import { useEffect, useState, type FormEvent } from "react";
import { api } from "@/components/dashboard/api";
import { Button, Card, ErrorText, Field, Input, PageHeader, StatusBadge, Toggle } from "@/components/dashboard/ui";

interface Account {
  user: { id: string; email: string; displayName: string; createdAt: string };
  prefs: { performanceMode?: boolean; reducedMotion?: boolean };
}
interface SessionRow {
  id: string;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export default function SettingsPage() {
  const [account, setAccount] = useState<Account>();
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    api<Account>("/api/account").then(setAccount);
    api<{ sessions: SessionRow[] }>("/api/account/sessions").then((r) => setSessions(r.sessions));
  }, []);

  async function run(name: string, fn: () => Promise<string>) {
    setBusy(name);
    setMsg({});
    try {
      setMsg({ ok: await fn() });
    } catch (err) {
      setMsg({ err: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  function saveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const displayName = String(new FormData(e.currentTarget).get("displayName"));
    void run("profile", async () => {
      await api("/api/account", { method: "PATCH", body: { displayName } });
      return "Đã lưu hồ sơ.";
    });
  }

  function setPref(key: "performanceMode" | "reducedMotion", value: boolean) {
    setAccount((a) => (a ? { ...a, prefs: { ...a.prefs, [key]: value } } : a));
    void run("prefs", async () => {
      await api("/api/account", { method: "PATCH", body: { prefs: { [key]: value } } });
      return "Đã đồng bộ tùy chọn lên cloud.";
    });
  }

  function changePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    void run("password", async () => {
      await api("/api/account/password", {
        method: "POST",
        body: { currentPassword: f.get("currentPassword"), newPassword: f.get("newPassword") },
      });
      form.reset();
      const r = await api<{ sessions: SessionRow[] }>("/api/account/sessions");
      setSessions(r.sessions);
      return "Đã đổi mật khẩu. Các thiết bị khác đã bị đăng xuất.";
    });
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Tài khoản, bảo mật và tùy chọn cá nhân (lưu trên cloud, khôi phục khi đăng nhập thiết bị khác)." />
      <div className="mb-4 space-y-2">
        {msg.ok && <p className="rounded-lg border border-green/30 bg-green/10 px-3 py-2 text-sm text-green">{msg.ok}</p>}
        <ErrorText>{msg.err}</ErrorText>
      </div>
      {!account ? (
        <p className="text-sm text-muted">Đang tải…</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          <Card title="Hồ sơ">
            <form onSubmit={saveProfile} className="space-y-3">
              <Field label="Email">
                <Input value={account.user.email} readOnly disabled />
              </Field>
              <Field label="Tên hiển thị">
                <Input name="displayName" defaultValue={account.user.displayName} minLength={2} maxLength={40} required />
              </Field>
              <Button type="submit" busy={busy === "profile"}>
                Lưu
              </Button>
            </form>
          </Card>
          <Card title="Tùy chọn cá nhân">
            <div className="space-y-3">
              <Toggle checked={!!account.prefs.performanceMode} onChange={(v) => setPref("performanceMode", v)} label="Performance Mode (áp dụng cho overlay từ Milestone 2)" />
              <Toggle checked={!!account.prefs.reducedMotion} onChange={(v) => setPref("reducedMotion", v)} label="Giảm chuyển động trên Dashboard" />
            </div>
          </Card>
          <Card title="Đổi mật khẩu">
            <form onSubmit={changePassword} className="space-y-3">
              <Field label="Mật khẩu hiện tại">
                <Input name="currentPassword" type="password" required autoComplete="current-password" />
              </Field>
              <Field label="Mật khẩu mới" hint="Tối thiểu 8 ký tự">
                <Input name="newPassword" type="password" required minLength={8} maxLength={128} autoComplete="new-password" />
              </Field>
              <Button type="submit" busy={busy === "password"}>
                Đổi mật khẩu
              </Button>
            </form>
          </Card>
          <Card
            title="Thiết bị đang đăng nhập"
            actions={
              sessions.length > 1 && (
                <Button
                  variant="danger"
                  busy={busy === "sessions"}
                  onClick={() =>
                    run("sessions", async () => {
                      const r = await api<{ revoked: number }>("/api/account/sessions", { method: "DELETE" });
                      setSessions((s) => s.filter((x) => x.current));
                      return `Đã đăng xuất ${r.revoked} thiết bị khác.`;
                    })
                  }
                >
                  Đăng xuất thiết bị khác
                </Button>
              )
            }
          >
            <ul className="space-y-2 text-sm">
              {sessions.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.02] px-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate text-text">{s.userAgent ?? "Thiết bị không rõ"}</span>
                    <span className="text-xs text-muted">Hoạt động gần nhất: {new Date(s.lastSeenAt).toLocaleString("vi-VN")}</span>
                  </span>
                  {s.current && <StatusBadge tone="ok">Thiết bị này</StatusBadge>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}
