import { Play, Square } from "lucide-react";
import {
  formatElapsed,
  formatHotkey,
  type EngineStatusPayload,
} from "../types";

interface BottomBarProps {
  status: EngineStatusPayload;
  hotkey: string;
  platform: string;
  onStart: () => void;
  onStop: () => void;
}

export function BottomBar({
  status,
  hotkey,
  platform,
  onStart,
  onStop,
}: BottomBarProps) {
  const isActive = status.state !== "idle";
  const hotkeyLabel = formatHotkey(hotkey, platform);
  const note =
    status.notice ?? (status.state === "idle" ? status.last_stop_reason : null);
  const cpsText = status.actual_cps.toFixed(
    status.actual_cps % 1 === 0 ? 0 : 1,
  );

  return (
    <footer className="shrink-0 border-t border-zinc-200 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
        <span className="tabular-nums shrink-0">
          {status.clicks.toLocaleString()} clicks ·{" "}
          {formatElapsed(status.elapsed_ms)} · {cpsText} CPS
        </span>
        {note && (
          <span
            title={note}
            className={`truncate text-right ${
              status.notice
                ? "text-amber-700 dark:text-amber-400"
                : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            {note}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={isActive ? onStop : onStart}
        className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition-colors ${
          isActive
            ? "bg-red-600 hover:bg-red-700 focus:outline-none focus:ring-2 focus:ring-red-500/40"
            : "bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
        }`}
      >
        {isActive ? (
          <>
            <Square className="h-3.5 w-3.5 fill-current" />
            <span>Stop ({hotkeyLabel})</span>
          </>
        ) : (
          <>
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Start ({hotkeyLabel})</span>
          </>
        )}
      </button>
    </footer>
  );
}
