import type { NextConfig } from "next";

// The dashboard and overlays are fully dynamic, per-user and realtime, so we run without
// Cache Components / partial prefetching: every page reads live state from the API.
const nextConfig: NextConfig = {
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
    ];
    return [
      // Dashboard pages must never be framed by other sites.
      { source: "/((?!overlay).*)", headers: [...security, { key: "X-Frame-Options", value: "DENY" }] },
      // Overlay pages are embedded by TikTok LIVE Studio / OBS browser sources: allow framing,
      // never cache (config must update live) and keep them out of search engines.
      {
        source: "/overlay/:path*",
        headers: [
          ...security,
          { key: "Cache-Control", value: "no-store" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
    ];
  },
};

export default nextConfig;
