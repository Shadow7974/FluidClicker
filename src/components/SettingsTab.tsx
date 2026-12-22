import {
  CheckCircle2,
  ExternalLink,
  Keyboard,
  Lock,
  Monitor,
  RefreshCw,
  RotateCcw,
  Shield,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  formatHotkey,
  keyboardEventToShortcut,
  type AppSettings,
  type FailSafeCorner,
  type PermissionStatus,
  type ThemeMode,
} from "../types";
import { HighSpeedModal } from "./HighSpeedModal";
import { InfoTip } from "./InfoTip";

interface SettingsTabProps {
  settings: AppSettings;
  permissions: PermissionStatus;
  hotkeyError: string | null;
  onUpdateSettings: (next: AppSettings) => void;
  onSetHotkey: (shortcut: string) => Promise<void>;
  onPauseHotkey: () => Promise<void>;
  onResumeHotkey: () => Promise<void>;
  onOpenAccessibilitySettings: () => void;
  onRecheckPermissions: () => void;
  onRestorePresets: () => void;
}

const CORNERS: { id: FailSafeCorner; label: string }[] = [
  { id: "top_left", label: "Top-Left" },
  { id: "top_right", label: "Top-Right" },
  { id: "bottom_left", label: "Bottom-Left" },
  { id: "bottom_right", label: "Bottom-Right" },
];

