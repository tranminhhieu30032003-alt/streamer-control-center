"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  KIND_LABEL,
  RESOLUTION_PRESETS,
  type ResolvedOverlayConfig,
} from "@/lib/overlay/config";
import { EFFECTS, newEffectLayer, type EffectId } from "@/lib/overlay/effects";
import {
  elementSchema,
  MAX_ELEMENTS,
  type ElementType,
  type OverlayElement,
} from "@/lib/overlay/elements";
import { buildElement, newId } from "@/lib/overlay/templates";
import { api } from "@/components/dashboard/api";
import { EffectPicker } from "@/components/dashboard/EffectControls";
import { useRealtimeMessages } from "@/components/dashboard/RealtimeProvider";
import type { OverlayDTO } from "@/components/dashboard/types";
import {
  Button,
  ErrorText,
  Input,
  Select,
  StatusBadge,
  Toggle,
  cx,
} from "@/components/dashboard/ui";
import { LayersPanel } from "./LayersPanel";
import { PropertiesPanel } from "./PropertiesPanel";
import { StudioCanvas, type Tool } from "./StudioCanvas";

type OneResponse = { baseUrl: string; overlay: OverlayDTO };
type SaveState = "saved" | "dirty" | "saving" | "error";
type Popover = null | "image" | "video" | "widget" | "effects";

interface PresetRow {
  id: string;
  name: string;
  description: string;
  accent: string;
  effects: string[];
}
interface TemplateRow {
  id: string;
  name: string;
  width: number;
  height: number;
  createdAt: string;
}

const HISTORY_LIMIT = 100;
const COALESCE_MS = 800;
const SAVE_DELAY_MS = 600;

const TOOLS: { id: Tool; label: string; key?: string; title: string }[] = [
  {
    id: "select",
    label: "Select",
    key: "V",
    title: "Chọn, kéo và đổi kích thước (V)",
  },
  { id: "move", label: "Move", key: "M", title: "Chỉ di chuyển (M)" },
  { id: "resize", label: "Resize", key: "R", title: "Chỉ đổi kích thước (R)" },
  {
    id: "text",
    label: "Text",
    key: "T",
    title: "Bấm lên canvas để thêm chữ (T)",
  },
  { id: "image", label: "Image", title: "Thêm ảnh từ URL" },
  { id: "video", label: "Video", title: "Thêm video từ URL" },
  {
    id: "widget",
    label: "Widget",
    title: "Thêm Gift Alert, Chat, Webcam, Countdown, Shape",
  },
  {
    id: "effects",
    label: "Effects",
    title: "Thêm hiệu ứng vào một vùng của overlay",
  },
];

const WIDGETS: { type: ElementType; label: string; note: string }[] = [
  {
    type: "gift-alert",
    label: "Gift Alert",
    note: "Hiện quà tặng theo thời gian thực",
  },
  { type: "chat", label: "Chat", note: "Bình luận theo thời gian thực" },
  {
    type: "webcam",
    label: "Webcam Frame",
    note: "Khung neon đặt quanh camera",
  },
  {
    type: "countdown",
    label: "Countdown",
    note: "Đếm ngược, bấm Bắt đầu trong Thuộc tính",
  },
  { type: "shape", label: "Shape", note: "Khối / viền neon" },
];

const WIDGET_SIZE: Partial<Record<ElementType, { wu: number; hu: number }>> = {
  "gift-alert": { wu: 0.8, hu: 0.2 },
  chat: { wu: 0.7, hu: 0.5 },
  webcam: { wu: 0.6, hu: 0.45 },
  countdown: { wu: 0.7, hu: 0.25 },
  shape: { wu: 0.4, hu: 0.25 },
  image: { wu: 0.4, hu: 0.4 },
  video: { wu: 0.6, hu: 0.34 },
  effect: { wu: 0.6, hu: 0.6 },
  text: { wu: 0.7, hu: 0.12 },
};

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  return (
    !!el &&
    (el.tagName === "INPUT" ||
      el.tagName === "TEXTAREA" ||
      el.tagName === "SELECT" ||
      el.isContentEditable)
  );
};

/**
 * Overlay Studio: visual editor for one overlay. Every change is saved to the database (debounced)
 * and pushed to the open overlay URLs in realtime, so the streamer sees edits live in LIVE Studio.
 */
