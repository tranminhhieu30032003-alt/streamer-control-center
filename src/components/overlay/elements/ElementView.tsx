"use client";

import "./elements.css";
import { useEffect, type CSSProperties } from "react";
import type { ElementOf, OverlayElement } from "@/lib/overlay/elements";
import { rgba } from "../effects/color";
import { EffectCanvas } from "../effects/EffectCanvas";
import { useRender } from "../RenderContext";
import { ensureFont, fontStack } from "./fonts";
import { ChatWidget, CountdownWidget, GiftAlertWidget } from "./widgets";

export interface WidgetSettings {
  durationMs: number;
  showDemo: boolean;
}

/** Positions one element on the stage and applies its Animation Library settings. */
export function ElementView({ el, widgets }: { el: OverlayElement; widgets: WidgetSettings }) {
  const { animNonce, editor } = useRender();
  if (!el.visible && !editor) return null;
  const style: CSSProperties = {
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    opacity: el.visible ? el.opacity : 0.15,
  };
  const animVars = { "--ad": `${el.anim.duration}s`, "--adl": `${el.anim.delay}s` } as CSSProperties;
  return (
    <div className="ov-el" style={style} data-el-id={el.id} data-el-type={el.type}>
      <div key={`${animNonce}`} className={`ov-el-in${el.anim.enter !== "none" ? ` anim-in-${el.anim.enter}` : ""}`} style={animVars}>
        <div className={`ov-el-loop${el.anim.loop !== "none" ? ` anim-loop-${el.anim.loop}` : ""}`} style={animVars}>
          <div className="ov-box">
            <ElementBody el={el} widgets={widgets} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ElementBody({ el, widgets }: { el: OverlayElement; widgets: WidgetSettings }) {
  switch (el.type) {
    case "text":
      return <TextBody el={el} />;
    case "shape":
      return <ShapeBody el={el} />;
    case "image":
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={el.props.src} alt="" referrerPolicy="no-referrer" draggable={false} style={{ width: "100%", height: "100%", objectFit: el.props.fit, borderRadius: el.props.radius, display: "block" }} />
      );
    case "video":
      return (
        <video
          src={el.props.src}
          autoPlay
          muted
          loop={el.props.loop}
          playsInline
          style={{ width: "100%", height: "100%", objectFit: el.props.fit, borderRadius: el.props.radius, display: "block" }}
        />
      );
    case "webcam":
      return <WebcamFrame el={el} />;
    case "gift-alert":
      return <GiftAlertWidget el={el} durationMs={widgets.durationMs} showDemo={widgets.showDemo} />;
    case "chat":
      return <ChatWidget el={el} showDemo={widgets.showDemo} />;
    case "countdown":
      return <CountdownWidget el={el} />;
    case "effect":
      return <EffectCanvas layer={el.props.layer} radius={el.props.radius} />;
  }
}

function TextBody({ el }: { el: ElementOf<"text"> }) {
  const p = el.props;
  useEffect(() => ensureFont(p.font), [p.font]);
  const style: CSSProperties = {
    fontFamily: fontStack(p.font),
    fontSize: p.size,
    fontWeight: p.weight,
    letterSpacing: p.letterSpacing,
    textTransform: p.uppercase ? "uppercase" : "none",
    justifyContent: p.align === "left" ? "flex-start" : p.align === "right" ? "flex-end" : "center",
    textAlign: p.align,
    color: p.color,
    WebkitTextStroke: p.stroke ? `${p.stroke}px ${p.strokeColor}` : undefined,
  };
  const glow = p.glow ? `drop-shadow(0 0 ${p.glow / 2}px ${rgba(p.glowColor, 0.9)}) drop-shadow(0 0 ${p.glow}px ${rgba(p.glowColor, 0.6)})` : undefined;
  const inner: CSSProperties = p.gradient
    ? { backgroundImage: `linear-gradient(90deg, ${p.color}, ${p.color2})`, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent" }
    : {};
  return (
    <div className="ov-text" style={{ ...style, filter: glow }}>
      <span style={{ ...inner, width: "100%" }}>{p.text}</span>
    </div>
  );
}

function ShapeBody({ el }: { el: ElementOf<"shape"> }) {
  const p = el.props;
  const glow = p.glow ? `0 0 ${p.glow}px ${rgba(p.stroke, 0.55)}` : undefined;
  if (p.shape === "line") {
    return (
      <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: Math.max(1, p.strokeWidth), transform: "translateY(-50%)", background: p.gradientStroke ? `linear-gradient(90deg, ${p.stroke}, ${p.stroke2})` : p.stroke, boxShadow: glow, borderRadius: p.strokeWidth }} />
    );
  }
  const radius = p.shape === "ellipse" ? "50%" : p.radius;
  return (
    <>
      <div style={{ position: "absolute", inset: 0, borderRadius: radius, background: rgba(p.fill, p.fillOpacity), boxShadow: glow, border: p.gradientStroke ? undefined : `${p.strokeWidth}px solid ${p.stroke}` }} />
      {p.gradientStroke && p.strokeWidth > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: radius,
            padding: p.strokeWidth,
            background: `linear-gradient(120deg, ${p.stroke}, ${p.stroke2})`,
            WebkitMask: "linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)",
            WebkitMaskComposite: "xor",
            maskComposite: "exclude",
          }}
        />
      )}
    </>
  );
}

