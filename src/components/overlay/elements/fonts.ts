import type { FontName } from "@/lib/overlay/elements";

const FONT_QUERY: Record<FontName, string> = {
  Orbitron: "Orbitron:wght@400;600;800",
  Rajdhani: "Rajdhani:wght@400;600;700",
  "Exo 2": "Exo+2:wght@400;600;800",
  Audiowide: "Audiowide",
  Inter: "Inter:wght@400;600;800",
  "Bebas Neue": "Bebas+Neue",
  "Press Start 2P": "Press+Start+2P",
};

const loaded = new Set<string>();

/** Loads a Google Font on demand (only fonts actually used by the overlay are fetched). */
export function ensureFont(font: FontName) {
  if (typeof document === "undefined" || loaded.has(font)) return;
  loaded.add(font);
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${FONT_QUERY[font]}&display=swap`;
  document.head.appendChild(link);
}

export const fontStack = (font: FontName) => `"${font}", "Segoe UI", system-ui, sans-serif`;
