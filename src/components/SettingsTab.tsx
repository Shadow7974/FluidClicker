import {
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  formatHotkey,
  keyboardEventToShortcut,
  type AppSettings,
  type FailSafeCorner,
  type PermissionStatus,
  type ProjectLinkTarget,
  type ThemeMode,
} from "../types";
import { HighSpeedModal } from "./HighSpeedModal";
import { InfoTip } from "./InfoTip";

interface SettingsTabProps {
  settings: AppSettings;
  permissions: PermissionStatus;
  hotkeyError: string | null;
  appVersion: string;
  onUpdateSettings: (next: AppSettings) => void;
  onSetHotkey: (shortcut: string) => Promise<void>;
  onPauseHotkey: () => Promise<void>;
  onResumeHotkey: () => Promise<void>;
  onOpenAccessibilitySettings: () => void;
  onRecheckPermissions: () => void;
  onRestorePresets: () => void;
  onOpenProjectLink: (target: ProjectLinkTarget) => void;
}

const CORNERS: { id: FailSafeCorner; label: string }[] = [
  { id: "top_left", label: "TL" },
  { id: "top_right", label: "TR" },
  { id: "bottom_left", label: "BL" },
  { id: "bottom_right", label: "BR" },
];

export function SettingsTab({
  settings,
  permissions,
  hotkeyError,
  appVersion,
  onUpdateSettings,
  onSetHotkey,
  onPauseHotkey,
  onResumeHotkey,
  onOpenAccessibilitySettings,
  onRecheckPermissions,
  onRestorePresets,
  onOpenProjectLink,
}: SettingsTabProps) {
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [showHighSpeedModal, setShowHighSpeedModal] = useState(false);
  const recordingRef = useRef(false);
  const resumeRef = useRef(onResumeHotkey);
  resumeRef.current = onResumeHotkey;

  const maxCapCeiling = settings.high_speed_unlocked ? 1000 : 100;

  // If the user leaves Settings while recording a shortcut, resume the hotkey so
  // it never stays paused in the Rust backend.
  useEffect(() => {
    return () => {
      if (recordingRef.current) {
        recordingRef.current = false;
        void resumeRef.current();
      }
    };
  }, []);

  useEffect(() => {
    if (!recordingHotkey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") {
        recordingRef.current = false;
        setRecordingHotkey(false);
        void onResumeHotkey();
        return;
      }
      const shortcut = keyboardEventToShortcut(e, permissions.platform);
      if (!shortcut) return;
      recordingRef.current = false;
      setRecordingHotkey(false);
      void onSetHotkey(shortcut);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [recordingHotkey, permissions.platform, onSetHotkey, onResumeHotkey]);

  const toggleRecordingHotkey = () => {
    if (recordingHotkey) {
      recordingRef.current = false;
      setRecordingHotkey(false);
      void onResumeHotkey();
    } else {
      recordingRef.current = true;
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
    <div className="space-y-2">
      {/* Hotkey */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Hotkey
        </h2>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-600 dark:text-zinc-300">
            Shortcut
          </span>
          <button
            type="button"
            onClick={toggleRecordingHotkey}
            className={`min-w-[128px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              recordingHotkey
                ? "border-blue-500 bg-blue-500/10 text-blue-700 ring-2 ring-blue-500/20 dark:text-blue-300"
                : "border-zinc-200 bg-zinc-50 text-zinc-900 hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            }`}
          >
            {recordingHotkey
              ? "Press shortcut… (Esc)"
              : formatHotkey(settings.hotkey, permissions.platform)}
          </button>
        </div>

        {hotkeyError && (
          <p className="mt-1.5 text-[11px] text-red-600 dark:text-red-400">
            {hotkeyError}
          </p>
        )}

        <div className="mt-2 flex items-center justify-between gap-2 border-t border-zinc-100 pt-2 dark:border-zinc-800">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Mode
            </span>
            <InfoTip text="Toggle starts/stops per press; Hold runs while held." />
          </div>
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(["toggle", "hold"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  onUpdateSettings({ ...settings, hotkey_mode: mode })
                }
                className={`rounded px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                  settings.hotkey_mode === mode
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Safety & Speed */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          Safety &amp; Speed
        </h2>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Corner fail-safe
            </span>
            <InfoTip text="Move cursor into this screen corner to stop immediately." />
          </div>
          <ToggleSwitch
            checked={settings.fail_safe_enabled}
            label="Corner fail-safe"
            onChange={(val) =>
              onUpdateSettings({ ...settings, fail_safe_enabled: val })
            }
          />
        </div>

        {settings.fail_safe_enabled && (
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
              {CORNERS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...settings, fail_safe_corner: c.id })
                  }
                  className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors ${
                    settings.fail_safe_corner === c.id
                      ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                      : "text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <label className="flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span>Tolerance</span>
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
                className="tabular-nums w-12 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-right text-xs font-medium text-zinc-900 outline-none focus:border-blue-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
              <span>px</span>
            </label>
          </div>
        )}

        <div className="mt-2.5 border-t border-zinc-100 pt-2 dark:border-zinc-800">
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Max CPS
            </span>
            <span className="tabular-nums text-xs font-medium text-zinc-900 dark:text-zinc-100">
              {settings.custom_max_cps}
            </span>
          </div>
          <div className="flex items-center gap-2">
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
              className="flex-1 accent-blue-600"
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
              className="tabular-nums w-14 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 text-right text-xs font-medium dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div className="mt-2 flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Unlock high speed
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

      {/* App */}
      <section className="rounded-lg border border-zinc-200 bg-white p-2.5 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="mb-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
          App
        </h2>

        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-300">
            Theme
          </span>
          <div className="flex rounded-md bg-zinc-100 p-0.5 dark:bg-zinc-800">
            {(["system", "dark", "light"] as ThemeMode[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onUpdateSettings({ ...settings, theme: t })}
                className={`rounded px-2.5 py-0.5 text-[11px] font-medium capitalize transition-colors ${
                  settings.theme === t
                    ? "bg-white text-zinc-900 shadow-2xs dark:bg-zinc-950 dark:text-zinc-100"
                    : "text-zinc-500 dark:text-zinc-400"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-300">
            Minimize to tray on close
          </span>
          <ToggleSwitch
            checked={settings.minimize_to_tray}
            label="Minimize to tray on close"
            onChange={(val) =>
              onUpdateSettings({ ...settings, minimize_to_tray: val })
            }
          />
        </div>

        <div className="mt-2 flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-300">
            Fluid header effect
          </span>
          <ToggleSwitch
            checked={settings.fluid_effect_enabled}
            label="Fluid header effect"
            onChange={(val) =>
              onUpdateSettings({ ...settings, fluid_effect_enabled: val })
            }
          />
        </div>

        {permissions.requires_accessibility && (
          <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-zinc-600 dark:text-zinc-300">
                macOS Accessibility
              </span>
              <InfoTip text="Required by macOS for synthetic input and global hotkeys." />
            </div>
            {permissions.accessibility_granted ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Granted
              </span>
            ) : (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenAccessibilitySettings}
                  className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-blue-700"
                >
                  Open Settings
                  <ExternalLink className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={onRecheckPermissions}
                  aria-label="Re-check permissions"
                  className="inline-flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Windows UIPI
            </span>
            <InfoTip text="Run at the same privilege level as elevated games." />
          </div>
          <button
            type="button"
            onClick={onRestorePresets}
            className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="h-3 w-3" />
            Restore default presets
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-zinc-100 pt-2 dark:border-zinc-800">
          <div className="flex items-baseline gap-1.5">
            <span className="text-xs text-zinc-600 dark:text-zinc-300">
              Version
            </span>
            <span className="tabular-nums text-[11px] text-zinc-500 dark:text-zinc-400">
              {appVersion ? `v${appVersion}` : "—"}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenProjectLink("repo")}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              GitHub
              <ExternalLink className="h-2.5 w-2.5 opacity-70" />
            </button>
            <button
              type="button"
              onClick={() => onOpenProjectLink("releases")}
              title="Check for updates on GitHub Releases"
              className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[11px] font-medium text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
            >
              Releases
              <ExternalLink className="h-2.5 w-2.5 opacity-70" />
            </button>
          </div>
        </div>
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
  tone?: "blue" | "amber";
  onChange: (next: boolean) => void;
}

function ToggleSwitch({
  checked,
  label,
  tone = "blue",
  onChange,
}: ToggleSwitchProps) {
  const activeBg = tone === "amber" ? "bg-amber-600" : "bg-blue-600";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
        checked ? activeBg : "bg-zinc-300 dark:bg-zinc-700"
      }`}
    >
      <span
        className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
          checked ? "translate-x-[15px]" : "translate-x-[2px]"
        }`}
      />
    </button>
  );
}
