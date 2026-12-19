import Link from "next/link";
import { notFound } from "next/navigation";

const PLANNED: Record<string, { title: string; milestone: number; items: string[] }> = {
  "gift-alerts": {
    title: "Gift Alerts",
    milestone: 3,
    items: ["Thư viện hiệu ứng Rose, Heart, Fire, Galaxy, Lightning, Explosion, Rainbow, Diamond, Legendary", "Cấp độ COMMON / RARE / EPIC / LEGENDARY", "Combo x5 / x10 / x20, chống đếm trùng", "Hàng đợi ưu tiên, tạm dừng, bỏ qua, giới hạn thời gian"],
  },
  chat: {
    title: "Chat Overlay",
    milestone: 3,
    items: ["Slide In, Fade In, Neon Glow, Typewriter, Pop Up, Floating", "Font, màu, vị trí, giới hạn dòng", "Lọc/chặn/highlight từ khóa", "Làm nổi bật người tặng quà, follower mới"],
  },
  goals: {
    title: "Goals & Leaderboard",
    milestone: 3,
    items: ["Gift / Diamond / Like / Follow / Share / Custom Goal", "Animation mốc 25/50/75/100%, tự chuyển goal", "Top 3 / Top 10 Gifters, Top Chatters", "Reset theo phiên, tách dữ liệu demo"],
  },
  music: {
    title: "Music Visualizer",
    milestone: 4,
    items: ["Music Player: playlist, queue, shuffle, repeat", "8 kiểu visualizer dùng Web Audio API / AnalyserNode", "Chỉ phân tích nguồn âm thanh trình duyệt được cấp quyền"],
  },
  sounds: {
    title: "Sound Effects",
    milestone: 4,
    items: ["Upload, preview, gán cho sự kiện", "Giới hạn âm lượng tránh âm thanh đột ngột"],
  },
  media: {
    title: "Media Library",
    milestone: 4,
    items: ["Upload ảnh/video/âm thanh có kiểm soát định dạng và dung lượng", "Lưu trữ cloud (cần cấu hình Storage)"],
  },
  scenes: {
    title: "Scene Manager",
    milestone: 2,
    items: ["Starting Soon, Main Gaming, Full Gameplay, Just Chatting, Gift Celebration, Break Time, Ending", "Lưu nhiều cấu hình scene", "Hướng dẫn quản lý scene trong TikTok LIVE Studio (chưa có API tự chuyển scene)"],
  },
};

export default async function PlannedSection({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  const info = PLANNED[section];
  if (!info) notFound();
  return (
    <div className="max-w-3xl">
      <h1 className="font-display text-2xl font-bold">{info.title}</h1>
      <div className="glass mt-6 rounded-2xl p-6">
        <span className="rounded-full border border-blue/30 bg-blue/10 px-3 py-1 text-xs font-semibold text-blue">NOT IMPLEMENTED · Milestone {info.milestone}</span>
        <p className="mt-4 text-sm text-muted">Module này chưa hoạt động. Phạm vi sẽ triển khai:</p>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-text">
          {info.items.map((i) => (
            <li key={i}>{i}</li>
          ))}
        </ul>
        <p className="mt-5 text-sm text-muted">
          Nền tảng cần cho module này (tài khoản, overlay URL, realtime engine, event pipeline) đã sẵn sàng. Có thể thử luồng sự kiện ở{" "}
          <Link href="/dashboard/simulator" className="text-cyan hover:underline">
            Event Simulator
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
