import type { OverlayKindName, ResolvedOverlayConfig } from "@/lib/overlay/config";
import type { ConnectionStatusName } from "@/lib/realtime/protocol";

export interface OverlayDTO {
  id: string;
  kind: OverlayKindName;
  name: string;
  width: number;
  height: number;
  version: number;
  config: ResolvedOverlayConfig;
  activeSceneId: string | null;
  createdAt: string;
  updatedAt: string;
  urlPath: string | null;
  tokenCreatedAt: string | null;
  lastSeenAt: string | null;
}

export interface ProviderRow {
  id: string;
  name: string;
  description: string;
  available: boolean;
  isDemo: boolean;
  managedAt?: string;
  pendingReason?: string;
  enabled: boolean;
  status: ConnectionStatusName;
  lastError: string | null;
  updatedAt: string | null;
}

export interface StatsBucket {
  gifts: number;
  giftValue: number;
  comments: number;
  follows: number;
  likes: number;
  shares: number;
  topGifters: { username: string; displayName?: string; avatarUrl?: string; value: number; gifts: number }[];
}

export interface StatsDTO {
  liveSessionId: string;
  startedAt: string;
  real: StatsBucket;
  demo: StatsBucket;
}
