"use client";

import { useState, type FormEvent } from "react";
import type { StreamEventDTO } from "@/lib/events/schema";
import { api } from "@/components/dashboard/api";
import { EventRow } from "@/components/dashboard/EventRow";
import { useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import { Button, Card, ErrorText, Field, Input, PageHeader } from "@/components/dashboard/ui";

type SimBody = { type: string; giftName?: string; quantity?: number; message?: string; repeat?: number };

const GIFT_TESTS: { label: string; body: SimBody }[] = [
  { label: "Test Rose", body: { type: "GIFT", giftName: "Rose", quantity: 1 } },
  { label: "Test Galaxy", body: { type: "GIFT", giftName: "Galaxy", quantity: 1 } },
  { label: "Test Multiple Gifts", body: { type: "GIFT", giftName: "Heart", quantity: 3, repeat: 5 } },
  { label: "Test Legendary Gift", body: { type: "GIFT", giftName: "Legendary", quantity: 1 } },
  { label: "Test Gift Combo (x10)", body: { type: "GIFT", giftName: "Rose", quantity: 1, repeat: 10 } },
];

const OTHER_TESTS: { label: string; body: SimBody }[] = [
  { label: "Test Follow", body: { type: "FOLLOW" } },
  { label: "Test Like", body: { type: "LIKE", quantity: 15 } },
  { label: "Test Share", body: { type: "SHARE" } },
];

export default function SimulatorPage() {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string>();
  const [log, setLog] = useState<StreamEventDTO[]>([]);

  useRealtimeMessages((m) => {
    if (m.t === "event" && m.event.isDemo) setLog((l) => [m.event, ...l].slice(0, 30));
  });

  async function send(label: string, body: SimBody) {
    setBusy(label);
    setError(undefined);
    try {
      await api("/api/simulator", { method: "POST", body });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function chat(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const message = String(f.get("message") ?? "").trim();
    void send("chat", { type: "CHAT", ...(message ? { message } : {}) });
  }

  return (
    <>
      <PageHeader
        title="Event Simulator"
        subtitle="Tạo sự kiện giả lập để thử overlay. Mọi sự kiện ở đây đều gắn nhãn DEMO, đi qua đúng pipeline thật (processor → bus → WebSocket) và không tính vào thống kê LIVE."
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <div className="space-y-4">
          <Card title="Gift">
            <div className="flex flex-wrap gap-2">
              {GIFT_TESTS.map((t) => (
                <Button key={t.label} variant="outline" busy={busy === t.label} onClick={() => send(t.label, t.body)}>
                  {t.label}
                </Button>
              ))}
            </div>
            <p className="mt-3 text-xs text-muted">Hiệu ứng Gift Alert đầy đủ (Rose, Galaxy, Legendary…), combo và hàng đợi ưu tiên sẽ có ở Milestone 3. Hiện overlay hiển thị alert cơ bản.</p>
          </Card>
          <Card title="Chat">
            <form onSubmit={chat} className="flex gap-2">
              <Field label="Nội dung (để trống = ngẫu nhiên)">
                <Input name="message" maxLength={500} placeholder="GG! Pha xử lý quá đỉnh" />
              </Field>
              <Button type="submit" className="self-end" busy={busy === "chat"}>
                Test Chat
              </Button>
            </form>
          </Card>
          <Card title="Tương tác khác">
            <div className="flex flex-wrap gap-2">
              {OTHER_TESTS.map((t) => (
                <Button key={t.label} variant="outline" busy={busy === t.label} onClick={() => send(t.label, t.body)}>
                  {t.label}
                </Button>
              ))}
            </div>
          </Card>
          <ErrorText>{error}</ErrorText>
        </div>
        <Card title="Sự kiện demo vừa phát">
          {log.length === 0 ? (
            <p className="text-sm text-muted">Chưa có. Sự kiện hiện ở đây khi Event Engine phát lại qua WebSocket.</p>
          ) : (
            <ul className="max-h-[520px] space-y-0.5 overflow-y-auto">
              {log.map((e) => (
                <EventRow key={e.id} e={e} />
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
