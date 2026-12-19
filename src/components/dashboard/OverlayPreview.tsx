"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Scaled live preview of an overlay URL at its exact aspect ratio. Rendered over a checkerboard
 * so transparency is visible. The iframe is a real renderer connected to the realtime engine.
 */
export function OverlayPreview({ src, width, height, maxHeight = 420 }: { src: string; width: number; height: number; maxHeight?: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.2);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const availW = el.clientWidth;
      setScale(Math.min(availW / width, maxHeight / height));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height, maxHeight]);

  return (
    <div ref={box} className="w-full">
      <div
        className="relative mx-auto overflow-hidden rounded-xl border border-line"
        style={{
          width: width * scale,
          height: height * scale,
          backgroundColor: "#1a2133",
          backgroundImage:
            "linear-gradient(45deg,#232c42 25%,transparent 25%),linear-gradient(-45deg,#232c42 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#232c42 75%),linear-gradient(-45deg,transparent 75%,#232c42 75%)",
          backgroundSize: "20px 20px",
          backgroundPosition: "0 0,0 10px,10px -10px,-10px 0",
        }}
      >
        {/* color-scheme must be "light" (not "normal"): the dashboard declares a dark scheme, and a
            scheme mismatch makes Chrome paint an opaque white backdrop behind transparent iframes. */}
        <iframe
          src={src}
          title="Overlay preview"
          className="absolute left-0 top-0 origin-top-left border-0"
          style={{ width, height, transform: `scale(${scale})`, colorScheme: "light" }}
          allowTransparency
        />
      </div>
      <p className="mt-2 text-center text-[11px] text-muted">
        {width} × {height} · tỉ lệ {(scale * 100).toFixed(0)}%
      </p>
    </div>
  );
}
