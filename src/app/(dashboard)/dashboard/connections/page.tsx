"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/components/dashboard/api";
import { useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import { providerStatus } from "@/components/dashboard/status";
import type { ProviderRow } from "@/components/dashboard/types";
import { Button, Card, ErrorText, PageHeader, StatusBadge } from "@/components/dashboard/ui";
import { BRIDGE_STATUS } from "@/components/dashboard/voice/status";
import { useVoice } from "@/components/dashboard/voice/VoiceProvider";

export default function ConnectionsPage() {
  const [providers, setProviders] = useState<ProviderRow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const bridge = BRIDGE_STATUS[useVoice().state.bridge];

  useEffect(() => {
    api<{ providers: ProviderRow[] }>("/api/connections").then((r) => setProviders(r.providers));
  }, []);

  useRealtimeMessages((m) => {
    if (m.t === "provider") setProviders((l) => l.map((p) => (p.id === m.status.provider ? { ...p, ...m.status } : p)));
  });

  async function toggle(p: ProviderRow) {
    setBusy(p.id);
    setError(undefined);
    const action = p.enabled ? "disconnect" : "connect";
    try {
      await api("/api/connections", { method: "POST", body: { provider: p.id, action } });
      setProviders((l) => l.map((x) => (x.id === p.id ? { ...x, enabled: !p.enabled } : x)));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Event Connections"
        subtitle="Nguồn sự kiện đi qua Event Adapter Layer chung (connect / disconnect / reconnect, chống trùng theo event ID, chuẩn hóa dữ liệu). Trạng thái hiển thị là trạng thái thật của Event Engine."
      />
      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        {providers.map((p) => {
          const st = providerStatus(p.status);
          return (
            <Card key={p.id} title={p.name} actions={p.managedAt ? <StatusBadge tone={bridge.tone}>{bridge.label}</StatusBadge> : p.available ? <StatusBadge tone={st.tone} pulse={p.status === "RECONNECTING"}>{st.label}</StatusBadge> : <StatusBadge tone="off">Chờ tích hợp</StatusBadge>}>
              <p className="text-sm text-muted">{p.description}</p>
              {p.lastError && <p className="mt-2 text-xs text-red">Lỗi: {p.lastError}</p>}
              {p.managedAt ? (
                <Link href={p.managedAt} className="mt-4 inline-block text-sm text-cyan hover:underline">
                  Mở phần kết nối
                </Link>
              ) : p.available ? (
                <Button className="mt-4" variant={p.enabled ? "danger" : "primary"} busy={busy === p.id} onClick={() => toggle(p)}>
                  {p.enabled ? "Ngắt kết nối" : "Kết nối"}
                </Button>
              ) : (
                <p className="mt-4 rounded-lg border border-line bg-white/[0.02] px-3 py-2 text-xs text-muted">{p.pendingReason}</p>
              )}
            </Card>
          );
        })}
      </div>
      <div className="mt-3">
        <ErrorText>{error}</ErrorText>
      </div>
      <Card title="Tình trạng tích hợp TikTok LIVE" className="mt-6">
        <div className="space-y-2 text-sm text-muted">
          <p>
            TikTok hiện chưa cung cấp API sự kiện LIVE công khai cho ứng dụng bên thứ ba. Các thư viện/dịch vụ hiện có (ví dụ tiktok-live-connector, Euler Stream) là bên thứ ba không chính thức – bạn cần tự đánh giá điều khoản sử dụng trước khi chọn.
          </p>
          <p>
            Ứng dụng này không bao giờ yêu cầu mật khẩu hay cookie TikTok của bạn. Adapter thật sẽ được viết ở Milestone 5 cho nguồn bạn chọn, chỉ cần tên kênh (uniqueId) và, nếu dịch vụ yêu cầu, API key lưu ở biến môi trường phía server.
          </p>
          <p>Hiện bình luận thật đi qua TikFinity Desktop trên máy của bạn. Kết nối trực tiếp TikTok LIVE vẫn là Disconnected; Demo Provider chỉ hiển thị là Demo Mode.</p>
        </div>
      </Card>
    </>
  );
}
