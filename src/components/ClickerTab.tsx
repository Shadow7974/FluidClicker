import { Crosshair, Plus, Save, Timer } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  cpsToIntervalMs,
  effectiveMaxCps,
  formatKeyLabel,
  intervalMsToCps,
  intervalToMs,
  isHoldAction,
  msToInterval,
  type AppSettings,
  type ClickerConfig,
  type IntervalConfig,
  type JitterMode,
  type MouseButton,
  type Profile,
} from "../types";
import { InfoTip } from "./InfoTip";

interface ClickerTabProps {
  config: ClickerConfig;
  settings: AppSettings;
  profiles: Profile[];
  activeProfileId: string | null;
  isDirty: boolean;
  onSelectProfile: (id: string) => void;
  onSaveProfile: () => void;
  onCreateProfile: (name: string) => void;
  onChange: (next: ClickerConfig) => void;
  onPickLocation: () => void;
  onCaptureCursorNow: () => void;
}

const CPS_PRESETS = [10, 15, 25, 50, 100];
const MOUSE_BUTTONS: { id: MouseButton; label: string }[] = [
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
  { id: "middle", label: "Middle" },
];

const inputClass =
  "tabular-nums rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-900 outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:bg-zinc-950";

export function ClickerTab({
  config,
  settings,
  profiles,
  activeProfileId,
  isDirty,
  onSelectProfile,
  onSaveProfile,
  onCreateProfile,
  onChange,
  onPickLocation,
  onCaptureCursorNow,
}: ClickerTabProps) {
  const [creatingProfile, setCreatingProfile] = useState(false);
  const [newProfileName, setNewProfileName] = useState("");
  const [recordingKey, setRecordingKey] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  const maxCps = effectiveMaxCps(settings);
  const holdMode = isHoldAction(config);
  const totalIntervalMs = intervalToMs(config.interval);

  useEffect(() => {
    if (!recordingKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setRecordingKey(false);
        return;
      }
      onChange({
        ...config,
        action: {
          ...config.action,
          key_code: e.code,
          key_label: formatKeyLabel(e.code),
        },
      });
      setRecordingKey(false);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingKey, config, onChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
    };
  }, []);

  const submitNewProfile = () => {
    const trimmed = newProfileName.trim();
    if (!trimmed) return;
    onCreateProfile(trimmed);
    setNewProfileName("");
    setCreatingProfile(false);
  };

  const startCaptureCountdown = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
      setCountdown(null);
      return;
    }
    setCountdown(3);
    let remaining = 3;
    timerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setCountdown(null);
        onCaptureCursorNow();
      } else {
        setCountdown(remaining);
      }
    }, 1000);
  };

  const updateIntervalField = (field: keyof IntervalConfig, raw: string) => {
    const val = Math.max(0, Math.floor(Number(raw) || 0));
    const clamped =
      field === "minutes" || field === "seconds"
        ? Math.min(59, val)
        : field === "ms"
          ? Math.min(999, val)
          : Math.min(99, val);
    const nextInterval = { ...config.interval, [field]: clamped };
    const nextMs = Math.max(1, intervalToMs(nextInterval));
    onChange({
      ...config,
      speed_mode: "interval",
      interval: nextInterval,
      cps: intervalMsToCps(nextMs),
    });
  };

  const updateCps = (raw: number) => {
    const safe = Number.isFinite(raw) ? Math.max(0.1, Math.min(10000, raw)) : 1;
    const ms = cpsToIntervalMs(safe, maxCps);
    onChange({
      ...config,
      speed_mode: "cps",
      cps: safe,
      interval: msToInterval(ms),
    });
  };

  const switchSpeedMode = (mode: "interval" | "cps") => {
    if (mode === config.speed_mode) return;
    if (mode === "cps") {
      const ms = Math.max(1, totalIntervalMs);
      onChange({
        ...config,
        speed_mode: "cps",
        cps: intervalMsToCps(ms),
      });
    } else {
      const ms = cpsToIntervalMs(config.cps, maxCps);
      onChange({
        ...config,
        speed_mode: "interval",
        interval: msToInterval(ms),
      });
    }
  };

  const exceedsCap =
    !holdMode &&
    ((config.speed_mode === "cps" && config.cps > maxCps) ||
      (config.speed_mode === "interval" &&
        totalIntervalMs < Math.ceil(1000 / maxCps)));

  return (
    <div className="space-y-2">
      {/* Inline Profile Row */}
      {creatingProfile ? (
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={newProfileName}
            onChange={(e) => setNewProfileName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitNewProfile();
              if (e.key === "Escape") {
                setCreatingProfile(false);
                setNewProfileName("");
              }
            }}
            placeholder="Profile name…"
            className="min-w-0 flex-1 rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="button"
            onClick={submitNewProfile}
            disabled={!newProfileName.trim()}
            className="rounded-md bg-blue-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            Create
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingProfile(false);
              setNewProfileName("");
            }}
            className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Profile"
            value={activeProfileId ?? ""}
            onChange={(e) => onSelectProfile(e.target.value)}
            className="min-w-0 flex-1 truncate rounded-md border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
          >
            {profiles.length === 0 && <option value="">No profiles</option>}
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
                {isDirty && p.id === activeProfileId ? " •" : ""}
              </option>
            ))}
          </select>

          {isDirty && activeProfileId && (
            <button
              type="button"
              onClick={onSaveProfile}
              title="Save profile"
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md bg-blue-600 px-2 text-[11px] font-medium text-white hover:bg-blue-700"
            >
              <Save className="h-3 w-3" />
              Save
            </button>
          )}

          <button
            type="button"
            onClick={() => setCreatingProfile(true)}
            title="New profile"
            aria-label="New profile"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 1. Speed */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
              Speed
            </span>
            <span
              className={`tabular-nums text-[10px] font-medium ${
                exceedsCap || settings.high_speed_unlocked
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-zinc-400 dark:text-zinc-500"
              }`}
            >
              max {maxCps}
            </span>
          </div>

          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(["interval", "cps"] as const).map((m) => (
              <button
                key={m}
                type="button"
                disabled={holdMode}
                onClick={() => switchSpeedMode(m)}
                className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-50 ${
                  config.speed_mode === m
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {m === "interval" ? "Interval" : "CPS"}
              </button>
            ))}
          </div>
        </div>

        <div
          className={
            holdMode ? "pointer-events-none select-none opacity-45" : ""
          }
        >
          {config.speed_mode === "interval" ? (
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ["hours", "h", 99],
                  ["minutes", "m", 59],
                  ["seconds", "s", 59],
                  ["ms", "ms", 999],
                ] as const
              ).map(([field, unit, max]) => (
                <label
                  key={field}
                  className="flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-1 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <input
                    type="number"
                    min={0}
                    max={max}
                    value={config.interval[field]}
                    onChange={(e) => updateIntervalField(field, e.target.value)}
                    className="tabular-nums min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
                  />
                  <span className="shrink-0 text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
                    {unit}
                  </span>
                </label>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.1}
                  max={maxCps}
                  step={0.5}
                  value={config.cps}
                  onChange={(e) => updateCps(parseFloat(e.target.value))}
                  className={`${inputClass} w-16`}
                />
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  CPS{" "}
                  <span className="tabular-nums text-zinc-400 dark:text-zinc-500">
                    ({cpsToIntervalMs(config.cps, maxCps)} ms)
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-1">
                {CPS_PRESETS.filter((c) => c <= maxCps).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => updateCps(preset)}
                    className={`tabular-nums rounded border px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      Math.abs(config.cps - preset) < 0.01
                        ? "border-blue-500/45 bg-blue-500/10 text-blue-700 dark:border-blue-400/40 dark:text-blue-300"
                        : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:bg-zinc-800"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          {exceedsCap && (
            <p className="mt-1.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
              Clamped to {maxCps} CPS.
            </p>
          )}

          {/* Jitter row */}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-zinc-600 dark:text-zinc-300">
                Jitter
              </span>
              <InfoTip text="Randomizes each delay within your CPS limit." />
              <div className="ml-1 flex rounded bg-zinc-100 p-0.5 dark:bg-zinc-800">
                {(
                  [
                    ["off", "Off"],
                    ["symmetric", "± ms"],
                    ["range", "Range"],
                  ] as [JitterMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...config,
                        jitter: { ...config.jitter, mode },
                      })
                    }
                    className={`rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors ${
                      config.jitter.mode === mode
                        ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                        : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {config.jitter.mode === "symmetric" && (
              <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>±</span>
                <input
                  type="number"
                  min={0}
                  max={60000}
                  value={config.jitter.plus_minus_ms}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      jitter: {
                        ...config.jitter,
                        plus_minus_ms: Math.max(
                          0,
                          Math.floor(Number(e.target.value) || 0),
                        ),
                      },
                    })
                  }
                  className={`${inputClass} w-14 py-0.5 text-[11px]`}
                />
                <span>ms</span>
              </div>
            )}

            {config.jitter.mode === "range" && (
              <div className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <input
                  type="number"
                  min={1}
                  max={3600000}
                  value={config.jitter.min_ms}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      jitter: {
                        ...config.jitter,
                        min_ms: Math.max(
                          1,
                          Math.floor(Number(e.target.value) || 1),
                        ),
                      },
                    })
                  }
                  className={`${inputClass} w-14 py-0.5 text-[11px]`}
                />
                <span>–</span>
                <input
                  type="number"
                  min={1}
                  max={3600000}
                  value={config.jitter.max_ms}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      jitter: {
                        ...config.jitter,
                        max_ms: Math.max(
                          1,
                          Math.floor(Number(e.target.value) || 1),
                        ),
                      },
                    })
                  }
                  className={`${inputClass} w-14 py-0.5 text-[11px]`}
                />
                <span>ms</span>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Action */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Action
          </span>
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(
              [
                ["mouse_click", "Click"],
                ["mouse_hold", "Hold"],
                ["key_press", "Key"],
              ] as const
            ).map(([kind, label]) => (
              <button
                key={kind}
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    action: { ...config.action, kind },
                  })
                }
                className={`rounded px-3 py-0.5 text-[11px] font-medium transition-colors ${
                  config.action.kind === kind
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {config.action.kind === "mouse_click" && (
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-1 rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
              {MOUSE_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      action: { ...config.action, button: btn.id },
                    })
                  }
                  className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                    config.action.button === btn.id
                      ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="flex shrink-0 rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
              {(["single", "double"] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      action: { ...config.action, click_type: ct },
                    })
                  }
                  className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                    config.action.click_type === ct
                      ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {ct}
                </button>
              ))}
            </div>
          </div>
        )}

        {config.action.kind === "mouse_hold" && (
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {MOUSE_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    action: { ...config.action, button: btn.id },
                  })
                }
                className={`flex-1 rounded py-1 text-[11px] font-medium transition-colors ${
                  config.action.button === btn.id
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}

        {config.action.kind === "key_press" && (
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setRecordingKey((v) => !v)}
              className={`min-w-0 flex-1 truncate rounded-md border px-2.5 py-1 text-center text-xs font-medium transition-colors ${
                recordingKey
                  ? "border-blue-500 bg-blue-500/10 text-blue-700 ring-2 ring-blue-500/20 dark:text-blue-300"
                  : "border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              }`}
            >
              {recordingKey
                ? "Press key… (Esc)"
                : config.action.key_label || "Set key"}
            </button>

            <div className="flex shrink-0 rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
              {(["tap", "hold"] as const).map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...config,
                      action: { ...config.action, key_mode: km },
                    })
                  }
                  className={`rounded px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                    config.action.key_mode === km
                      ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {km}
                </button>
              ))}
            </div>

            {config.action.key_mode === "tap" && (
              <div className="flex shrink-0 items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                <input
                  type="number"
                  min={1}
                  max={5000}
                  aria-label="Key tap duration in milliseconds"
                  value={config.action.key_tap_duration_ms}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      action: {
                        ...config.action,
                        key_tap_duration_ms: Math.max(
                          1,
                          Math.min(
                            5000,
                            Math.floor(Number(e.target.value) || 1),
                          ),
                        ),
                      },
                    })
                  }
                  className={`${inputClass} w-14 text-right`}
                />
                <span>ms</span>
                <InfoTip text="Hold time per key tap (20–40 ms works best in Roblox)." />
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Target */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Target
          </span>
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(
              [
                ["cursor", "Cursor"],
                ["fixed", "Fixed"],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onChange({
                    ...config,
                    target: { ...config.target, mode },
                  })
                }
                className={`rounded px-3 py-0.5 text-[11px] font-medium transition-colors ${
                  config.target.mode === mode
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {config.target.mode === "fixed" && (
          <div className="mt-2 flex items-center gap-1.5">
            <label className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-1 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950">
              <span className="text-[10px] font-medium text-zinc-400">X</span>
              <input
                type="number"
                value={config.target.x}
                onChange={(e) =>
                  onChange({
                    ...config,
                    target: {
                      ...config.target,
                      x: Math.round(Number(e.target.value) || 0),
                    },
                  })
                }
                className="tabular-nums min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
              />
            </label>

            <label className="flex min-w-0 flex-1 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-1 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950">
              <span className="text-[10px] font-medium text-zinc-400">Y</span>
              <input
                type="number"
                value={config.target.y}
                onChange={(e) =>
                  onChange({
                    ...config,
                    target: {
                      ...config.target,
                      y: Math.round(Number(e.target.value) || 0),
                    },
                  })
                }
                className="tabular-nums min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
              />
            </label>

            <button
              type="button"
              onClick={onPickLocation}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <Crosshair className="h-3 w-3" />
              Pick
            </button>

            <button
              type="button"
              onClick={startCaptureCountdown}
              title="Capture cursor position in 3 seconds"
              className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-[11px] font-medium transition-colors ${
                countdown !== null
                  ? "border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              <Timer className="h-3 w-3" />
              {countdown !== null ? `Cancel (${countdown}s)` : "3s"}
            </button>
          </div>
        )}
      </section>

      {/* 4. Repeat */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
            Repeat
          </span>
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(
              [
                ["infinite", "Until stopped"],
                ["count", "Count"],
                ["duration", "Timer"],
              ] as const
            ).map(([mode, label]) => {
              const disabled = holdMode && mode === "count";
              return (
                <button
                  key={mode}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...config,
                      repeat: { ...config.repeat, mode },
                    })
                  }
                  className={`rounded px-2.5 py-0.5 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                    config.repeat.mode === mode && !disabled
                      ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                      : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {!holdMode && config.repeat.mode === "count" && (
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            <input
              type="number"
              min={1}
              max={100_000_000}
              value={config.repeat.count}
              onChange={(e) =>
                onChange({
                  ...config,
                  repeat: {
                    ...config.repeat,
                    count: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                  },
                })
              }
              className={`${inputClass} w-24`}
            />
            <span>times</span>
          </div>
        )}

        {config.repeat.mode === "duration" && (
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            {(
              [
                ["hours", "h", 99],
                ["minutes", "m", 59],
                ["seconds", "s", 59],
              ] as const
            ).map(([field, unit, max]) => (
              <label
                key={field}
                className="flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950"
              >
                <input
                  type="number"
                  min={0}
                  max={max}
                  value={config.repeat.duration[field]}
                  onChange={(e) => {
                    const val = Math.max(
                      0,
                      Math.min(max, Math.floor(Number(e.target.value) || 0)),
                    );
                    onChange({
                      ...config,
                      repeat: {
                        ...config.repeat,
                        duration: { ...config.repeat.duration, [field]: val },
                      },
                    });
                  }}
                  className="tabular-nums min-w-0 flex-1 bg-transparent text-xs font-medium text-zinc-900 outline-none dark:text-zinc-100"
                />
                <span className="shrink-0 text-[10px] font-medium text-zinc-400 dark:text-zinc-500">
                  {unit}
                </span>
              </label>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