/** Neon webcam frame. The inside stays transparent so the camera source in LIVE Studio shows through. */
function WebcamFrame({ el }: { el: ElementOf<"webcam"> }) {
  const p = el.props;
  const radius = p.shape === "circle" ? "50%" : p.shape === "rounded" ? p.radius : 0;
  const t = p.thickness;
  const glow = p.glow ? `0 0 ${p.glow}px ${rgba(p.color, 0.6)}, inset 0 0 ${p.glow * 0.6}px ${rgba(p.color, 0.35)}` : undefined;
  const corner = (pos: CSSProperties, sides: CSSProperties) => (
    <span className="ov-cam-corner" style={{ ...pos, ...sides, ["--c" as string]: p.color, filter: p.glow ? `drop-shadow(0 0 ${p.glow / 2}px ${p.color})` : undefined }} />
  );
  const corners = (w: number) => (
    <>
      {corner({ left: 0, top: 0 }, { borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: p.shape === "rounded" ? p.radius : 0 })}
      {corner({ right: 0, top: 0 }, { borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: p.shape === "rounded" ? p.radius : 0 })}
      {corner({ left: 0, bottom: 0 }, { borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: p.shape === "rounded" ? p.radius : 0 })}
      {corner({ right: 0, bottom: 0 }, { borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: p.shape === "rounded" ? p.radius : 0 })}
    </>
  );
  let frame;
  switch (p.style) {
    case "rgb":
      frame = <div className="ov-cam ov-cam-rgb" style={{ borderRadius: radius, ["--t" as string]: `${t}px`, filter: p.glow ? `drop-shadow(0 0 ${p.glow / 2}px ${rgba(p.color, 0.8)})` : undefined }} />;
      break;
    case "hud":
      frame = (
        <>
          <div className="ov-cam" style={{ borderRadius: radius, border: `${Math.max(1, t / 3)}px solid ${rgba(p.color, 0.45)}` }} />
          {corners(t)}
          <div className="ov-cam" style={{ inset: "auto 30% -1px 30%", height: t, background: p.color2, boxShadow: glow, borderRadius: t }} />
        </>
      );
      break;
    case "corners":
      frame = corners(t * 1.4);
      break;
    case "double":
      frame = (
        <>
          <div className="ov-cam" style={{ borderRadius: radius, border: `${t}px solid ${p.color}`, boxShadow: glow }} />
          <div className="ov-cam" style={{ inset: t * 2.2, borderRadius: radius, border: `${Math.max(1, t / 2)}px solid ${p.color2}`, boxShadow: p.glow ? `0 0 ${p.glow / 2}px ${rgba(p.color2, 0.6)}` : undefined }} />
        </>
      );
      break;
    default:
      frame = <div className="ov-cam" style={{ borderRadius: radius, border: `${t}px solid ${p.color}`, boxShadow: glow }} />;
  }
  return (
    <>
      {frame}
      {p.label && (
        <span className="ov-cam-label" style={{ background: p.style === "rgb" ? "linear-gradient(90deg,#ff3cac,#00e5ff)" : p.color, color: p.labelColor, boxShadow: p.glow ? `0 0 ${p.glow / 2}px ${rgba(p.color, 0.7)}` : undefined }}>
          {p.label}
        </span>
      )}
    </>
  );
}
