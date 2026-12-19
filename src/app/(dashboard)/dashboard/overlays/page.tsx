"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { KIND_LABEL, OVERLAY_KINDS, RESOLUTION_PRESETS, type OverlayKindName } from "@/lib/overlay/config";
import { api } from "@/components/dashboard/api";
import { OverlayPreview } from "@/components/dashboard/OverlayPreview";
import { useRealtime, useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import type { OverlayDTO } from "@/components/dashboard/types";
import { Button, Card, ErrorText, Field, Input, PageHeader, Select, StatusBadge, cx } from "@/components/dashboard/ui";

const KIND_NOTE: Partial<Record<OverlayKindName, string>> = {
  GOAL: "Renderer Goal sẽ có ở Milestone 3 – URL đã sẵn sàng và tự cập nhật khi renderer ra mắt.",
  MUSIC: "Renderer Music Visualizer sẽ có ở Milestone 4.",
};

type ListResponse = { baseUrl: string; overlays: OverlayDTO[] };
type OneResponse = { baseUrl: string; overlay: OverlayDTO };

export default function OverlayStudioPage() {
  const { presence } = useRealtime();
  const [baseUrl, setBaseUrl] = useState("");
  const [overlays, setOverlays] = useState<OverlayDTO[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    api<ListResponse>("/api/overlays").then((r) => {
      setBaseUrl(r.baseUrl);
      setOverlays(r.overlays);
      setSelected((s) => s ?? r.overlays[0]?.id ?? null);
      setLoaded(true);
    });
  }, []);

  useRealtimeMessages((m) => {
    if (m.t === "config") {
      setOverlays((list) => list.map((o) => (o.id === m.overlayId && o.version < m.version ? { ...o, version: m.version } : o)));
    }
  });

  function upsert(o: OverlayDTO) {
    setOverlays((list) => (list.some((x) => x.id === o.id) ? list.map((x) => (x.id === o.id ? o : x)) : [...list, o]));
  }

  const current = overlays.find((o) => o.id === selected) ?? null;

  return (
    <>
      <PageHeader
        title="Overlay Studio"
        subtitle="Tạo overlay, thiết kế bằng Studio kéo-thả, rồi lấy URL HTTPS riêng để thêm vào TikTok LIVE Studio (nguồn Link/Browser)."
      />
      <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
        <div className="space-y-4">
          <CreateOverlay
            onCreated={(r) => {
              setBaseUrl(r.baseUrl);
              upsert(r.overlay);
              setSelected(r.overlay.id);
            }}
          />
          <Card title={`Overlay của bạn (${overlays.length})`}>
            {!loaded ? (
              <p className="text-sm text-muted">Đang tải…</p>
            ) : overlays.length === 0 ? (
              <p className="text-sm text-muted">Chưa có overlay nào.</p>
            ) : (
              <ul className="space-y-1">
                {overlays.map((o) => {
                  const live = presence.find((p) => p.overlayId === o.id)?.connections ?? 0;
                  return (
                    <li key={o.id}>
                      <button
                        onClick={() => setSelected(o.id)}
                        className={cx(
                          "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition",
                          selected === o.id ? "bg-cyan/10 text-cyan" : "hover:bg-white/5",
                        )}
                      >
                        <span className="flex-1 truncate">
                          <span className="font-medium">{o.name}</span>
                          <span className="block text-[11px] text-muted">
                            {KIND_LABEL[o.kind]} · {o.width}×{o.height}
                          </span>
                        </span>
                        {!o.urlPath ? (
                          <StatusBadge tone="error">Đã thu hồi</StatusBadge>
                        ) : live > 0 ? (
                          <StatusBadge tone="ok">{live} đang mở</StatusBadge>
                        ) : (
                          <StatusBadge tone="off">Chưa mở</StatusBadge>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
        {current ? (
          <OverlayDetail
            key={current.id}
            overlay={current}
            baseUrl={baseUrl}
            live={presence.find((p) => p.overlayId === current.id)?.connections ?? 0}
            onChange={upsert}
            onDeleted={() => {
              setOverlays((l) => l.filter((o) => o.id !== current.id));
              setSelected(null);
            }}
          />
        ) : (
          <Card>
            <p className="text-sm text-muted">Tạo hoặc chọn một overlay để xem URL và bản xem trước.</p>
          </Card>
        )}
      </div>
    </>
  );
}

function CreateOverlay({ onCreated }: { onCreated: (r: OneResponse) => void }) {
  const [kind, setKind] = useState<OverlayKindName>("ALL_IN_ONE");
  const [res, setRes] = useState<string>("portrait");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const preset = RESOLUTION_PRESETS.find((p) => p.id === res);
    const width = preset ? preset.width : Number(f.get("width"));
    const height = preset ? preset.height : Number(f.get("height"));
    setBusy(true);
    setError(undefined);
    try {
      const r = await api<OneResponse>("/api/overlays", {
        method: "POST",
        body: { kind, name: String(f.get("name") || KIND_LABEL[kind]), width, height },
      });
      onCreated(r);
      e.currentTarget?.reset();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Tạo overlay mới">
      <form onSubmit={submit} className="space-y-3">
        <Field label="Loại overlay">
          <Select value={kind} onChange={(e) => setKind(e.target.value as OverlayKindName)}>
            {OVERLAY_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tên">
          <Input name="name" placeholder={KIND_LABEL[kind]} maxLength={60} />
        </Field>
        <Field label="Độ phân giải">
          <Select value={res} onChange={(e) => setRes(e.target.value)}>
            {RESOLUTION_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
            <option value="custom">Tùy chỉnh…</option>
          </Select>
        </Field>
        {res === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rộng (px)">
              <Input name="width" type="number" min={320} max={4096} defaultValue={1280} required />
            </Field>
            <Field label="Cao (px)">
              <Input name="height" type="number" min={320} max={4096} defaultValue={720} required />
            </Field>
          </div>
        )}
        <ErrorText>{error}</ErrorText>
        <Button type="submit" busy={busy} className="w-full">
          Tạo overlay
        </Button>
      </form>
    </Card>
  );
}

function OverlayDetail({
  overlay,
  baseUrl,
  live,
  onChange,
  onDeleted,
}: {
  overlay: OverlayDTO;
  baseUrl: string;
  live: number;
  onChange: (o: OverlayDTO) => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string>();
  const [confirm, setConfirm] = useState<"revoke" | "delete" | null>(null);
  const url = overlay.urlPath ? `${baseUrl}${overlay.urlPath}` : null;
  const isLocal = /localhost|127\.0\.0\.1/.test(baseUrl);

  async function run(name: string, fn: () => Promise<void>) {
    setBusy(name);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card
        title={overlay.name}
        actions={
          <span className="flex items-center gap-2">
            <StatusBadge tone="pending">{KIND_LABEL[overlay.kind]}</StatusBadge>
            <span className="text-[11px] text-muted">v{overlay.version}</span>
          </span>
        }
      >
        <Field label="Overlay URL" hint={url ? "Không cần đăng nhập. Không chứa thông tin tài khoản. Thu hồi bất cứ lúc nào." : undefined}>
          {url ? (
            <div className="flex gap-2">
              <Input readOnly value={url} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
              <Button
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? "Đã chép" : "Sao chép"}
              </Button>
              <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center rounded-xl border border-line px-3 text-sm text-muted hover:text-text">
                Mở
              </a>
            </div>
          ) : (
            <p className="text-sm text-red">URL đã bị thu hồi. Tạo URL mới để dùng lại overlay này.</p>
          )}
        </Field>
        {isLocal && url && (
          <p className="mt-3 rounded-lg border border-amber/30 bg-amber/10 px-3 py-2 text-xs text-amber">
            Đang chạy trên localhost: URL chỉ mở được trên máy này. Khi deploy HTTPS và đặt APP_URL, URL sẽ dùng domain thật để thêm vào TikTok LIVE Studio.
          </p>
        )}
        {KIND_NOTE[overlay.kind] && <p className="mt-3 text-xs text-muted">{KIND_NOTE[overlay.kind]}</p>}
        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            href={`/dashboard/overlays/${overlay.id}/studio`}
            data-testid="open-studio"
            className="inline-flex items-center rounded-xl bg-gradient-to-r from-cyan to-blue px-4 py-2 text-sm font-semibold text-bg shadow-[0_0_16px_rgba(0,229,255,.3)]"
          >
            Mở Studio
          </Link>
          {(overlay.kind === "GAMING_FRAME" || overlay.config.frame) && (
            <Link href={`/dashboard/gaming-frame?id=${overlay.id}`} className="inline-flex items-center rounded-xl border border-purple/50 px-4 py-2 text-sm text-text hover:bg-purple/10">
              Chỉnh khung
            </Link>
          )}
          <Button
            variant="outline"
            busy={busy === "rotate"}
            onClick={() => run("rotate", async () => onChange((await api<OneResponse>(`/api/overlays/${overlay.id}/token`, { method: "POST" })).overlay))}
          >
            {url ? "Tạo URL mới (thu hồi URL cũ)" : "Tạo URL mới"}
          </Button>
          {url && (
            <Button
              variant="ghost"
              busy={busy === "clear"}
              onClick={() => run("clear", () => api(`/api/overlays/${overlay.id}/command`, { method: "POST", body: { type: "clear-queue" } }))}
            >
              Xóa hàng đợi alert
            </Button>
          )}
          {url && (
            <Button
              variant="ghost"
              busy={busy === "reload"}
              onClick={() => run("reload", () => api(`/api/overlays/${overlay.id}/command`, { method: "POST", body: { type: "reload" } }))}
            >
              Tải lại overlay đang mở
            </Button>
          )}
          {url &&
            (confirm === "revoke" ? (
              <Button
                variant="danger"
                busy={busy === "revoke"}
                onClick={() => run("revoke", async () => onChange((await api<OneResponse>(`/api/overlays/${overlay.id}/token`, { method: "DELETE" })).overlay))}
              >
                Xác nhận thu hồi
              </Button>
            ) : (
              <Button variant="danger" onClick={() => setConfirm("revoke")}>
                Thu hồi URL
              </Button>
            ))}
          {confirm === "delete" ? (
            <Button
              variant="danger"
              busy={busy === "delete"}
              onClick={() =>
                run("delete", async () => {
                  await api(`/api/overlays/${overlay.id}`, { method: "DELETE" });
                  onDeleted();
                })
              }
            >
              Xác nhận xóa overlay
            </Button>
          ) : (
            <Button variant="danger" onClick={() => setConfirm("delete")}>
              Xóa overlay
            </Button>
          )}
        </div>
        <div className="mt-3">
          <ErrorText>{error}</ErrorText>
        </div>
      </Card>
      <Card title="Xem trước trực tiếp" actions={<StatusBadge tone={live > 0 ? "ok" : "off"}>{live} kết nối</StatusBadge>}>
        {url ? (
          <OverlayPreview src={`${overlay.urlPath}?preview=1`} width={overlay.width} height={overlay.height} />
        ) : (
          <p className="text-sm text-muted">Không có URL hoạt động.</p>
        )}
        <p className="mt-3 text-xs text-muted">
          Bản xem trước cũng là một kết nối thật tới Event Engine. Dùng Event Simulator để thử Gift/Chat, đổi hiệu ứng ở Gaming Background.
        </p>
      </Card>
      <Card title="Thêm vào TikTok LIVE Studio">
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>Deploy ứng dụng lên domain HTTPS (xem README) và sao chép URL ở trên.</li>
          <li>Trong TikTok LIVE Studio: Add Source → Link (hoặc Browser/Web source tùy phiên bản).</li>
          <li>Dán URL, đặt kích thước đúng {overlay.width} × {overlay.height}.</li>
          <li>Overlay có nền trong suốt, tự kết nối lại khi mất mạng và tự cập nhật khi bạn đổi cấu hình.</li>
        </ol>
      </Card>
    </div>
  );
}
