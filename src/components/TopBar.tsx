import { MousePointerClick, Pin, PinOff, Settings } from "lucide-react";
import type { EngineState } from "../types";

interface TopBarProps {
  engineState: EngineState;
  alwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  onOpenSettings: () => void;
  isSettingsActive: boolean;
}

export function TopBar({
  engineState,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  onOpenSettings,
  isSettingsActive,
}: TopBarProps) {
  const badge =
    engineState === "running"
      ? {
          label: "RUNNING",
          cls: "bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300",
          dot: "bg-emerald-500 animate-pulse",
        }
      : engineState === "holding"
        ? {
            label: "HOLDING",
            cls: "bg-amber-500/15 text-amber-700 border-amber-500/30 dark:text-amber-300",
            dot: "bg-amber-500 animate-pulse",
          }
        : {
            label: "IDLE",
            cls: "bg-slate-200/70 text-slate-600 border-slate-300/70 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
            dot: "bg-slate-400 dark:bg-slate-500",
          };

  return (
    <header className="flex shrink-0 items-center justify-between border-b border-slate-200/80 bg-white/90 px-3.5 py-2.5 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-slate-900 via-sky-700 to-sky-500 text-white shadow-xs">
          <MousePointerClick className="h-4 w-4" />
        </div>
        <div className="flex items-center gap-2">
          <h1 className="text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            FluidClicker
          </h1>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wider ${badge.cls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
            {badge.label}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onToggleAlwaysOnTop}
          title={alwaysOnTop ? "Always on top: ON" : "Always on top: OFF"}
          aria-label="Toggle always on top"
          aria-pressed={alwaysOnTop}
          className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
            alwaysOnTop
              ? "border-sky-500/30 bg-sky-500/12 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          }`}
        >
          {alwaysOnTop ? (
            <Pin className="h-3.5 w-3.5" />
          ) : (
            <PinOff className="h-3.5 w-3.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Open Settings"
          aria-pressed={isSettingsActive}
          className={`inline-flex h-7 w-7 items-center justify-center rounded-md border transition-colors ${
            isSettingsActive
              ? "border-sky-500/30 bg-sky-500/12 text-sky-600 dark:text-sky-400"
              : "border-transparent text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          }`}
        >
          <Settings className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
