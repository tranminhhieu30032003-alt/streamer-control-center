import { SLUG_KIND } from "@/lib/overlay/config";
import { publicOverlayConfig, resolveOverlayToken } from "@/server/overlays/service";
import { OverlayRenderer } from "@/components/overlay/OverlayRenderer";

/**
 * Public overlay page: /overlay/<kind>/<token>.
 * No login, no account data – the token only grants read access to this overlay's render state.
 * Unknown or revoked tokens render an empty transparent page so nothing leaks onto the stream.
 */
export default async function OverlayPage({ params }: { params: Promise<{ kind: string; token: string }> }) {
  const { kind, token } = await params;
  const resolved = await resolveOverlayToken(token);
  if (!resolved || SLUG_KIND[kind] !== resolved.kind) {
    return <div className="ov-root" data-overlay-state="invalid" />;
  }
  const initial = await publicOverlayConfig(resolved);
  if (!initial) return <div className="ov-root" data-overlay-state="invalid" />;
  return <OverlayRenderer token={token} initial={initial} />;
}
