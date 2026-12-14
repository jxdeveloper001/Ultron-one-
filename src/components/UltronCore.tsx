"use client";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

/**
 * ULTRON core. The living particle sphere is ThreeUI Community's
 * OrbitalSphereBackground (@designcodeio/threeui, MIT) — speed/hue react to
 * ULTRON's state. HUD rings around it are custom SVG/CSS.
 */
const OrbitalSphere = dynamic(
  () => import("@designcodeio/threeui/components/OrbitalSphereBackground").then((m) => m.OrbitalSphereBackground),
  { ssr: false },
);

export type CoreState = "idle" | "listening" | "processing";

export default function UltronCore({
  state, size = 340, accent = "red",
}: { state: CoreState; size?: number; accent?: "red" | "cyan" }) {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const fn = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);

  const speed = reduced ? 0 : state === "processing" ? 2.6 : state === "listening" ? 1.5 : 0.7;
  const hue = accent === "red" ? 0.3 : 0.82;

  return (
    <div className="relative mx-auto" style={{ width: size, height: size, maxWidth: "86vw", aspectRatio: "1" }}
      role="img" aria-label={`ULTRON core — ${state}`}>
      {/* pulse rings */}
      <div className="pulse-ring absolute inset-[6%] rounded-full border"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 45%, transparent)" }} />
      <div className="pulse-ring absolute inset-[6%] rounded-full border"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 30%, transparent)", animationDelay: "1.6s" }} />

      {/* outer HUD ring with ticks */}
      <svg viewBox="0 0 200 200" className={`absolute inset-0 h-full w-full ${state === "processing" ? "ring-spin-fast" : "ring-spin"}`}>
        <circle cx="100" cy="100" r="96" fill="none" stroke="rgba(255,255,255,.14)" strokeWidth="1" strokeDasharray="2 7" />
        <circle cx="100" cy="100" r="88" fill="none" stroke="var(--accent)" strokeWidth="1.6"
          strokeDasharray="70 483" strokeLinecap="round" opacity=".9" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI) / 6;
          const x1 = 100 + Math.cos(a) * 90, y1 = 100 + Math.sin(a) * 90;
          const x2 = 100 + Math.cos(a) * 96, y2 = 100 + Math.sin(a) * 96;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,.5)" strokeWidth="1.4" />;
        })}
      </svg>
      {/* counter-rotating ring */}
      <svg viewBox="0 0 200 200" className="ring-spin-rev absolute inset-[7%] h-[86%] w-[86%]">
        <circle cx="100" cy="100" r="94" fill="none" stroke="rgba(55,224,255,.35)" strokeWidth="1" strokeDasharray="26 14 4 14" />
        <circle cx="100" cy="100" r="80" fill="none" stroke="rgba(255,255,255,.10)" strokeWidth="6" strokeDasharray="1 9" />
      </svg>

      {/* living sphere */}
      <div className="absolute inset-[13%] overflow-hidden rounded-full"
        style={{ boxShadow: "0 0 70px var(--accent-soft), inset 0 0 60px rgba(0,0,0,.75)", filter: accent === "red" ? "hue-rotate(72deg) saturate(1.25)" : "hue-rotate(-52deg) saturate(1.15)" }}>
        <OrbitalSphere className="h-full w-full" speed={speed} hue={hue}
          particleSize={0.02} particleOpacity={0.9} orbitOpacity={0.4} haloOpacity={0.35} scale={1} />
      </div>

      {/* center eye */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none">
        <div className="mx-auto rounded-full blink"
          style={{
            width: size * 0.055, height: size * 0.055, background: "var(--accent)",
            boxShadow: "0 0 26px var(--accent), 0 0 60px var(--accent-soft)",
          }} />
      </div>
      <div className="scanline" />
    </div>
  );
}
