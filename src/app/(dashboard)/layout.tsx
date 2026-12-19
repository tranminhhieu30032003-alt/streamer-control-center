import type { Metadata, Viewport } from "next";
import { Inter, Orbitron } from "next/font/google";
import "./globals.css";

const body = Inter({ variable: "--font-body", subsets: ["latin", "vietnamese"] });
const display = Orbitron({ variable: "--font-display-face", subsets: ["latin"], weight: ["500", "700", "800"] });

export const metadata: Metadata = {
  title: { default: "Streamer Control Center", template: "%s · Streamer Control Center" },
  description: "Gaming Neon Edition – điều khiển overlay livestream TikTok LIVE Studio",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#080B12", colorScheme: "dark" };

export default function DashboardRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${body.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full">{children}</body>
    </html>
  );
}
