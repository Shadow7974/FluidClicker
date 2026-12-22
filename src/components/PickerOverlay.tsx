import { useEffect, useState } from "react";
import { api } from "../api";
import type { CursorPoint } from "../types";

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
      style={{ backgroundColor: "rgba(9, 9, 11, 0.14)" }}
      className="fixed inset-0 flex cursor-crosshair items-start justify-center pt-8 select-none"
    >
      <div className="pointer-events-none flex items-center gap-2.5 rounded-full border border-white/20 bg-zinc-900/90 px-3.5 py-1.5 text-xs font-medium text-white shadow-lg">
        <span>Click to pick · Esc to cancel</span>
        <span className="tabular-nums text-[11px] text-zinc-300">
          {cursor.x}, {cursor.y}
        </span>
      </div>
    </div>
  );
}
