import type { EventProvider } from "./provider";
import { DemoProvider } from "./providers/demo";

export interface ProviderInfo {
  id: string;
  name: string;
  description: string;
  available: boolean;
  isDemo: boolean;
  /** The connection runs in the streamer's dashboard tab, not on the server; managed on this page. */
  managedAt?: string;
  /** Shown when available=false. */
  pendingReason?: string;
}

/**
 * Catalogue of event sources. A provider is only "available" once a real, permitted adapter
 * exists – the TikTok entry stays pending until Milestone 5 so the UI can never show a fake
 * CONNECTED state.
 */
export const PROVIDERS: ProviderInfo[] = [
  {
    id: "demo",
    name: "Demo Provider",
    description: "Sinh sự kiện giả lập liên tục để thử overlay. Dữ liệu luôn gắn nhãn DEMO và không tính vào thống kê LIVE.",
    available: true,
    isDemo: true,
  },
  {
    id: "tikfinity",
    name: "TikFinity Desktop",
    description: "Nhận bình luận TikTok LIVE thật từ ứng dụng TikFinity chạy trên máy đang live. Hiện chỉ nhận bình luận, chưa nhận quà.",
    available: false,
    isDemo: false,
    managedAt: "/dashboard/chat-voice",
  },
  {
    id: "tiktok",
    name: "TikTok LIVE",
    description: "Nhận Gift, Chat, Follow, Like, Share từ phiên LIVE thật qua nguồn dữ liệu bạn chọn và được phép sử dụng.",
    available: false,
    isDemo: false,
    pendingReason: "Chờ tích hợp ở Milestone 5 – cần chọn nguồn dữ liệu hợp lệ.",
  },
  {
    id: "obs",
    name: "OBS Studio (WebSocket)",
    description: "Mở rộng sau: điều khiển Scene/nguồn trong OBS qua obs-websocket.",
    available: false,
    isDemo: false,
    pendingReason: "Dự kiến sau Milestone 5.",
  },
];

export function providerInfo(id: string) {
  return PROVIDERS.find((p) => p.id === id);
}

export function createProvider(id: string): EventProvider | null {
  switch (id) {
    case "demo":
      return new DemoProvider();
    default:
      return null;
  }
}
