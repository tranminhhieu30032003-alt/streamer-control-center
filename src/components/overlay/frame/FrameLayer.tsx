"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { builtinArtwork } from "@/lib/overlay/artworks";
import {
  REACTION_MS,
  frameAreas,
  frameClipPath,
  giftTier,
  type ArtworkRef,
  type FrameConfig,
  type FrameText,
  type GiftTier,
  type Rect,
} from "@/lib/overlay/frame";
import type { FontName } from "@/lib/overlay/elements";
import { useLive } from "../LiveBus";
import { modeLimits, useRender } from "../RenderContext";
import { subscribe } from "../effects/ticker";
import { ensureFont, fontStack } from "../elements/fonts";
import { acquireAudio, onAudioState, setAudioSensitivity, audioState, type AudioState } from "./audio";
import { FrameMagic } from "./FrameMagic";
import { FrameParticles } from "./FrameParticles";
import { boostParticles, frameFx } from "./fx-state";
import { playReactionSound } from "./sound";
import "./frame.css";

interface Reaction {
  id: number;
  tier: GiftTier;
  demo: boolean;
}

const MAX_REACTIONS = 3;

/** Artwork image layers (built-ins have 3 parallax layers, uploads are one flat image). */
function Artwork({ art, focusY }: { art: ArtworkRef | null; focusY: number }) {
  const { mediaUrl } = useRender();
  if (!art) return null;
  const layers = art.kind === "builtin" ? builtinArtwork(art.id) : null;
  const srcs = layers ? [layers.bg, layers.mid, layers.fg] : art.kind === "media" ? [mediaUrl(art.id)] : [];
  return (
    <>
      {srcs.map((src, i) => (
        <div key={i} className="gf-layer" data-depth={srcs.length === 1 ? 1 : i} style={{ "--gf-focus": `${focusY * 100}%` } as CSSProperties}>
          {/* eslint-disable-next-line @next/next/no-img-element -- data: URIs / token-scoped media, no optimizer */}
          <img src={src} alt="" draggable={false} decoding="async" />
        </div>
      ))}
    </>
  );
}

