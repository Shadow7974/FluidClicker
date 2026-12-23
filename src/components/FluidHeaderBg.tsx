import { useEffect, useId, useRef } from "react";
import { api } from "../api";
import type { EngineState } from "../types";

interface FluidHeaderBgProps {
  enabled: boolean;
  engineState: EngineState;
  paused: boolean;
}

// Mathematically C1-continuous, two-period multi-harmonic curves (period = 400
// in an 800x88 viewBox). Solid body extends to y = 88 to prevent exposed bottom
// corners during vigorous window shake tilts, while visible water spans y = 10..44.
const BACK_FILL_PATH =
  "M 0.0 18.55 C 16.7 18.52, 33.3 17.76, 50.0 16.23 C 66.7 14.70, 83.3 12.48, 100.0 10.81 C 116.7 9.14, 133.3 8.17, 150.0 8.43 C 166.7 8.69, 183.3 10.12, 200.0 11.69 C 216.7 13.27, 233.3 14.84, 250.0 15.72 C 266.7 16.59, 283.3 16.82, 300.0 16.94 C 316.7 17.07, 333.3 17.23, 350.0 17.62 C 366.7 18.01, 383.3 18.58, 400.0 18.55 C 416.7 18.52, 433.3 17.76, 450.0 16.23 C 466.7 14.70, 483.3 12.48, 500.0 10.81 C 516.7 9.14, 533.3 8.17, 550.0 8.43 C 566.7 8.69, 583.3 10.12, 600.0 11.69 C 616.7 13.27, 633.3 14.84, 650.0 15.72 C 666.7 16.59, 683.3 16.82, 700.0 16.94 C 716.7 17.07, 733.3 17.23, 750.0 17.62 C 766.7 18.01, 783.3 18.58, 800.0 18.55 L 800 88 L 0 88 Z";

const MID_CREST_PATH =
  "M 0.0 20.08 C 16.7 21.12, 33.3 21.37, 50.0 21.33 C 66.7 21.29, 83.3 21.14, 100.0 21.59 C 116.7 22.04, 133.3 23.09, 150.0 23.88 C 166.7 24.67, 183.3 25.00, 200.0 24.11 C 216.7 23.22, 233.3 21.12, 250.0 18.97 C 266.7 16.81, 283.3 14.82, 300.0 14.22 C 316.7 13.61, 333.3 14.41, 350.0 15.82 C 366.7 17.23, 383.3 19.04, 400.0 20.08 C 416.7 21.12, 433.3 21.37, 450.0 21.33 C 466.7 21.29, 483.3 21.14, 500.0 21.59 C 516.7 22.04, 533.3 23.09, 550.0 23.88 C 566.7 24.67, 583.3 25.00, 600.0 24.11 C 616.7 23.22, 633.3 21.12, 650.0 18.97 C 666.7 16.81, 683.3 14.82, 700.0 14.22 C 716.7 13.61, 733.3 14.41, 750.0 15.82 C 766.7 17.23, 783.3 19.04, 800.0 20.08";
const MID_FILL_PATH = `${MID_CREST_PATH} L 800 88 L 0 88 Z`;

const FRONT_CREST_PATH =
  "M 0.0 26.79 C 16.7 28.29, 33.3 30.03, 50.0 30.72 C 66.7 31.42, 83.3 30.95, 100.0 29.43 C 116.7 27.91, 133.3 25.48, 150.0 23.61 C 166.7 21.75, 183.3 20.59, 200.0 20.48 C 216.7 20.37, 233.3 21.19, 250.0 21.92 C 266.7 22.65, 283.3 23.16, 300.0 23.30 C 316.7 23.43, 333.3 23.30, 350.0 23.74 C 366.7 24.18, 383.3 25.30, 400.0 26.79 C 416.7 28.29, 433.3 30.03, 450.0 30.72 C 466.7 31.42, 483.3 30.95, 500.0 29.43 C 516.7 27.91, 533.3 25.48, 550.0 23.61 C 566.7 21.75, 583.3 20.59, 600.0 20.48 C 616.7 20.37, 633.3 21.19, 650.0 21.92 C 666.7 22.65, 683.3 23.16, 700.0 23.30 C 716.7 23.43, 733.3 23.30, 750.0 23.74 C 766.7 24.18, 783.3 25.30, 800.0 26.79";
