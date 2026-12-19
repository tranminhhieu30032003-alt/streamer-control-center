import type { Metadata, Viewport } from "next";
import "./overlay.css";

export const metadata: Metadata = {
  title: "Overlay",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { colorScheme: "normal" };

/** Root layout for overlay pages: transparent, no navigation, no dashboard code or styles. */
export default function OverlayRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" style={{ background: "transparent" }}>
      <body style={{ background: "transparent" }}>{children}</body>
    </html>
  );
}
