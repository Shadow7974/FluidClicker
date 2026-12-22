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

  return (
    <footer className="shrink-0 border-t border-slate-200/90 bg-white/95 px-3.5 py-2.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
      {(status.notice || (status.state === "idle" && status.last_stop_reason)) && (
        <div
          className={`mb-2 truncate rounded-md px-2.5 py-1 text-[11px] font-medium ${
            status.notice
              ? "bg-amber-500/12 text-amber-800 dark:text-amber-300"
              : "bg-slate-100 text-slate-600 dark:bg-slate-800/80 dark:text-slate-300"
          }`}
          title={status.notice ?? status.last_stop_reason ?? undefined}
        >
          {status.notice ?? status.last_stop_reason}
        </div>
      )}

      <div className="mb-2.5 grid grid-cols-3 gap-2 rounded-lg border border-slate-200/70 bg-slate-50/90 px-2.5 py-1.5 text-center dark:border-slate-800 dark:bg-slate-950/60">
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Clicks
          </div>
          <div className="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
            {status.clicks.toLocaleString()}
          </div>
        </div>
        <div className="border-x border-slate-200/80 dark:border-slate-800">
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Elapsed
          </div>
          <div className="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
            {formatElapsed(status.elapsed_ms)}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Actual CPS
          </div>
          <div className="tabular-nums text-xs font-semibold text-slate-900 dark:text-slate-100">
            {status.actual_cps.toFixed(status.actual_cps % 1 === 0 ? 0 : 1)}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={isActive ? onStop : onStart}
        className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all active:scale-[0.99] ${
          isActive
            ? "bg-rose-600 hover:bg-rose-700 focus:ring-2 focus:ring-rose-500/40"
            : "bg-sky-600 hover:bg-sky-700 focus:ring-2 focus:ring-sky-500/40"
        }`}
      >
        {isActive ? (
          <>
            <Square className="h-4 w-4 fill-current" />
            <span>
              Stop ({hotkeyLabel})
            </span>
          </>
        ) : (
          <>
            <Play className="h-4 w-4 fill-current" />
            <span>
              Start ({hotkeyLabel})
            </span>
          </>
        )}
      </button>
    </footer>
  );
}
