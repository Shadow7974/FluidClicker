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
    <header
      className={`relative flex shrink-0 overflow-hidden border-b bg-white transition-[height] duration-200 ease-out dark:bg-zinc-900 ${
        fluidEffectEnabled
          ? "h-[72px] items-start border-sky-300/60 dark:border-sky-800/60"
          : "h-10 items-center border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <FluidHeaderBg
        enabled={fluidEffectEnabled}
        engineState={engineState}
        paused={animationsPaused}
      />

      <div
        className={`relative z-10 flex w-full items-center justify-between gap-2 px-2.5 ${
          fluidEffectEnabled ? "h-9 pt-1" : "h-10"
        }`}
      >
        <div
          className="flex shrink-0 items-center gap-1.5"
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
          className={`flex items-center rounded-md p-0.5 ${
            fluidEffectEnabled
              ? "border border-zinc-200/70 bg-zinc-100/80 backdrop-blur-[2px] dark:border-zinc-700/60 dark:bg-zinc-800/75"
              : "bg-zinc-100 dark:bg-zinc-800"
          }`}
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
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition-colors ${
            alwaysOnTop
              ? "border-blue-500/35 bg-blue-500/12 text-blue-600 backdrop-blur-[2px] dark:border-blue-400/35 dark:text-blue-400"
              : fluidEffectEnabled
                ? "border-transparent bg-white/50 text-zinc-500 hover:bg-zinc-100/85 hover:text-zinc-800 dark:bg-zinc-900/40 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-200"
                : "border-transparent text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          }`}
        >
          {alwaysOnTop ? (
            <Pin className="h-3.5 w-3.5" />
          ) : (
            <PinOff className="h-3.5 w-3.5" />
          )}
        </button>
      </div>
    </header>
  );
}
