import { useEffect, useState } from "react";
import { api } from "../api";
import type { CursorPoint } from "../types";

/**
 * Transparent fullscreen always-on-top coordinate picker overlay.
 * Uses a non-zero alpha backdrop so macOS guarantees click hit-testing across
 * the entire screen without requiring Screen Recording permission.
 */
export function PickerOverlay() {
  const [cursor, setCursor] = useState<CursorPoint>({ x: 0, y: 0 });

  useEffect(() => {
    document.documentElement.classList.add("picker-mode");
    const poll = window.setInterval(() => {
      void api
        .getCursorPosition()
        .then(setCursor)
        .catch(() => {});
    }, 60);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void api.cancelCoordinatePicker();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      window.clearInterval(poll);
      window.removeEventListener("keydown", onKeyDown, true);
      document.documentElement.classList.remove("picker-mode");
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.button === 0) {
      void api.confirmPickedLocation();
    } else {
      void api.cancelCoordinatePicker();
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onContextMenu={(e) => {
        e.preventDefault();
        void api.cancelCoordinatePicker();
      }}
      style={{ backgroundColor: "rgba(15, 23, 42, 0.14)" }}
      className="fixed inset-0 flex cursor-crosshair items-start justify-center pt-10 select-none"
    >
      <div className="pointer-events-none flex items-center gap-3 rounded-full border border-white/25 bg-slate-900/90 px-4 py-2 text-xs font-medium text-white shadow-2xl backdrop-blur-md">
        <span>Click anywhere to pick target coordinates — Esc to cancel</span>
        <span className="tabular-nums rounded-full bg-sky-500/25 px-2 py-0.5 text-[11px] font-semibold text-sky-200">
          X: {cursor.x}, Y: {cursor.y}
        </span>
      </div>
    </div>
  );
}
