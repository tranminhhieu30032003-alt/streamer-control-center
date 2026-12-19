import type { Overlay, OverlayKind } from "@/generated/prisma/client";
import {
  KIND_SLUG,
  normalizeOverlayConfig,
  type OverlayConfig,
  type OverlayKindName,
} from "@/lib/overlay/config";
import { db } from "../db";
import { decrypt, encrypt, randomToken, sha256 } from "../crypto";
import { publish } from "../realtime/bus";

export interface OverlayDTO {
  id: string;
  kind: OverlayKindName;
  name: string;
  width: number;
  height: number;
  version: number;
  config: OverlayConfig;
  createdAt: string;
  updatedAt: string;
  /** Path of the active public URL, or null when the token was revoked. */
  urlPath: string | null;
  tokenCreatedAt: string | null;
  lastSeenAt: string | null;
}

type OverlayWithTokens = Overlay & {
  tokens: { tokenEnc: string; createdAt: Date; lastSeenAt: Date | null }[];
};

export function overlayPath(kind: OverlayKindName, token: string) {
  return `/overlay/${KIND_SLUG[kind]}/${token}`;
}

export function toOverlayDTO(o: OverlayWithTokens): OverlayDTO {
  const active = o.tokens[0];
  return {
    id: o.id,
    kind: o.kind,
    name: o.name,
    width: o.width,
    height: o.height,
    version: o.version,
    config: normalizeOverlayConfig(o.config),
    createdAt: o.createdAt.toISOString(),
    updatedAt: o.updatedAt.toISOString(),
    urlPath: active ? overlayPath(o.kind, decrypt(active.tokenEnc)) : null,
    tokenCreatedAt: active?.createdAt.toISOString() ?? null,
    lastSeenAt: active?.lastSeenAt?.toISOString() ?? null,
  };
}

const activeTokens = {
  where: { revokedAt: null },
  orderBy: { createdAt: "desc" as const },
  take: 1,
  select: { tokenEnc: true, createdAt: true, lastSeenAt: true },
};

export async function listOverlays(userId: string): Promise<OverlayDTO[]> {
  const rows = await db().overlay.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    include: { tokens: activeTokens },
  });
  return rows.map(toOverlayDTO);
}

export async function getOverlay(userId: string, id: string): Promise<OverlayDTO | null> {
  const row = await db().overlay.findFirst({ where: { id, userId }, include: { tokens: activeTokens } });
  return row ? toOverlayDTO(row) : null;
}

function newTokenData() {
  const token = randomToken(24); // 192 bits, URL-safe
  return { tokenHash: sha256(token), tokenEnc: encrypt(token) };
}

export async function createOverlay(
  userId: string,
  input: { kind: OverlayKindName; name: string; width: number; height: number },
): Promise<OverlayDTO> {
  const row = await db().overlay.create({
    data: {
      userId,
      kind: input.kind as OverlayKind,
      name: input.name,
      width: input.width,
      height: input.height,
      config: normalizeOverlayConfig({}) as object,
      tokens: { create: newTokenData() },
    },
    include: { tokens: activeTokens },
  });
  return toOverlayDTO(row);
}

/** Revokes every active token of an overlay. Open overlay sockets are closed immediately. */
export async function revokeTokens(userId: string, overlayId: string) {
  const owned = await db().overlay.findFirst({ where: { id: overlayId, userId }, select: { id: true } });
  if (!owned) return false;
  await db().overlayToken.updateMany({ where: { overlayId, revokedAt: null }, data: { revokedAt: new Date() } });
  await publish({ kind: "token-revoked", userId, overlayId });
  return true;
}

/** Revokes the old URL and issues a new one. */
export async function rotateToken(userId: string, overlayId: string): Promise<OverlayDTO | null> {
  if (!(await revokeTokens(userId, overlayId))) return null;
  await db().overlayToken.create({ data: { overlayId, ...newTokenData() } });
  return getOverlay(userId, overlayId);
}

export interface ResolvedOverlay {
  overlayId: string;
  userId: string;
  kind: OverlayKindName;
  tokenId: string;
  tokenHash: string;
}

/** Public lookup used by overlay pages and the WebSocket hub. Returns null for unknown/revoked tokens. */
export async function resolveOverlayToken(token: string | null | undefined): Promise<ResolvedOverlay | null> {
  if (!token || token.length < 20 || token.length > 64 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const tokenHash = sha256(token);
  const row = await db().overlayToken.findUnique({
    where: { tokenHash },
    include: { overlay: { select: { id: true, userId: true, kind: true } } },
  });
  if (!row || row.revokedAt) return null;
  return {
    overlayId: row.overlay.id,
    userId: row.overlay.userId,
    kind: row.overlay.kind,
    tokenId: row.id,
    tokenHash,
  };
}

export async function touchToken(tokenId: string) {
  await db().overlayToken.update({ where: { id: tokenId }, data: { lastSeenAt: new Date() } }).catch(() => {});
}

/** Render data exposed publicly to the overlay. Contains no account information. */
export async function publicOverlayConfig(resolved: ResolvedOverlay) {
  const o = await db().overlay.findUnique({ where: { id: resolved.overlayId } });
  if (!o) return null;
  return {
    overlayId: o.id,
    kind: o.kind as OverlayKindName,
    width: o.width,
    height: o.height,
    version: o.version,
    config: normalizeOverlayConfig(o.config),
  };
}