export function Studio({ overlayId }: { overlayId: string }) {
  const [overlay, setOverlay] = useState<OverlayDTO | null>(null);
  const [baseUrl, setBaseUrl] = useState("");
  const [loadError, setLoadError] = useState<string>();
  const [config, setConfig] = useState<ResolvedOverlayConfig | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [popover, setPopover] = useState<Popover>(null);
  const [zoom, setZoom] = useState<"fit" | number>("fit");
  const [fitScale, setFitScale] = useState(0.3);
  const [showEffects, setShowEffects] = useState(true);
  const [animNonce, setAnimNonce] = useState(0);
  const [save, setSave] = useState<SaveState>("saved");
  const [error, setError] = useState<string>();
  const [side, setSide] = useState<"props" | "templates">("props");
  const [hist, setHist] = useState({ undo: 0, redo: 0 });

  const past = useRef<OverlayElement[][]>([]);
  const future = useRef<OverlayElement[][]>([]);
  const lastCoalesce = useRef<{ key: string; at: number } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<OverlayElement[] | null>(null);
  const inFlight = useRef<Promise<void> | null>(null);
  const version = useRef(0);
  const viewport = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<OneResponse>(`/api/overlays/${overlayId}`);
      setBaseUrl(r.baseUrl);
      setOverlay(r.overlay);
      setConfig(r.overlay.config);
      version.current = r.overlay.version;
    } catch (err) {
      setLoadError((err as Error).message);
    }
  }, [overlayId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch
    load();
  }, [load]);

  // ---- persistence -------------------------------------------------------------------------
  const flush = useCallback(async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (inFlight.current) await inFlight.current;
    const elements = pending.current;
    if (!elements) return;
    pending.current = null;
    setSave("saving");
    const p = api<OneResponse>(`/api/overlays/${overlayId}`, {
      method: "PATCH",
      body: { config: { layout: { elements } } },
    })
      .then((r) => {
        version.current = r.overlay.version;
        setOverlay((o) =>
          o
            ? {
                ...o,
                version: r.overlay.version,
                updatedAt: r.overlay.updatedAt,
              }
            : r.overlay,
        );
        setSave(pending.current ? "dirty" : "saved");
        setError(undefined);
      })
      .catch((err: Error) => {
        pending.current = pending.current ?? elements;
        setSave("error");
        setError(`Chưa lưu được: ${err.message}`);
      })
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = p;
    await p;
  }, [overlayId]);

  const scheduleSave = useCallback(
    (elements: OverlayElement[]) => {
      pending.current = elements;
      setSave("dirty");
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // Save before leaving the page.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pending.current || inFlight.current) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      void flush();
    };
  }, [flush]);

  // Another device / page changed this overlay: reload when we have no unsaved work.
  useRealtimeMessages((m) => {
    if (
      m.t === "config" &&
      m.overlayId === overlayId &&
      m.version > version.current &&
      !pending.current &&
      !inFlight.current
    ) {
      version.current = m.version;
      void api<OneResponse>(`/api/overlays/${overlayId}`).then((r) => {
        if (pending.current || inFlight.current) return;
        version.current = r.overlay.version;
        setOverlay(r.overlay);
        setConfig(r.overlay.config);
      });
    }
  });

  // ---- history -----------------------------------------------------------------------------
  const elements = useMemo(() => config?.layout.elements ?? [], [config]);
  const elementsRef = useRef(elements);
  useEffect(() => {
    elementsRef.current = elements;
  }, [elements]);

  const setElements = useCallback((next: OverlayElement[]) => {
    setConfig((c) => (c ? { ...c, layout: { elements: next } } : c));
  }, []);

  /** Applies a change: records history (coalescing rapid edits of the same field) and saves. */
  const commit = useCallback(
    (
      next: OverlayElement[],
      opts: { before?: OverlayElement[]; coalesce?: string } = {},
    ) => {
      const before = opts.before ?? elementsRef.current;
      const now = Date.now();
      const lc = lastCoalesce.current;
      const merge =
        opts.coalesce &&
        lc &&
        lc.key === opts.coalesce &&
        now - lc.at < COALESCE_MS;
      if (!merge) {
        past.current.push(before);
        if (past.current.length > HISTORY_LIMIT) past.current.shift();
      }
      future.current = [];
      lastCoalesce.current = opts.coalesce
        ? { key: opts.coalesce, at: now }
        : null;
      elementsRef.current = next;
      setElements(next);
      scheduleSave(next);
      setHist({ undo: past.current.length, redo: future.current.length });
    },
    [scheduleSave, setElements],
  );

  const undo = useCallback(() => {
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(elementsRef.current);
    lastCoalesce.current = null;
    elementsRef.current = prev;
    setElements(prev);
    scheduleSave(prev);
    setHist({ undo: past.current.length, redo: future.current.length });
  }, [scheduleSave, setElements]);

  const redo = useCallback(() => {
    const next = future.current.pop();
    if (!next) return;
    past.current.push(elementsRef.current);
    lastCoalesce.current = null;
    elementsRef.current = next;
    setElements(next);
    scheduleSave(next);
    setHist({ undo: past.current.length, redo: future.current.length });
  }, [scheduleSave, setElements]);

  // ---- element operations ------------------------------------------------------------------
  const W = overlay?.width ?? 1080;
  const H = overlay?.height ?? 1920;
  const selected = elements.find((e) => e.id === selectedId) ?? null;

  const addElement = useCallback(
    (
      type: ElementType,
      props: Record<string, unknown> = {},
      at?: { x: number; y: number },
    ) => {
      if (elementsRef.current.length >= MAX_ELEMENTS) {
        setError(`Tối đa ${MAX_ELEMENTS} layer trong một overlay.`);
        return;
      }
      const size = WIDGET_SIZE[type] ?? { wu: 0.4, hu: 0.2 };
      const el = buildElement(
        {
          type,
          cx: at ? at.x / W : 0.5,
          cy: at ? at.y / H : 0.5,
          ...size,
          sizeU: type === "text" ? 0.07 : type === "chat" ? 0.028 : undefined,
          props,
        },
        W,
        H,
      );
      commit([...elementsRef.current, el]);
      setSelectedId(el.id);
      setTool("select");
      setPopover(null);
      setSide("props");
      setError(undefined);
    },
    [W, H, commit],
  );

  const updateElement = useCallback(
    (el: OverlayElement, coalesce?: string) => {
      const parsed = elementSchema.safeParse(el);
      if (!parsed.success) return;
      commit(
        elementsRef.current.map((x) => (x.id === el.id ? parsed.data : x)),
        { coalesce },
      );
    },
    [commit],
  );

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    commit(elementsRef.current.filter((e) => e.id !== selectedId));
    setSelectedId(null);
  }, [selectedId, commit]);

  const duplicateSelected = useCallback(() => {
    const el = elementsRef.current.find((e) => e.id === selectedId);
    if (!el || elementsRef.current.length >= MAX_ELEMENTS) return;
    const copy = {
      ...structuredClone(el),
      id: newId(),
      name: `${el.name} copy`.slice(0, 40),
      x: el.x + 24,
      y: el.y + 24,
      locked: false,
    } as OverlayElement;
    if (copy.type === "effect")
      copy.props = {
        ...copy.props,
        layer: { ...copy.props.layer, id: newId("fx") },
      };
    const idx = elementsRef.current.findIndex((e) => e.id === el.id);
    const next = [...elementsRef.current];
    next.splice(idx + 1, 0, copy);
    commit(next);
    setSelectedId(copy.id);
  }, [selectedId, commit]);

  const arrange = useCallback(
    (where: "front" | "back" | "up" | "down") => {
      const list = [...elementsRef.current];
      const i = list.findIndex((e) => e.id === selectedId);
      if (i < 0) return;
      const [el] = list.splice(i, 1);
      const j =
        where === "front"
          ? list.length
          : where === "back"
            ? 0
            : where === "up"
              ? Math.min(list.length, i + 1)
              : Math.max(0, i - 1);
      list.splice(j, 0, el);
      commit(list);
    },
    [selectedId, commit],
  );

  const nudge = useCallback(
    (dx: number, dy: number) => {
      const el = elementsRef.current.find((e) => e.id === selectedId);
      if (!el || el.locked) return;
      updateElement(
        { ...el, x: Math.round(el.x + dx), y: Math.round(el.y + dy) },
        `${el.id}:nudge`,
      );
    },
    [selectedId, updateElement],
  );

  // ---- keyboard shortcuts ------------------------------------------------------------------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && (k === "y" || (k === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      } else if (mod && k === "d") {
        e.preventDefault();
        duplicateSelected();
      } else if (mod && k === "s") {
        e.preventDefault();
        void flush();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        if (selectedId) {
          e.preventDefault();
          removeSelected();
        }
      } else if (e.key.startsWith("Arrow") && selectedId) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        nudge(
          e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0,
          e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0,
        );
      } else if (e.key === "Escape") {
        setSelectedId(null);
        setPopover(null);
        setTool("select");
      } else if (!mod && !e.altKey) {
        const t = TOOLS.find((x) => x.key?.toLowerCase() === k);
        if (t) setTool(t.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, duplicateSelected, removeSelected, nudge, flush, selectedId]);

  // ---- zoom --------------------------------------------------------------------------------
  useEffect(() => {
    const el = viewport.current;
    if (!el || !overlay) return;
    const ro = new ResizeObserver(() => {
      const pad = 48;
      setFitScale(
        Math.max(
          0.05,
          Math.min(
            (el.clientWidth - pad) / overlay.width,
            (el.clientHeight - pad) / overlay.height,
          ),
        ),
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [overlay]);
  const scale = zoom === "fit" ? fitScale : zoom;

  // ---- resolution --------------------------------------------------------------------------
  async function changeResolution(width: number, height: number) {
    if (!overlay || (width === overlay.width && height === overlay.height))
      return;
    await flush();
    setSave("saving");
    try {
      const r = await api<OneResponse>(`/api/overlays/${overlayId}`, {
        method: "PATCH",
        body: { width, height },
      });
      past.current = [];
      future.current = [];
      setHist({ undo: 0, redo: 0 });
      version.current = r.overlay.version;
      setOverlay(r.overlay);
      setConfig(r.overlay.config);
      setSave("saved");
      setError(undefined);
    } catch (err) {
      setSave("error");
      setError((err as Error).message);
    }
  }

  /** Replaces the whole overlay content from the server (preset/template applied). */
  function adopt(o: OverlayDTO) {
    past.current = [];
    future.current = [];
    version.current = o.version;
    setOverlay(o);
    setConfig(o.config);
    setSelectedId(null);
    setHist({ undo: 0, redo: 0 });
  }

  if (loadError)
    return (
      <div className="rounded-2xl border border-red/30 bg-red/10 p-6 text-sm text-red">
        {loadError}{" "}
        <Link href="/dashboard/overlays" className="underline">
          Quay lại danh sách overlay
        </Link>
      </div>
    );
  if (!overlay || !config)
    return <p className="text-sm text-muted">Đang tải Studio…</p>;

  const url = overlay.urlPath ? `${baseUrl}${overlay.urlPath}` : null;
  const resId =
    RESOLUTION_PRESETS.find(
      (p) => p.width === overlay.width && p.height === overlay.height,
    )?.id ?? "custom";

  return (
    <div
      className="flex h-[calc(100vh-7rem)] min-h-[600px] flex-col gap-3"
      data-testid="studio"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/dashboard/overlays"
          className="text-sm text-muted hover:text-text"
        >
          ← Overlay
        </Link>
        <h1 className="font-display text-lg font-bold tracking-wide text-text">
          {overlay.name}
        </h1>
        <StatusBadge tone="pending">{KIND_LABEL[overlay.kind]}</StatusBadge>
        <span data-testid="save-state" data-state={save}>
          {save === "saved" ? (
            <StatusBadge tone="ok">Đã lưu · v{overlay.version}</StatusBadge>
          ) : save === "saving" ? (
            <StatusBadge tone="pending" pulse>
              Đang lưu…
            </StatusBadge>
          ) : save === "dirty" ? (
            <StatusBadge tone="warn">Có thay đổi</StatusBadge>
          ) : (
            <StatusBadge tone="error">Lỗi lưu</StatusBadge>
          )}
        </span>
        {save === "error" && (
          <Button
            variant="outline"
            className="px-2 py-1 text-xs"
            onClick={() => void flush()}
          >
            Thử lưu lại
          </Button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <ResolutionPicker
            resId={resId}
            width={overlay.width}
            height={overlay.height}
            onChange={changeResolution}
          />
          {url ? (
            <>
              <Button
                variant="outline"
                className="px-3 py-1.5 text-xs"
                onClick={() => navigator.clipboard.writeText(url)}
                title="Sao chép URL để thêm vào TikTok LIVE Studio"
              >
                Sao chép URL
              </Button>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-line px-3 py-1.5 text-xs text-muted hover:text-text"
              >
                Mở overlay
              </a>
            </>
          ) : (
            <StatusBadge tone="error">URL đã thu hồi</StatusBadge>
          )}
        </div>
      </div>

      {/* Toolbar */}
      <div
        className="relative flex flex-wrap items-center gap-1 rounded-2xl border border-line bg-surface/80 p-1.5"
        data-testid="toolbar"
      >
        {TOOLS.map((t) => {
          const isPop =
            t.id === "image" ||
            t.id === "video" ||
            t.id === "widget" ||
            t.id === "effects";
          const active = isPop ? popover === t.id : tool === t.id;
          return (
            <button
              key={t.id}
              title={t.title}
              data-tool={t.id}
              onClick={() => {
                if (isPop)
                  setPopover((p) => (p === t.id ? null : (t.id as Popover)));
                else {
                  setTool(t.id);
                  setPopover(null);
                }
              }}
              className={cx(
                "rounded-xl px-3 py-1.5 text-xs font-semibold transition",
                active
                  ? "bg-cyan/15 text-cyan shadow-[0_0_12px_rgba(0,229,255,.25)]"
                  : "text-muted hover:bg-white/5 hover:text-text",
              )}
            >
              {t.label}
              {t.key && (
                <span className="ml-1 text-[10px] opacity-50">{t.key}</span>
              )}
            </button>
          );
        })}
        <span className="mx-1 h-5 w-px bg-line" />
        <Button
          variant="ghost"
          className="px-2 py-1 text-xs"
          onClick={undo}
          disabled={!hist.undo}
          title="Hoàn tác (Ctrl+Z)"
        >
          Undo
        </Button>
        <Button
          variant="ghost"
          className="px-2 py-1 text-xs"
          onClick={redo}
          disabled={!hist.redo}
          title="Làm lại (Ctrl+Y)"
        >
          Redo
        </Button>
        <span className="mx-1 h-5 w-px bg-line" />
        <div className="w-40 shrink-0">
          <Select
            value={String(zoom)}
            onChange={(e) =>
              setZoom(e.target.value === "fit" ? "fit" : Number(e.target.value))
            }
            className="py-1 text-xs"
            aria-label="Zoom"
          >
            <option value="fit">
              Vừa khung ({Math.round(fitScale * 100)}%)
            </option>
            {[0.25, 0.5, 0.75, 1].map((z) => (
              <option key={z} value={z}>
                {z * 100}%
              </option>
            ))}
          </Select>
        </div>
        <span className="ml-2 text-xs">
          <Toggle
            checked={showEffects}
            onChange={setShowEffects}
            label="Hiện hiệu ứng nền"
          />
        </span>
        <span className="ml-auto pr-2 text-[11px] text-muted">
          {elements.length}/{MAX_ELEMENTS} layer
        </span>

        {popover === "image" || popover === "video" ? (
          <UrlPopover
            kind={popover}
            onCancel={() => setPopover(null)}
            onAdd={(src) => addElement(popover, { src })}
          />
        ) : popover === "widget" ? (
          <div
            className="absolute left-2 top-full z-30 mt-2 w-72 rounded-2xl border border-line bg-surface p-2 shadow-2xl"
            data-testid="widget-menu"
          >
            {WIDGETS.map((w) => (
              <button
                key={w.type}
                data-widget={w.type}
                onClick={() => addElement(w.type)}
                className="block w-full rounded-xl px-3 py-2 text-left text-sm hover:bg-white/5"
              >
                <span className="font-semibold text-text">{w.label}</span>
                <span className="block text-[11px] text-muted">{w.note}</span>
              </button>
            ))}
          </div>
        ) : popover === "effects" ? (
          <div className="absolute left-2 top-full z-30 mt-2 w-[min(560px,90vw)] rounded-2xl border border-line bg-surface p-3 shadow-2xl">
            <p className="mb-2 text-xs text-muted">
              Thêm hiệu ứng vào một vùng của overlay (có thể kéo/đổi cỡ). Hiệu
              ứng toàn màn hình chỉnh ở{" "}
              <Link
                href="/dashboard/background"
                className="text-cyan underline"
              >
                Gaming Background
              </Link>
              .
            </p>
            <EffectPicker
              onPick={(id: EffectId) =>
                addElement("effect", { layer: newEffectLayer(id, newId("fx")) })
              }
            />
          </div>
        ) : null}
      </div>
      {error && <ErrorText>{error}</ErrorText>}

      {/* Workspace */}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[230px_1fr_310px]">
        <div className="min-h-0 overflow-auto rounded-2xl border border-line bg-surface/80 p-3">
          <LayersPanel
            elements={elements}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              setSide("props");
            }}
            onChange={(next, coalesce) => commit(next, { coalesce })}
          />
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Kéo để sắp xếp. Layer trên cùng hiển thị trước. Nhấp đúp để đổi tên.
          </p>
        </div>

        <div
          ref={viewport}
          className={cx(
            "relative min-h-0 overflow-auto rounded-2xl border border-line",
            tool === "text" && "cursor-crosshair",
          )}
          style={{
            backgroundColor: "#141a29",
            backgroundImage:
              "linear-gradient(45deg,#1b2336 25%,transparent 25%),linear-gradient(-45deg,#1b2336 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#1b2336 75%),linear-gradient(-45deg,transparent 75%,#1b2336 75%)",
            backgroundSize: "24px 24px",
            backgroundPosition: "0 0,0 12px,12px -12px,-12px 0",
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelectedId(null);
            setPopover(null);
          }}
        >
          <div
            className="flex min-h-full min-w-full items-center justify-center p-6"
            style={{ width: W * scale + 48, height: H * scale + 48 }}
          >
            <StudioCanvas
              config={config}
              width={W}
              height={H}
              scale={scale}
              tool={tool}
              selectedId={selectedId}
              showEffects={showEffects}
              animNonce={animNonce}
              onSelect={(id) => {
                setSelectedId(id);
                if (id) setSide("props");
              }}
              onLive={(next) => {
                elementsRef.current = next;
                setElements(next);
              }}
              onCommit={(next, before) => commit(next, { before })}
              onAddText={(x, y) =>
                addElement("text", { text: "NEW TEXT" }, { x, y })
              }
            />
          </div>
        </div>

        <div className="min-h-0 overflow-auto rounded-2xl border border-line bg-surface/80 p-3">
          <div className="mb-3 flex gap-1 rounded-xl bg-white/5 p-1 text-xs">
            {(
              [
                ["props", "Thuộc tính"],
                ["templates", "Template"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                data-tab={id}
                onClick={() => setSide(id)}
                className={cx(
                  "flex-1 rounded-lg py-1.5 font-semibold",
                  side === id
                    ? "bg-cyan/15 text-cyan"
                    : "text-muted hover:text-text",
                )}
              >
                {label}
              </button>
            ))}
          </div>
          {side === "props" ? (
            selected ? (
              <PropertiesPanel
                key={selected.id}
                el={selected}
                onChange={updateElement}
                onDelete={removeSelected}
                onDuplicate={duplicateSelected}
                onArrange={arrange}
                onPlayAnim={() => setAnimNonce((n) => n + 1)}
              />
            ) : (
              <div className="space-y-2 text-xs leading-relaxed text-muted">
                <p>
                  Chọn một layer trên canvas hoặc trong danh sách để chỉnh thuộc
                  tính.
                </p>
                <p>
                  Phím tắt: <b>Delete</b> xóa · <b>Mũi tên</b> dịch 1px (Shift:
                  10px) · <b>Ctrl+Z / Ctrl+Y</b> hoàn tác / làm lại ·{" "}
                  <b>Ctrl+D</b> nhân bản · <b>Esc</b> bỏ chọn · <b>Shift</b> khi
                  kéo góc để giữ tỉ lệ, khi xoay để bắt góc 15°.
                </p>
                <p>
                  Thay đổi tự lưu và hiển thị ngay trên overlay đang mở trong
                  TikTok LIVE Studio.
                </p>
              </div>
            )
          ) : (
            <TemplatesPanel
              overlayId={overlayId}
              beforeApply={flush}
              onApplied={(r) => {
                setBaseUrl(r.baseUrl);
                adopt(r.overlay);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function ResolutionPicker({
  resId,
  width,
  height,
  onChange,
}: {
  resId: string;
  width: number;
  height: number;
  onChange: (w: number, h: number) => Promise<void>;
}) {
  const [custom, setCustom] = useState(resId === "custom");
  const [w, setW] = useState(width);
  const [h, setH] = useState(height);
  return (
    <div className="flex items-center gap-1">
      <Select
        value={custom ? "custom" : resId}
        className="!w-52 py-1 text-xs"
        aria-label="Độ phân giải"
        data-testid="resolution"
        onChange={(e) => {
          const p = RESOLUTION_PRESETS.find((x) => x.id === e.target.value);
          if (p) {
            setCustom(false);
            void onChange(p.width, p.height);
          } else setCustom(true);
        }}
      >
        {RESOLUTION_PRESETS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
        <option value="custom">
          Tùy chỉnh{resId === "custom" ? ` (${width}×${height})` : "…"}
        </option>
      </Select>
      {custom && (
        <>
          <Input
            type="number"
            min={320}
            max={4096}
            value={w}
            onChange={(e) => setW(Number(e.target.value))}
            className="w-20 py-1 text-xs"
            aria-label="Rộng"
          />
          <span className="text-xs text-muted">×</span>
          <Input
            type="number"
            min={320}
            max={4096}
            value={h}
            onChange={(e) => setH(Number(e.target.value))}
            className="w-20 py-1 text-xs"
            aria-label="Cao"
          />
          <Button
            variant="outline"
            className="px-2 py-1 text-xs"
            disabled={!(w >= 320 && w <= 4096 && h >= 320 && h <= 4096)}
            onClick={() => void onChange(Math.round(w), Math.round(h))}
          >
            Áp dụng
          </Button>
        </>
      )}
    </div>
  );
}

function UrlPopover({
  kind,
  onAdd,
  onCancel,
}: {
  kind: "image" | "video";
  onAdd: (src: string) => void;
  onCancel: () => void;
}) {
  const [src, setSrc] = useState("");
  const valid = /^https?:\/\/\S+$/i.test(src.trim());
  return (
    <form
      className="absolute left-2 top-full z-30 mt-2 w-[min(460px,90vw)] space-y-2 rounded-2xl border border-line bg-surface p-3 shadow-2xl"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onAdd(src.trim());
      }}
      data-testid="url-popover"
    >
      <p className="text-xs text-muted">
        Dán đường dẫn{" "}
        {kind === "image" ? "ảnh (PNG, JPG, GIF, WebP)" : "video (MP4, WebM)"}{" "}
        công khai (https). Thư viện tải file lên sẽ có ở Milestone Media
        Library.
      </p>
      <Input
        autoFocus
        value={src}
        onChange={(e) => setSrc(e.target.value)}
        placeholder="https://…"
        className="font-mono text-xs"
      />
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          className="px-3 py-1 text-xs"
          onClick={onCancel}
        >
          Hủy
        </Button>
        <Button type="submit" className="px-3 py-1 text-xs" disabled={!valid}>
          Thêm {kind === "image" ? "ảnh" : "video"}
        </Button>
      </div>
    </form>
  );
}

function TemplatesPanel({
  overlayId,
  beforeApply,
  onApplied,
}: {
  overlayId: string;
  beforeApply: () => Promise<void>;
  onApplied: (r: OneResponse) => void;
}) {
  const [presets, setPresets] = useState<PresetRow[]>([]);
  const [templates, setTemplates] = useState<TemplateRow[]>([]);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    api<{ presets: PresetRow[]; templates: TemplateRow[] }>("/api/templates")
      .then((r) => {
        setPresets(r.presets);
        setTemplates(r.templates);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(undefined);
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      setConfirm(null);
    }
  }

  const apply = (source: "preset" | "template", id: string) =>
    run(`${source}:${id}`, async () => {
      await beforeApply();
      onApplied(
        await api<OneResponse>(`/api/overlays/${overlayId}/apply`, {
          method: "POST",
          body: { source, id },
        }),
      );
    });

  return (
    <div className="space-y-4 text-sm" data-testid="templates-panel">
      <ErrorText>{error}</ErrorText>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
          Preset Gaming Neon
        </h3>
        <p className="mb-2 text-[11px] text-muted">
          Áp dụng sẽ thay toàn bộ nền và layer hiện tại. Muốn giữ bản đang làm,
          hãy lưu thành template trước.
        </p>
        <ul className="space-y-1.5">
          {presets.map((p) => (
            <li
              key={p.id}
              className="rounded-xl border border-line p-2"
              data-preset={p.id}
            >
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{
                    background: p.accent,
                    boxShadow: `0 0 10px ${p.accent}`,
                  }}
                />
                <span className="flex-1 font-semibold text-text">{p.name}</span>
                {confirm === `preset:${p.id}` ? (
                  <Button
                    className="px-2 py-1 text-[11px]"
                    busy={busy === `preset:${p.id}`}
                    onClick={() => apply("preset", p.id)}
                  >
                    Xác nhận
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="px-2 py-1 text-[11px]"
                    onClick={() => setConfirm(`preset:${p.id}`)}
                  >
                    Áp dụng
                  </Button>
                )}
              </div>
              <p className="mt-1 text-[11px] text-muted">{p.description}</p>
              <p className="mt-0.5 text-[10px] text-muted/80">
                {p.effects.join(" · ")}
              </p>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">
          Template của bạn
        </h3>
        <form
          className="mb-2 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const n = name.trim();
            if (!n) return;
            void run("save", async () => {
              await beforeApply();
              const r = await api<{ template: TemplateRow }>("/api/templates", {
                method: "POST",
                body: { name: n, overlayId },
              });
              setTemplates((t) => [r.template, ...t]);
              setName("");
            });
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Tên template"
            className="py-1 text-xs"
          />
          <Button
            type="submit"
            className="shrink-0 px-3 py-1 text-xs"
            busy={busy === "save"}
            disabled={!name.trim()}
          >
            Lưu
          </Button>
        </form>
        {templates.length === 0 ? (
          <p className="text-[11px] text-muted">
            Chưa có template. Lưu thiết kế hiện tại để dùng lại cho overlay
            khác.
          </p>
        ) : (
          <ul className="space-y-1.5">
            {templates.map((t) => (
              <li
                key={t.id}
                className="flex items-center gap-2 rounded-xl border border-line p-2"
                data-template={t.id}
              >
                <span className="flex-1 truncate">
                  <span className="font-semibold text-text">{t.name}</span>
                  <span className="block text-[10px] text-muted">
                    {t.width}×{t.height} ·{" "}
                    {new Date(t.createdAt).toLocaleDateString("vi-VN")}
                  </span>
                </span>
                {confirm === `template:${t.id}` ? (
                  <Button
                    className="px-2 py-1 text-[11px]"
                    busy={busy === `template:${t.id}`}
                    onClick={() => apply("template", t.id)}
                  >
                    Xác nhận
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="px-2 py-1 text-[11px]"
                    onClick={() => setConfirm(`template:${t.id}`)}
                  >
                    Áp dụng
                  </Button>
                )}
                {confirm === `del:${t.id}` ? (
                  <Button
                    variant="danger"
                    className="px-2 py-1 text-[11px]"
                    busy={busy === `del:${t.id}`}
                    onClick={() =>
                      run(`del:${t.id}`, async () => {
                        await api(`/api/templates/${t.id}`, {
                          method: "DELETE",
                        });
                        setTemplates((list) =>
                          list.filter((x) => x.id !== t.id),
                        );
                      })
                    }
                  >
                    Xóa?
                  </Button>
                ) : (
                  <Button
                    variant="ghost"
                    className="px-2 py-1 text-[11px]"
                    onClick={() => setConfirm(`del:${t.id}`)}
                    title="Xóa template"
                  >
                    ✕
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-[10px] text-muted">
        Effects: {Object.keys(EFFECTS).length} hiệu ứng có sẵn.
      </p>
    </div>
  );
}
