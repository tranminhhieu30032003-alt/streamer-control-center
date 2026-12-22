/** Milestones delivered so far – later modules show an "Mx" badge. */
export const CURRENT_MILESTONE = 2;

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  /** Milestone where the module becomes functional. */
  milestone: number;
}

export const NAV: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: "◈", milestone: 1 },
  { href: "/dashboard/overlays", label: "Overlay Studio", icon: "▣", milestone: 1 },
  { href: "/dashboard/gift-alerts", label: "Gift Alerts", icon: "✦", milestone: 3 },
  { href: "/dashboard/chat", label: "Chat Overlay", icon: "☰", milestone: 3 },
  { href: "/dashboard/chat-voice", label: "Giọng đọc bình luận", icon: "◉", milestone: 2 },
  { href: "/dashboard/background", label: "Gaming Background", icon: "◐", milestone: 1 },
  { href: "/dashboard/gaming-frame", label: "Gaming Animated Frame", icon: "⬒", milestone: 2 },
  { href: "/dashboard/goals", label: "Goals & Leaderboard", icon: "▲", milestone: 3 },
  { href: "/dashboard/music", label: "Music Visualizer", icon: "♫", milestone: 4 },
  { href: "/dashboard/sounds", label: "Sound Effects", icon: "♪", milestone: 4 },
  { href: "/dashboard/media", label: "Media Library", icon: "▤", milestone: 4 },
  { href: "/dashboard/scenes", label: "Scene Manager", icon: "⧉", milestone: 2 },
  { href: "/dashboard/simulator", label: "Event Simulator", icon: "⚡", milestone: 1 },
  { href: "/dashboard/connections", label: "Event Connections", icon: "⇄", milestone: 1 },
  { href: "/dashboard/settings", label: "Settings", icon: "⚙", milestone: 1 },
];