const FRONT_FILL_PATH = `${FRONT_CREST_PATH} L 800 88 L 0 88 Z`;

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Multi-layer fluid water surface in the expanded TopBar.
 * - Idle & still: rich layered gradient surface with meniscus crest; 0% CPU
 *   (no active CSS animations, no rAF loop).
 * - Running / Holding: pure GPU-composited CSS translate3d drift across 3
 *   distinct spatial periods and speeds (+ gentle vertical breath on Hold).
 * - Window shake: coupled damped-spring slosh with counter-moving back/front
 *   rebound layers; self-cancels to 0% CPU as soon as motion settles or window hides.
 */
export function FluidHeaderBg({
  enabled,
  engineState,
  paused,
}: FluidHeaderBgProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const sloshRef = useRef<HTMLDivElement>(null);
  const backSloshRef = useRef<HTMLDivElement>(null);
  const midSloshRef = useRef<HTMLDivElement>(null);
  const frontSloshRef = useRef<HTMLDivElement>(null);

  const physicsRef = useRef({
    angle: 0,
    vel: 0,
    surge: 0,
    surgeVel: 0,
    lag: 0,
    lagVel: 0,
    rafId: null as number | null,
    lastTs: 0,
  });

  const stopSlosh = () => {
    const p = physicsRef.current;
    if (p.rafId !== null) {
      window.cancelAnimationFrame(p.rafId);
      p.rafId = null;
    }
    p.angle = 0;
    p.vel = 0;
    p.surge = 0;
    p.surgeVel = 0;
    p.lag = 0;
    p.lagVel = 0;
    p.lastTs = 0;
    if (sloshRef.current) sloshRef.current.style.transform = "";
    if (backSloshRef.current) backSloshRef.current.style.transform = "";
    if (midSloshRef.current) midSloshRef.current.style.transform = "";
    if (frontSloshRef.current) frontSloshRef.current.style.transform = "";
  };

  useEffect(() => {
    if (!enabled || paused) {
      stopSlosh();
      return;
    }

    let unlisten: (() => void) | undefined;
    let active = true;

    const step = (ts: number) => {
      const p = physicsRef.current;
      if (!active) {
        p.rafId = null;
        return;
      }

      const dt =
        p.lastTs === 0
          ? 1 / 60
          : Math.min(0.05, Math.max(0.001, (ts - p.lastTs) / 1000));
      p.lastTs = ts;

      // Primary weighty liquid tilt oscillator (natural frequency ~0.95 Hz).
      const accTilt = -36.0 * p.angle - 3.5 * p.vel;
      p.vel += accTilt * dt;
      p.angle = Math.max(-7.0, Math.min(7.0, p.angle + p.vel * dt));

      // Vertical surge / wall-impact heave.
      const accSurge = -28.0 * p.surge - 4.0 * p.surgeVel;
      p.surgeVel += accSurge * dt;
      p.surge = Math.max(-4.2, Math.min(4.2, p.surge + p.surgeVel * dt));

      // Secondary phase-lagged counter-slosh simulating liquid rebounding off edges.
      const accLag = -24.0 * (p.lag - p.angle * 0.72) - 3.1 * p.lagVel;
      p.lagVel += accLag * dt;
      p.lag = Math.max(-8.0, Math.min(8.0, p.lag + p.lagVel * dt));

      const settled =
        Math.abs(p.angle) < 0.025 &&
        Math.abs(p.vel) < 0.035 &&
        Math.abs(p.surge) < 0.025 &&
        Math.abs(p.surgeVel) < 0.035 &&
        Math.abs(p.lag) < 0.025 &&
        Math.abs(p.lagVel) < 0.035;

      if (settled) {
        stopSlosh();
        return;
      }

      const energy = Math.min(
        1,
        (Math.abs(p.angle) + Math.abs(p.vel) * 0.06) / 7.5,
      );
      const scaleY = 1 + energy * 0.14;

      if (sloshRef.current) {
        sloshRef.current.style.transform = `translate3d(0, ${(-p.surge).toFixed(2)}px, 0) rotate(${p.angle.toFixed(2)}deg)`;
      }
      if (backSloshRef.current) {
        backSloshRef.current.style.transform = `translate3d(${(-p.lag * 3.1).toFixed(2)}px, ${(p.surge * 0.25).toFixed(2)}px, 0)`;
      }
      if (midSloshRef.current) {
        midSloshRef.current.style.transform = `translate3d(${(p.angle * 1.4 - p.lag * 1.1).toFixed(2)}px, 0, 0)`;
      }
      if (frontSloshRef.current) {
        frontSloshRef.current.style.transform = `translate3d(${(p.lag * 2.4).toFixed(2)}px, 0, 0) scaleY(${scaleY.toFixed(3)})`;
      }

      p.rafId = window.requestAnimationFrame(step);
    };

    void api
      .onWindowShake((payload) => {
        if (!active || prefersReducedMotion()) return;
        const p = physicsRef.current;
        const dir = Math.max(-1, Math.min(1, payload.direction));
        const mag = Math.max(0.15, Math.min(1, payload.intensity));

        // Inertial slosh pushes liquid opposite to lateral window acceleration.
        p.vel = Math.max(-52, Math.min(52, p.vel - dir * mag * 34));
        p.surgeVel = Math.max(-24, Math.min(24, p.surgeVel + mag * 17));
        p.lagVel = Math.max(-44, Math.min(44, p.lagVel + dir * mag * 14));

        if (p.rafId === null) {
          p.lastTs = 0;
          p.rafId = window.requestAnimationFrame(step);
        }
      })
      .then((fn) => {
        if (!active) {
          fn();
        } else {
          unlisten = fn;
        }
      });

    return () => {
      active = false;
      unlisten?.();
      stopSlosh();
    };
  }, [enabled, paused]);

  if (!enabled) {
    return null;
  }

  const isRunning = engineState === "running";
  const isHolding = engineState === "holding";

  const stateToneClass = isRunning
    ? "fc-fluid-running"
    : isHolding
      ? "fc-fluid-holding"
      : "";

  const backAnimClass = isRunning
    ? "fc-wave-back-run will-change-transform"
    : isHolding
      ? "fc-wave-back-hold will-change-transform"
      : "";
  const midAnimClass = isRunning
    ? "fc-wave-mid-run will-change-transform"
    : isHolding
      ? "fc-wave-mid-hold will-change-transform"
      : "";
  const frontAnimClass = isRunning
    ? "fc-wave-front-run will-change-transform"
    : isHolding
      ? "fc-wave-front-hold will-change-transform"
      : "";

  const backGradId = `fc-bg-${uid}`;
  const midGradId = `fc-mg-${uid}`;
  const frontGradId = `fc-fg-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${stateToneClass}`}
    >
      {/* Subtle lower horizon wash adds ambient depth without touching top controls */}
      <div className="absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-sky-500/[0.08] to-transparent dark:from-sky-400/[0.07]" />

      {/* Oversized slosh container (-inset-x-12, -bottom-11) prevents any edge gaps up to +-7 deg */}
      <div
        ref={sloshRef}
        className="absolute -inset-x-12 -bottom-11 h-[88px] origin-[50%_52%]"
      >
        {/* Hold mode applies a calm vertical breath via GPU translate3d */}
        <div
          className={`absolute inset-0 transition-transform duration-300 ${
            isRunning ? "-translate-y-[1.5px]" : ""
          } ${isHolding ? "fc-hold-breathe will-change-transform" : ""}`}
        >
          {/* Layer 1: Distant deep swell (130% spatial period -> w-[260%]) */}
          <div ref={backSloshRef} className="absolute inset-0">
            <svg
              viewBox="0 0 800 88"
              preserveAspectRatio="none"
              className={`absolute bottom-0 left-0 h-full w-[260%] ${backAnimClass}`}
            >
              <defs>
                <linearGradient
                  id={backGradId}
                  x1="0"
                  y1="8"
                  x2="0"
                  y2="48"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop
                    offset="0%"
                    style={{
                      stopColor: "var(--fc-back-top)",
                      stopOpacity: "var(--fc-back-top-op)",
                    }}
                  />
                  <stop
                    offset="100%"
                    style={{
                      stopColor: "var(--fc-back-bot)",
                      stopOpacity: "var(--fc-back-bot-op)",
                    }}
                  />
                </linearGradient>
              </defs>
              <path d={BACK_FILL_PATH} fill={`url(#${backGradId})`} />
            </svg>
          </div>

          {/* Layer 2: Mid-depth organic swell (110% spatial period -> w-[220%]) */}
          <div ref={midSloshRef} className="absolute inset-0">
            <svg
              viewBox="0 0 800 88"
              preserveAspectRatio="none"
              className={`absolute bottom-0 left-0 h-full w-[220%] ${midAnimClass}`}
            >
              <defs>
                <linearGradient
                  id={midGradId}
                  x1="0"
                  y1="14"
                  x2="0"
                  y2="48"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop
                    offset="0%"
                    style={{
                      stopColor: "var(--fc-mid-top)",
                      stopOpacity: "var(--fc-mid-top-op)",
                    }}
                  />
                  <stop
                    offset="100%"
                    style={{
                      stopColor: "var(--fc-mid-bot)",
                      stopOpacity: "var(--fc-mid-bot-op)",
                    }}
                  />
                </linearGradient>
              </defs>
              <path d={MID_FILL_PATH} fill={`url(#${midGradId})`} />
              <path
                d={MID_CREST_PATH}
                fill="none"
                strokeWidth="1"
                style={{ stroke: "var(--fc-mid-crest)" }}
              />
            </svg>
          </div>

          {/* Layer 3: Foreground clear liquid + crisp two-pass meniscus highlight (w-[200%]) */}
          <div
            ref={frontSloshRef}
            className="absolute inset-0 origin-[50%_72%]"
          >
            <svg
              viewBox="0 0 800 88"
              preserveAspectRatio="none"
              className={`absolute bottom-0 left-0 h-full w-[200%] ${frontAnimClass}`}
            >
              <defs>
                <linearGradient
                  id={frontGradId}
                  x1="0"
                  y1="20"
                  x2="0"
                  y2="46"
                  gradientUnits="userSpaceOnUse"
                >
                  <stop
                    offset="0%"
                    style={{
                      stopColor: "var(--fc-front-top)",
                      stopOpacity: "var(--fc-front-top-op)",
                    }}
                  />
                  <stop
                    offset="52%"
                    style={{
                      stopColor: "var(--fc-front-mid)",
                      stopOpacity: "var(--fc-front-mid-op)",
                    }}
                  />
                  <stop
                    offset="100%"
                    style={{
                      stopColor: "var(--fc-front-bot)",
                      stopOpacity: "var(--fc-front-bot-op)",
                    }}
                  />
                </linearGradient>
              </defs>
              <path d={FRONT_FILL_PATH} fill={`url(#${frontGradId})`} />
              {/* Outer cyan rim gives contrast on light white backgrounds */}
              <path
                d={FRONT_CREST_PATH}
                fill="none"
                strokeWidth="2.4"
                style={{ stroke: "var(--fc-crest-rim)" }}
              />
              {/* Crisp glossy meniscus specular highlight along surface crest */}
              <path
                d={FRONT_CREST_PATH}
                fill="none"
                strokeWidth="1.25"
                style={{ stroke: "var(--fc-crest-hi)" }}
              />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