function TextBlock({ area, items, font, glow, x, y }: { area: Rect; items: FrameText[]; font: FontName; glow: string; x: number; y: number }) {
  const shown = items.filter((t) => t.enabled && t.text.trim());
  useEffect(() => ensureFont(font), [font]);
  if (!shown.length || area.h <= 0) return null;
  return (
    <div className="gf-texts" data-frame-text style={{ left: area.x + area.w * x, top: area.y + area.h * y, fontFamily: fontStack(font) }}>
      {shown.map((t, i) => (
        <div
          key={i}
          className="gf-text"
          style={{ fontSize: t.size, color: t.color, textShadow: `0 0 ${t.size * 0.25}px ${glow}, 0 0 ${t.size * 0.6}px ${glow}, 0 3px 6px rgba(0,0,0,.6)` }}
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}

/** Frequency bars – drawn only from a real analyser signal (hidden otherwise). */
function Visualizer({ area, color, color2 }: { area: Rect; color: string; color2: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { perf, displayScale } = useRender();
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const s = Math.min(1, displayScale);
    c.width = Math.max(2, Math.round(area.w * 0.8 * s));
    c.height = Math.max(2, Math.round(110 * s));
    const sub = subscribe(() => {
      ctx.clearRect(0, 0, c.width, c.height);
      const bins = frameFx.bins;
      c.dataset.active = bins ? "1" : "0";
      if (!bins) return;
      const n = bins.length;
      const bw = c.width / n;
      const g = ctx.createLinearGradient(0, c.height, 0, 0);
      g.addColorStop(0, color);
      g.addColorStop(1, color2);
      ctx.fillStyle = g;
      for (let i = 0; i < n; i++) {
        const h = Math.max(2, bins[i] * c.height);
        ctx.fillRect(i * bw + bw * 0.15, c.height - h, bw * 0.7, h);
      }
    }, modeLimits(perf).fps === 60 ? 60 : 30);
    return () => sub.stop();
  }, [area.w, color, color2, perf, displayScale]);
  return (
    <canvas
      ref={ref}
      data-frame-visualizer
      style={{ position: "absolute", left: area.x + area.w * 0.1, top: area.y + area.h - 140, width: area.w * 0.8, height: 110 }}
    />
  );
}

function Roses({ areas, color }: { areas: Rect[]; color: string }) {
  // computed once per reaction (positions must not reshuffle on re-render)
  const [roses] = useState(() => {
    const out: { x: number; y: number; dx: number; dy: number; rot: number; delay: number; size: number }[] = [];
    for (const a of areas) {
      if (a.h < 60) continue;
      for (let i = 0; i < 9; i++) {
        out.push({
          x: a.x + Math.random() * (a.w - 64),
          y: a.y + a.h * (0.55 + Math.random() * 0.4),
          dx: (Math.random() - 0.5) * 220,
          dy: -(a.h * (0.4 + Math.random() * 0.5)),
          rot: (Math.random() - 0.5) * 540,
          delay: Math.random() * 0.8,
          size: 44 + Math.random() * 36,
        });
      }
    }
    return out;
  });
  return (
    <>
      {roses.map((r, i) => (
        <svg
          key={i}
          className="gf-rose"
          viewBox="0 0 64 64"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size, animationDelay: `${r.delay}s`, "--dx": `${r.dx}px`, "--dy": `${r.dy}px`, "--rot": `${r.rot}deg`, "--dur": "2.6s", opacity: 0 } as CSSProperties}
        >
          <path d="M32 40 C30 50 28 56 26 62" stroke="#2f9e44" strokeWidth="3" fill="none" />
          <path d="M28 52 C20 48 16 50 14 54 C20 56 24 55 28 52 Z" fill="#37b24d" />
          <circle cx="32" cy="26" r="15" fill={color} />
          <circle cx="24" cy="24" r="10" fill="#e8174d" />
          <circle cx="40" cy="24" r="10" fill="#e8174d" />
          <path d="M32 18 C40 20 38 30 32 30 C27 30 26 24 31 23" stroke="#8d0b2e" strokeWidth="2" fill="none" />
        </svg>
      ))}
    </>
  );
}

/**
 * Gaming Animated Frame renderer. Everything decorative lives inside one container whose
 * clip-path covers only the top and bottom areas, so no artwork, particle or reaction can ever
 * paint over the gameplay window. The gameplay border is drawn outside the window edges.
 */
export function FrameLayer({ frame, width, height, showDemo, audioTest = false }: { frame: FrameConfig; width: number; height: number; showDemo: boolean; audioTest?: boolean }) {
  const { editor, paused } = useRender();
  const { game, top, bottom } = frameAreas(frame, width, height);
  const clip = frameClipPath(frame, width, height);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [sound, setSound] = useState<"none" | "played" | "blocked">("none");
  const [audio, setAudio] = useState<AudioState>(audioState);
  const rootRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);
  const cfgRef = useRef(frame);
  useEffect(() => {
    cfgRef.current = frame;
  });

  // ── gift reactions (real events; demo/simulated events only when the overlay allows DEMO) ──
  useLive((s) => {
    if (s.kind === "clear") {
      setReactions([]);
      return;
    }
    const e = s.event;
    if (e.type !== "GIFT" || (e.isDemo && !showDemo)) return;
    const f = cfgRef.current;
    const tier = giftTier(e.data as { giftName: string; quantity: number; unitValue?: number }, f.gift);
    if (!tier) return;
    const id = ++seq.current;
    setReactions((list) => [...list.slice(-(MAX_REACTIONS - 1)), { id, tier, demo: e.isDemo }]);
    boostParticles(tier === "rose" ? 0.6 : tier === "special" ? 0.8 : 1);
    if (f.gift.sound && tier !== "rose") setSound(playReactionSound(tier, f.gift.volume) ? "played" : "blocked");
    setTimeout(() => setReactions((list) => list.filter((r) => r.id !== id)), REACTION_MS[tier]);
  });

  // ── audio reaction: only with a real, permitted audio input ──
  const wantAudio = frame.audio.enabled && (!editor || audioTest);
  useEffect(() => onAudioState(setAudio), []);
  useEffect(() => {
    setAudioSensitivity(frame.audio.sensitivity);
  }, [frame.audio.sensitivity]);
  useEffect(() => {
    if (!wantAudio) return;
    return acquireAudio();
  }, [wantAudio]);
  const audioActive = wantAudio && audio === "active";
  useEffect(() => {
    const el = rootRef.current;
    if (!audioActive || !el) return;
    const sub = subscribe(() => {
      el.style.setProperty("--gf-audio", (cfgRef.current.audio.glow ? frameFx.audio : 0).toFixed(3));
    }, 30);
    return () => {
      sub.stop();
      el.style.setProperty("--gf-audio", "0");
    };
  }, [audioActive]);

  const m = frame.motion;
  const mc = frame.magic;
  const totalH = top.h + bottom.h || 1;
  const last = reactions[reactions.length - 1];
  const special = reactions.some((r) => r.tier !== "rose");
  const rootVars = {
    "--gf-speed": m.speed,
    "--gf-amt": m.amount,
    "--gf-sweep": m.sweepColor,
    "--c1": frame.game.border.color,
    "--c2": frame.game.border.color2,
    clipPath: clip,
  } as CSSProperties;
  const b = frame.game.border;

  return (
    <>
      <div
        ref={rootRef}
        className={`gf-root gf-m-${m.type}${paused ? " gf-paused" : ""}${special ? " gf-special" : ""}`}
        style={rootVars}
        data-frame
        data-frame-preset={frame.presetId ?? "custom"}
        data-frame-artwork={frame.artwork ? `${frame.artwork.kind}:${frame.artwork.id}` : "none"}
        data-gift-reaction={last?.tier ?? "none"}
        data-reaction-sound={sound}
        data-audio={wantAudio ? audio : "off"}
      >
        <div className="gf-art" style={{ filter: `brightness(${m.brightness}) saturate(${m.saturation})` }}>
          <Artwork art={frame.artwork} focusY={m.focusY} />
        </div>
        {frame.bottomArtwork && bottom.h > 0 && (
          <div className="gf-box gf-art" style={{ left: 0, top: bottom.y, width, height: bottom.h, filter: `brightness(${m.brightness}) saturate(${m.saturation})` }}>
            <Artwork art={frame.bottomArtwork} focusY={m.focusY} />
          </div>
        )}

        {frame.top.lightSweep && top.h > 0 && <div className="gf-box gf-sweep" style={{ left: 0, top: 0, width, height: top.h }} />}
        {frame.bottom.lightSweep && bottom.h > 0 && <div className="gf-box gf-sweep" style={{ left: 0, top: bottom.y, width, height: bottom.h }} />}

        {top.h > 0 && frame.top.magic.map((id) => <FrameMagic key={`t-${id}`} id={id} area={top} color={mc.color} color2={mc.color2} intensity={mc.intensity} />)}
        {bottom.h > 0 && frame.bottom.magic.map((id) => <FrameMagic key={`b-${id}`} id={id} area={bottom} color={mc.color} color2={mc.color2} intensity={mc.intensity} />)}

        {frame.particles.count > 0 && frame.top.particles && top.h > 0 && (
          <FrameParticles rect={top} cfg={frame.particles} share={top.h / totalH} paused={paused} audio={audioActive && frame.audio.particles} />
        )}
        {frame.particles.count > 0 && frame.bottom.particles && bottom.h > 0 && (
          <FrameParticles rect={bottom} cfg={frame.particles} share={bottom.h / totalH} paused={paused} audio={audioActive && frame.audio.particles} />
        )}

        <TextBlock
          area={top}
          items={[frame.top.gameName, frame.top.streamerName, frame.top.customText]}
          font={frame.top.font}
          glow={frame.top.glowColor}
          x={frame.top.textX}
          y={frame.top.textY}
        />
        <TextBlock area={bottom} items={[frame.bottom.streamerName]} font={frame.bottom.font} glow={frame.bottom.glowColor} x={frame.bottom.textX} y={frame.bottom.textY} />
        {frame.bottom.logo.enabled && frame.bottom.logo.mediaId && bottom.h > 0 && <Logo id={frame.bottom.logo.mediaId} size={frame.bottom.logo.size} area={bottom} />}
        {frame.bottom.visualizer && audioActive && bottom.h > 0 && <Visualizer area={bottom} color={b.color} color2={b.color2} />}
        {frame.bottom.energy && bottom.h > 0 && <div className="gf-energy" style={{ left: 0, top: bottom.y + Math.max(b.enabled ? b.width : 0, 0) + 6, width }} />}

        {/* reactions */}
        {reactions.map((r) =>
          r.tier === "rose" ? (
            <Roses key={r.id} areas={[top, bottom]} color="#ff2d6f" />
          ) : r.tier === "special" ? (
            <div key={r.id} data-reaction="special">
              <div className="gf-flash" />
              <div className="gf-gamewave" style={{ left: game.x, top: game.y, width: game.w, height: game.h }} />
              <div className="gf-gamewave d2" style={{ left: game.x, top: game.y, width: game.w, height: game.h }} />
            </div>
          ) : (
            <div key={r.id} data-reaction="legendary">
              <div className="gf-legend-rays" />
              <div className="gf-legend" />
              <div className="gf-gamewave" style={{ left: game.x, top: game.y, width: game.w, height: game.h, borderColor: "#FFD27A" }} />
            </div>
          ),
        )}
        {reactions.some((r) => r.demo) && bottom.h > 40 && (
          <span className="gf-demo-tag" style={{ right: 24, top: bottom.y + bottom.h - 52 }}>
            DEMO
          </span>
        )}
      </div>

      {/* outside the clip: border hugs the window from the outside; guide only while calibrating */}
      <div className="gf-over" style={{ "--c1": b.color, "--c2": b.color2 } as CSSProperties}>
        {b.enabled && (
          <>
            <div
              className="gf-border-glow"
              style={{ left: game.x - b.width, top: game.y - b.width, width: game.w + b.width * 2, height: game.h + b.width * 2, boxShadow: b.glow ? `0 0 ${b.glow}px ${b.glow / 3}px ${b.color}` : undefined, clipPath: outsideClip(game, b.width, b.glow) }}
            />
            <div className="gf-border" data-frame-border style={{ left: game.x - b.width, top: game.y - b.width, width: game.w + b.width * 2, height: game.h + b.width * 2, borderWidth: b.width }} />
          </>
        )}
        {frame.guide && (
          <div className="gf-guide" data-frame-guide style={{ left: game.x, top: game.y, width: game.w, height: game.h }}>
            <span>
              VÙNG GAMEPLAY {game.w}×{game.h}
              <br />
              Đặt nguồn game khớp khung này rồi tắt hướng dẫn
            </span>
          </div>
        )}
      </div>
    </>
  );
}

/** Clip for the glow element: everything around the border box except the window itself. */
function outsideClip(game: Rect, bw: number, glow: number) {
  const pad = glow * 2 + bw;
  const o = -pad;
  const w = game.w + bw * 2;
  const h = game.h + bw * 2;
  return `path(evenodd, "M${o} ${o}H${w + pad}V${h + pad}H${o}Z M${bw} ${bw}H${bw + game.w}V${bw + game.h}H${bw}Z")`;
}

function Logo({ id, size, area }: { id: string; size: number; area: Rect }) {
  const { mediaUrl } = useRender();
  const s = Math.min(size, area.h * 0.8);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- token-scoped media
    <img
      src={mediaUrl(id)}
      alt=""
      data-frame-logo
      style={{ position: "absolute", left: area.x + area.w / 2 - s / 2, top: area.y + area.h * 0.18, width: s, height: s, objectFit: "contain", filter: "drop-shadow(0 0 12px rgba(0,229,255,.6))" }}
    />
  );
}
