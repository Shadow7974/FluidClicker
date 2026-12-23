import { useEffect, useRef } from "react";
import { api } from "../api";
import type { EngineState } from "../types";

interface FluidHeaderBgProps {
  enabled: boolean;
  engineState: EngineState;
  paused: boolean;
}

// Seamless two-period sine paths (period = 400 in an 800-wide viewBox) so a
// pure GPU translate3d(0 -> -50%) loops seamlessly with zero JS overhead.
const BACK_WAVE_PATH =
  "M 0 11 C 50 14, 150 14, 200 11 C 250 8, 350 8, 400 11 C 450 14, 550 14, 600 11 C 650 8, 750 8, 800 11 L 800 32 L 0 32 Z";
const FRONT_WAVE_PATH =
  "M 0 14 C 50 10.5, 150 10.5, 200 14 C 250 17.5, 350 17.5, 400 14 C 450 10.5, 550 10.5, 600 14 C 650 17.5, 750 17.5, 800 14 L 800 32 L 0 32 Z";
const FRONT_CREST_PATH =
  "M 0 14 C 50 10.5, 150 10.5, 200 14 C 250 17.5, 350 17.5, 400 14 C 450 10.5, 550 10.5, 600 14 C 650 17.5, 750 17.5, 800 14";

function prefersReducedMotion(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Lightweight fluid water surface in the TopBar background.
 * - Idle & still: zero animations, zero rAF loops, 0% CPU.
 * - Running / Holding: pure CSS GPU-composited translate3d drift.
 * - Window shake: short self-stopping damped harmonic slosh driven by Rust
 *   `window-shake` events; auto-cancels as soon as motion settles or window hides.
 */
export function FluidHeaderBg({
  enabled,
  engineState,
  paused,
}: FluidHeaderBgProps) {
  const sloshRef = useRef<HTMLDivElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);
  const physicsRef = useRef({
    angle: 0,
    vel: 0,
    surge: 0,
    surgeVel: 0,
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
    p.lastTs = 0;
    if (sloshRef.current) sloshRef.current.style.transform = "";
    if (parallaxRef.current) parallaxRef.current.style.transform = "";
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
        p.lastTs === 0 ? 1 / 60 : Math.min(0.05, Math.max(0.001, (ts - p.lastTs) / 1000));
      p.lastTs = ts;

      // Damped spring oscillator for liquid tilt + gentle vertical heave.
      const kTilt = 52.0;
      const cTilt = 5.4;
      const accTilt = -kTilt * p.angle - cTilt * p.vel;
      p.vel += accTilt * dt;
      p.angle = Math.max(-5.5, Math.min(5.5, p.angle + p.vel * dt));

      const kSurge = 42.0;
      const cSurge = 6.2;
      const accSurge = -kSurge * p.surge - cSurge * p.surgeVel;
      p.surgeVel += accSurge * dt;
      p.surge = Math.max(-2.8, Math.min(2.8, p.surge + p.surgeVel * dt));

      const settled =
        Math.abs(p.angle) < 0.03 &&
        Math.abs(p.vel) < 0.04 &&
        Math.abs(p.surge) < 0.03 &&
        Math.abs(p.surgeVel) < 0.04;

      if (settled) {
        stopSlosh();
        return;
      }

      if (sloshRef.current) {
        sloshRef.current.style.transform = `translate3d(0, ${(-p.surge).toFixed(2)}px, 0) rotate(${p.angle.toFixed(2)}deg)`;
      }
      if (parallaxRef.current) {
        parallaxRef.current.style.transform = `translate3d(${(p.angle * 2.2).toFixed(2)}px, 0, 0)`;
      }

      p.rafId = window.requestAnimationFrame(step);
    };

    void api
      .onWindowShake((payload) => {
        if (!active || prefersReducedMotion()) return;
        const p = physicsRef.current;
        const dir = Math.max(-1, Math.min(1, payload.direction));
        const mag = Math.max(0.15, Math.min(1, payload.intensity));

        // Inertial slosh tilts opposite to lateral acceleration.
        p.vel = Math.max(-46, Math.min(46, p.vel - dir * mag * 30));
        p.surgeVel = Math.max(-22, Math.min(22, p.surgeVel + mag * 15));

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
  const isActive = isRunning || isHolding;

  const backAnimClass = isRunning
    ? "fc-wave-back will-change-transform"
    : isHolding
      ? "fc-wave-back-hold will-change-transform"
      : "";
  const frontAnimClass = isRunning
    ? "fc-wave-front will-change-transform"
    : isHolding
      ? "fc-wave-front-hold will-change-transform"
      : "";

  const backColorClass = isActive
    ? "text-sky-500/[0.15] dark:text-sky-400/[0.17]"
    : "text-sky-500/[0.10] dark:text-sky-400/[0.11]";
  const frontColorClass = isActive
    ? "text-sky-500/[0.22] dark:text-sky-400/[0.22]"
    : "text-sky-500/[0.14] dark:text-sky-400/[0.15]";
  const crestColorClass = isActive
    ? "text-sky-500/45 dark:text-sky-300/45"
    : "text-sky-500/30 dark:text-sky-300/30";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Oversized slosh container prevents edge gaps when tilted up to +-5.5 deg */}
      <div
        ref={sloshRef}
        className="absolute -inset-x-6 -bottom-2.5 h-[28px] origin-[50%_68%]"
      >
        <div ref={parallaxRef} className="absolute inset-0">
          <svg
            viewBox="0 0 800 32"
            preserveAspectRatio="none"
            className={`absolute bottom-0 left-0 h-full w-[200%] transition-colors duration-300 ${backColorClass} ${backAnimClass}`}
          >
            <path d={BACK_WAVE_PATH} fill="currentColor" />
          </svg>
        </div>

        <svg
          viewBox="0 0 800 32"
          preserveAspectRatio="none"
          className={`absolute bottom-0 left-0 h-full w-[200%] transition-colors duration-300 ${frontColorClass} ${frontAnimClass}`}
        >
          <path d={FRONT_WAVE_PATH} fill="currentColor" />
          <path
            d={FRONT_CREST_PATH}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.25"
            className={crestColorClass}
          />
        </svg>
      </div>
    </div>
  );
}
