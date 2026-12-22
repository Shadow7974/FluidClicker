import {
  AlertTriangle,
  Crosshair,
  Hand,
  Keyboard,
  MousePointer,
  Repeat,
  Timer,
  Zap,
} from "lucide-react";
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
} from "../types";
import { InfoTip } from "./InfoTip";

interface ClickerTabProps {
  config: ClickerConfig;
  settings: AppSettings;
  onChange: (next: ClickerConfig) => void;
  onPickLocation: () => void;
  onCaptureCursorNow: () => void;
}

const CPS_QUICK_CHIPS = [5, 10, 15, 25, 50, 100];

export function ClickerTab({
  config,
  settings,
  onChange,
  onPickLocation,
  onCaptureCursorNow,
}: ClickerTabProps) {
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
    <div className="space-y-3 pb-3">
      {/* 1. Speed & Timing */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Timer className="h-3.5 w-3.5 text-sky-500" />
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Speed &amp; Timing
            </h2>
            <InfoTip text="Switch between exact delay (h/m/s/ms) and target clicks per second. Both stay in sync." />
          </div>
          <div className="flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              Cap: {maxCps} CPS
              <InfoTip text="Default cap is 100 CPS for stability. Very high speeds (down to 1 ms) can saturate OS input queues." />
            </span>
          </div>
        </div>

        {holdMode ? (
          <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-400">
            Interval and jitter are paused while{" "}
            <strong className="font-semibold text-slate-700 dark:text-slate-200">
              Hold
            </strong>{" "}
            mode is active — the button/key stays continuously pressed until
            stopped.
          </p>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(["interval", "cps"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchSpeedMode(m)}
                  className={`rounded-md py-1 text-[11px] font-semibold transition-all ${
                    config.speed_mode === m
                      ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                      : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                  }`}
                >
                  {m === "interval" ? "Interval" : "CPS"}
                </button>
              ))}
            </div>

            {config.speed_mode === "interval" ? (
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    ["hours", "Hours", 99],
                    ["minutes", "Mins", 59],
                    ["seconds", "Secs", 59],
                    ["ms", "ms", 999],
                  ] as const
                ).map(([field, label, max]) => (
                  <label key={field} className="block">
                    <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {label}
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={max}
                      value={config.interval[field]}
                      onChange={(e) => updateIntervalField(field, e.target.value)}
                      className="tabular-nums w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={0.1}
                    max={maxCps}
                    step={0.5}
                    value={config.cps}
                    onChange={(e) => updateCps(parseFloat(e.target.value))}
                    className="tabular-nums w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-sm font-semibold text-slate-900 outline-none focus:border-sky-500 focus:bg-white focus:ring-2 focus:ring-sky-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    clicks/sec (≈{" "}
                    <span className="tabular-nums font-medium text-slate-700 dark:text-slate-200">
                      {cpsToIntervalMs(config.cps, maxCps)} ms
                    </span>
                    )
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {CPS_QUICK_CHIPS.filter((c) => c <= maxCps).map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => updateCps(chip)}
                      className={`tabular-nums rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        Math.abs(config.cps - chip) < 0.01
                          ? "border-sky-500/40 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                          : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(settings.high_speed_unlocked || exceedsCap) && (
              <div className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  {exceedsCap
                    ? `Target exceeds your active cap (${maxCps} CPS) and will be clamped safely at runtime.`
                    : `High Speed unlocked (up to ${maxCps} CPS / 1 ms min). Extreme rates may slow OS cursor responsiveness.`}
                </span>
              </div>
            )}

            {/* Random Jitter */}
            <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
              <div className="mb-1.5 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Zap className="h-3 w-3 text-slate-400" />
                  <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                    Random Jitter
                  </span>
                  <InfoTip text="Adds small random variation to each delay so clicks feel less robotic. Clamped to your Max CPS limit." />
                </div>
                <div className="flex rounded-md bg-slate-100 p-0.5 dark:bg-slate-800">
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
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                        config.jitter.mode === mode
                          ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                          : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {config.jitter.mode === "symmetric" && (
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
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
                    className="tabular-nums w-24 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <span>ms variation around base delay</span>
                </div>
              )}

              {config.jitter.mode === "range" && (
                <div className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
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
                    className="tabular-nums w-24 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <span>to</span>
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
                    className="tabular-nums w-24 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <span>ms</span>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* 2. Action */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          {config.action.kind === "key_press" ? (
            <Keyboard className="h-3.5 w-3.5 text-sky-500" />
          ) : config.action.kind === "mouse_hold" ? (
            <Hand className="h-3.5 w-3.5 text-sky-500" />
          ) : (
            <MousePointer className="h-3.5 w-3.5 text-sky-500" />
          )}
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Action
          </h2>
          <InfoTip text="Holds the button/key down continuously until stopped. Automatically released on stop or exit." />
        </div>

        <div className="mb-3 grid grid-cols-3 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {(
            [
              ["mouse_click", "Mouse Click"],
              ["mouse_hold", "Mouse Hold"],
              ["key_press", "Key Press"],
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
              className={`rounded-md py-1 text-[11px] font-semibold transition-all ${
                config.action.kind === kind
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {config.action.kind !== "key_press" ? (
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Button
              </span>
              <select
                value={config.action.button}
                onChange={(e) =>
                  onChange({
                    ...config,
                    action: {
                      ...config.action,
                      button: e.target.value as MouseButton,
                    },
                  })
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="middle">Middle</option>
              </select>
            </label>

            {config.action.kind === "mouse_click" ? (
              <div>
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Click Type
                </span>
                <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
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
                      className={`rounded-md py-1 text-[11px] font-semibold capitalize transition-colors ${
                        config.action.click_type === ct
                          ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {ct}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex items-end">
                <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                  Releases automatically on Stop, fail-safe, or exit.
                </p>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Key
                </span>
                <button
                  type="button"
                  onClick={() => setRecordingKey((v) => !v)}
                  className={`w-full rounded-lg border px-2.5 py-1.5 text-center text-xs font-semibold transition-all ${
                    recordingKey
                      ? "border-sky-500 bg-sky-500/12 text-sky-700 ring-2 ring-sky-500/25 dark:text-sky-300"
                      : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  }`}
                >
                  {recordingKey
                    ? "Press any key… (Esc cancel)"
                    : config.action.key_label || "Click to record"}
                </button>
              </div>

              <div>
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Key Mode
                </span>
                <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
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
                      className={`rounded-md py-1 text-[11px] font-semibold capitalize transition-colors ${
                        config.action.key_mode === km
                          ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {km}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {config.action.key_mode === "tap" && (
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    Tap Duration
                  </span>
                  <InfoTip text="How long the key stays pressed per tap. 20–40 ms helps games like Roblox reliably register input." />
                </div>
                <div className="flex items-center gap-1.5">
                  <input
                    type="number"
                    min={1}
                    max={5000}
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
                    className="tabular-nums w-20 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                  />
                  <span>ms</span>
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Target Location */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Crosshair className="h-3.5 w-3.5 text-sky-500" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Target Location
          </h2>
          <InfoTip text="Click where your cursor is, or lock to fixed X/Y coordinates. Use 'Capture in 3s' for fullscreen games." />
        </div>

        <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {(
            [
              ["cursor", "Current Cursor"],
              ["fixed", "Fixed (X, Y)"],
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
              className={`rounded-md py-1 text-[11px] font-semibold transition-all ${
                config.target.mode === mode
                  ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {config.target.mode === "fixed" && (
          <div className="mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center gap-1.5">
                <span className="w-4 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  X
                </span>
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
                  className="tabular-nums w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span className="w-4 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Y
                </span>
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
                  className="tabular-nums w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onPickLocation}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-sky-700 transition-colors hover:bg-sky-500/20 dark:text-sky-300"
              >
                <Crosshair className="h-3.5 w-3.5" />
                Pick
              </button>
              <button
                type="button"
                onClick={startCaptureCountdown}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors ${
                  countdown !== null
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-800 dark:text-amber-300"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <Timer className="h-3.5 w-3.5" />
                {countdown !== null
                  ? `Cancel (${countdown}s…)`
                  : "Capture in 3s"}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 4. Repeat & Limits */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Repeat className="h-3.5 w-3.5 text-sky-500" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Repeat &amp; Limits
          </h2>
          <InfoTip text="Run indefinitely, stop after an exact number of actions, or stop automatically when the timer ends." />
        </div>

        <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
          {(
            [
              ["infinite", "Until stopped"],
              ["count", "Repeat N"],
              ["duration", "Duration"],
            ] as const
          ).map(([mode, label]) => {
            const disabled = holdMode && mode === "count";
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                title={
                  disabled
                    ? "Repeat count is unavailable in continuous Hold mode"
                    : undefined
                }
                onClick={() =>
                  onChange({
                    ...config,
                    repeat: { ...config.repeat, mode },
                  })
                }
                className={`rounded-md py-1 text-[11px] font-semibold transition-all disabled:opacity-40 ${
                  config.repeat.mode === mode && !disabled
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {holdMode && (
          <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
            In Hold mode, click count is disabled — use Until stopped or
            Duration.
          </p>
        )}

        {!holdMode && config.repeat.mode === "count" && (
          <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span>Stop after</span>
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
              className="tabular-nums w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
            <span>actions</span>
          </div>
        )}

        {config.repeat.mode === "duration" && (
          <div className="mt-2.5 grid grid-cols-3 gap-2">
            {(
              [
                ["hours", "Hours", 99],
                ["minutes", "Mins", 59],
                ["seconds", "Secs", 59],
              ] as const
            ).map(([field, label, max]) => (
              <label key={field} className="block">
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {label}
                </span>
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
                  className="tabular-nums w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </label>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
