"use client";

import { useState } from "react";
import { ELEMENT_LABEL, type OverlayElement } from "@/lib/overlay/elements";
import { cx } from "@/components/dashboard/ui";

const ICON: Record<OverlayElement["type"], string> = {
  text: "T",
  shape: "▭",
  image: "🖼",
  video: "▶",
  webcam: "◎",
  "gift-alert": "✦",
  chat: "☰",
  countdown: "⏱",
  effect: "✺",
};

/** Layers panel: top of the list = drawn on top. Drag rows to reorder. */
export function LayersPanel({
  elements,
  selectedId,
  onSelect,
  onChange,
}: {
  elements: OverlayElement[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (elements: OverlayElement[], coalesce?: string) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const ordered = [...elements].reverse();

  const patch = (id: string, p: Partial<OverlayElement>) => onChange(elements.map((e) => (e.id === id ? ({ ...e, ...p } as OverlayElement) : e)));

  function drop(targetId: string) {
    if (!dragId || dragId === targetId) return;
    const list = [...ordered];
    const from = list.findIndex((e) => e.id === dragId);
    const to = list.findIndex((e) => e.id === targetId);
    const [item] = list.splice(from, 1);
    list.splice(to, 0, item);
    onChange(list.reverse());
    setDragId(null);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="mb-2 px-1 font-display text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">Layers ({elements.length})</div>
      {elements.length === 0 && <p className="px-1 text-xs text-muted">Chưa có phần tử. Dùng thanh công cụ để thêm.</p>}
      <ul className="flex-1 space-y-0.5 overflow-y-auto" data-testid="layers">
        {ordered.map((el) => (
          <li
            key={el.id}
            draggable={renaming !== el.id}
            onDragStart={() => setDragId(el.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => drop(el.id)}
            onClick={() => onSelect(el.id)}
            className={cx(
              "group flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs transition",
              selectedId === el.id ? "bg-cyan/10 text-cyan" : "text-text hover:bg-white/5",
              dragId === el.id && "opacity-50",
            )}
            data-layer={el.id}
          >
            <span className="w-4 shrink-0 text-center text-muted">{ICON[el.type]}</span>
            {renaming === el.id ? (
              <input
                autoFocus
                defaultValue={el.name}
                maxLength={40}
                className="min-w-0 flex-1 rounded bg-bg px-1 text-text outline-none ring-1 ring-cyan/50"
                onClick={(e) => e.stopPropagation()}
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v) patch(el.id, { name: v });
                  setRenaming(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                  if (e.key === "Escape") setRenaming(null);
                }}
              />
            ) : (
              <span className={cx("min-w-0 flex-1 truncate", !el.visible && "opacity-40")} onDoubleClick={() => setRenaming(el.id)} title={`${ELEMENT_LABEL[el.type]} – nhấp đúp để đổi tên`}>
                {el.name}
              </span>
            )}
            <button
              title={el.visible ? "Ẩn" : "Hiện"}
              aria-label={el.visible ? "Ẩn" : "Hiện"}
              onClick={(e) => {
                e.stopPropagation();
                patch(el.id, { visible: !el.visible });
              }}
              className={cx("w-5 text-center", el.visible ? "text-muted hover:text-text" : "text-pink")}
            >
              {el.visible ? "👁" : "⌀"}
            </button>
            <button
              title={el.locked ? "Mở khóa" : "Khóa vị trí"}
              aria-label={el.locked ? "Mở khóa" : "Khóa"}
              onClick={(e) => {
                e.stopPropagation();
                patch(el.id, { locked: !el.locked });
              }}
              className={cx("w-5 text-center", el.locked ? "text-amber" : "text-muted opacity-40 hover:opacity-100")}
            >
              {el.locked ? "🔒" : "🔓"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
