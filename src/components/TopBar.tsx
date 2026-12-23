import { Pin, PinOff } from "lucide-react";
import type { EngineState } from "../types";
import { FluidHeaderBg } from "./FluidHeaderBg";

export type TabId = "clicker" | "profiles" | "settings";

interface TopBarProps {
  engineState: EngineState;
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  alwaysOnTop: boolean;
  onToggleAlwaysOnTop: () => void;
  fluidEffectEnabled: boolean;
  animationsPaused: boolean;
}

const TABS: { id: TabId; label: string }[] = [
  { id: "clicker", label: "Clicker" },
  { id: "profiles", label: "Profiles" },
  { id: "settings", label: "Settings" },
];

export function TopBar({
  engineState,
  activeTab,
  onTabChange,
  alwaysOnTop,
  onToggleAlwaysOnTop,
  fluidEffectEnabled,
  animationsPaused,
}: TopBarProps) {
  const dotClass =
    engineState === "running"
      ? "bg-emerald-500 motion-safe:animate-pulse"
      : engineState === "holding"
        ? "bg-amber-500 motion-safe:animate-pulse"
        : "bg-zinc-400 dark:bg-zinc-600";

  const statusLabel =
    engineState === "running"
      ? "Running"
      : engineState === "holding"
        ? "Holding"
        : "Idle";

  return (
    <header className="relative flex h-10 shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-zinc-200 bg-white px-2.5 dark:border-zinc-800 dark:bg-zinc-900">
      <FluidHeaderBg
        enabled={fluidEffectEnabled}
        engineState={engineState}
        paused={animationsPaused}
      />

      <div
        className="relative z-10 flex shrink-0 items-center gap-1.5"
        title={statusLabel}
      >
        <span
          aria-label={`Status: ${statusLabel}`}
          className={`h-2 w-2 rounded-full ${dotClass}`}
        />
        <span className="text-xs font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
          FluidClicker
        </span>
      </div>

      <nav
        aria-label="Sections"
        className="relative z-10 flex items-center rounded-md bg-zinc-100/90 p-0.5 dark:bg-zinc-800/90"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              aria-current={active ? "page" : undefined}
              className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                active
                  ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onToggleAlwaysOnTop}
        title={alwaysOnTop ? "Always on top: On" : "Always on top: Off"}
        aria-label="Toggle always on top"
        aria-pressed={alwaysOnTop}
        className={`relative z-10 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
          alwaysOnTop
            ? "border-blue-500/35 bg-blue-500/12 text-blue-600 dark:border-blue-400/35 dark:text-blue-400"
            : "border-transparent text-zinc-500 hover:bg-zinc-100/80 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200"
        }`}
      >
        {alwaysOnTop ? (
          <Pin className="h-3.5 w-3.5" />
        ) : (
          <PinOff className="h-3.5 w-3.5" />
        )}
      </button>
    </header>
  );
}