export function SettingsTab({
  settings,
  permissions,
  hotkeyError,
  onUpdateSettings,
  onSetHotkey,
  onPauseHotkey,
  onResumeHotkey,
  onOpenAccessibilitySettings,
  onRecheckPermissions,
  onRestorePresets,
}: SettingsTabProps) {
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [showHighSpeedModal, setShowHighSpeedModal] = useState(false);

  const maxCapCeiling = settings.high_speed_unlocked ? 1000 : 100;

  useEffect(() => {
    if (!recordingHotkey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        setRecordingHotkey(false);
        void onResumeHotkey();
        return;
      }
      const shortcut = keyboardEventToShortcut(e);
      if (!shortcut) return;
      setRecordingHotkey(false);
      void onSetHotkey(shortcut);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingHotkey, onSetHotkey, onResumeHotkey]);

  const toggleRecordingHotkey = () => {
    if (recordingHotkey) {
      setRecordingHotkey(false);
      void onResumeHotkey();
    } else {
      void onPauseHotkey();
      setRecordingHotkey(true);
    }
  };

  const handleHighSpeedToggle = () => {
    if (settings.high_speed_unlocked) {
      onUpdateSettings({
        ...settings,
        high_speed_unlocked: false,
        custom_max_cps: Math.min(settings.custom_max_cps, 100),
      });
    } else {
      setShowHighSpeedModal(true);
    }
  };

  return (
    <div className="space-y-3 pb-3">
      {/* Hotkey & Activation */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Keyboard className="h-3.5 w-3.5 text-sky-500" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Global Hotkey
          </h2>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Start / Stop Shortcut
          </span>
          <button
            type="button"
            onClick={toggleRecordingHotkey}
            className={`min-w-[140px] rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
              recordingHotkey
                ? "border-sky-500 bg-sky-500/12 text-sky-700 ring-2 ring-sky-500/25 dark:text-sky-300"
                : "border-slate-200 bg-slate-50 text-slate-900 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            }`}
          >
            {recordingHotkey
              ? "Press shortcut… (Esc)"
              : formatHotkey(settings.hotkey, permissions.platform)}
          </button>
        </div>

        {hotkeyError && (
          <p className="mt-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-700 dark:text-rose-300">
            {hotkeyError}
          </p>
        )}

        <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Activation Mode
            </span>
            <InfoTip text="Toggle starts/stops on each press. Hold clicks only while you keep the hotkey pressed." />
          </div>
          <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {(["toggle", "hold"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, hotkey_mode: mode })
                }
                className={`rounded-md px-3 py-1 text-[11px] font-semibold capitalize transition-colors ${
                  settings.hotkey_mode === mode
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Safety & Speed Limits */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Shield className="h-3.5 w-3.5 text-sky-500" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Safety &amp; Speed Cap
          </h2>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
              Corner Fail-Safe
            </span>
            <InfoTip text="Emergency stop: slam your cursor into the selected screen corner to stop clicking immediately." />
          </div>
          <ToggleSwitch
            checked={settings.fail_safe_enabled}
            label="Toggle corner fail-safe"
            onChange={(val) =>
              onUpdateSettings({ ...settings, fail_safe_enabled: val })
            }
          />
        </div>

        {settings.fail_safe_enabled && (
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            <div>
              <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Corner
              </span>
              <div className="grid grid-cols-2 gap-1">
                {CORNERS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ ...settings, fail_safe_corner: c.id })
                    }
                    className={`rounded-md border px-1.5 py-1 text-[10px] font-semibold transition-colors ${
                      settings.fail_safe_corner === c.id
                        ? "border-sky-500/45 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-400"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Tolerance (px)
              </span>
              <input
                type="number"
                min={1}
                max={64}
                value={settings.fail_safe_tolerance_px}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    fail_safe_tolerance_px: Math.max(
                      1,
                      Math.min(64, Math.floor(Number(e.target.value) || 4)),
                    ),
                  })
                }
                className="tabular-nums w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              />
            </label>
          </div>
        )}

        <div className="mt-3 border-t border-slate-100 pt-2.5 dark:border-slate-800">
          <div className="mb-1.5 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-200">
                Max CPS Cap
              </span>
              <InfoTip text="Default cap is 100 CPS for stability. Very high speeds (down to 1 ms) can saturate OS input queues." />
            </div>
            <span className="tabular-nums text-xs font-semibold text-sky-600 dark:text-sky-400">
              {settings.custom_max_cps} CPS
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={10}
              max={maxCapCeiling}
              step={settings.high_speed_unlocked ? 10 : 5}
              value={Math.min(settings.custom_max_cps, maxCapCeiling)}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  custom_max_cps: Number(e.target.value),
                })
              }
              className="flex-1 accent-sky-600"
            />
            <input
              type="number"
              min={10}
              max={maxCapCeiling}
              value={settings.custom_max_cps}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  custom_max_cps: Math.max(
                    10,
                    Math.min(
                      maxCapCeiling,
                      Math.floor(Number(e.target.value) || 10),
                    ),
                  ),
                })
              }
              className="tabular-nums w-16 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-right text-xs font-medium dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-xs text-slate-600 dark:text-slate-300">
              Unlock High Speed (up to 1000 CPS)
            </span>
            <ToggleSwitch
              checked={settings.high_speed_unlocked}
              label="Unlock high speed"
              tone="amber"
              onChange={handleHighSpeedToggle}
            />
          </div>
        </div>
      </section>

      {/* Appearance & Window */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Monitor className="h-3.5 w-3.5 text-sky-500" />
          <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Window &amp; Appearance
          </h2>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Theme
          </span>
          <div className="flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
            {(["system", "dark", "light"] as ThemeMode[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: t })}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition-colors ${
                  settings.theme === t
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-950 dark:text-slate-100"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2.5 flex items-center justify-between">
          <span className="text-xs text-slate-600 dark:text-slate-300">
            Always on top
          </span>
          <ToggleSwitch
            checked={settings.always_on_top}
            label="Always on top"
            onChange={(val) =>
              onUpdateSettings({ ...settings, always_on_top: val })
            }
          />
        </div>

        <div className="mt-2.5 flex items-center justify-between">
          <div>
            <span className="block text-xs text-slate-600 dark:text-slate-300">
              Minimize to tray on close
            </span>
            <span className="block text-[10px] text-slate-400 dark:text-slate-500">
              Off by default so closing the window exits cleanly.
            </span>
          </div>
          <ToggleSwitch
            checked={settings.minimize_to_tray}
            label="Minimize to tray on close"
            onChange={(val) =>
              onUpdateSettings({ ...settings, minimize_to_tray: val })
            }
          />
        </div>
      </section>

      {/* Platform & Presets */}
      <section className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs dark:border-slate-800 dark:bg-slate-900/90">
        <div className="mb-2.5 flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            <h2 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Platform &amp; Security
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
            <Lock className="h-2.5 w-2.5" />
            100% Offline
          </span>
        </div>

        {permissions.requires_accessibility && (
          <div className="mb-2.5 rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-950/60">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                  macOS Accessibility
                </span>
                <InfoTip text="Required by macOS to send synthetic clicks and read global hotkeys. Screen Recording is NOT required." />
              </div>
              {permissions.accessibility_granted ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Granted
                </span>
              ) : (
                <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  Missing
                </span>
              )}
            </div>
            {!permissions.accessibility_granted && (
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenAccessibilitySettings}
                  className="inline-flex items-center gap-1 rounded-md bg-sky-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-sky-700"
                >
                  Open Accessibility Settings
                  <ExternalLink className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={onRecheckPermissions}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="h-3 w-3" />
                  Re-check
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mb-2.5 flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-300">
          <div className="flex items-center gap-1.5">
            <span className="font-medium">Windows Admin / UIPI</span>
            <InfoTip text="If a game runs as Administrator, Windows blocks input from non-admin apps. Run both at the same privilege level if clicks don't register." />
          </div>
          <span className="text-[10px] text-slate-400">
            Backend: {permissions.platform}
          </span>
        </div>

        <p className="mb-3 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          Zero network calls, zero telemetry, zero auto-updater. Settings are
          saved locally with atomic writes to prevent corruption.
        </p>

        <button
          type="button"
          onClick={onRestorePresets}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restore Default Presets
        </button>
      </section>

      <HighSpeedModal
        open={showHighSpeedModal}
        onCancel={() => setShowHighSpeedModal(false)}
        onConfirm={() => {
          setShowHighSpeedModal(false);
          onUpdateSettings({ ...settings, high_speed_unlocked: true });
        }}
      />
    </div>
  );
}

interface ToggleSwitchProps {
  checked: boolean;
  label: string;
  tone?: "sky" | "amber";
  onChange: (next: boolean) => void;
}

function ToggleSwitch({
  checked,
  label,
  tone = "sky",
  onChange,
}: ToggleSwitchProps) {
  const activeBg = tone === "amber" ? "bg-amber-600" : "bg-sky-600";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
        checked ? activeBg : "bg-slate-300 dark:bg-slate-700"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-[18px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}
