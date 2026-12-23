export type SpeedMode = "interval" | "cps";

export interface IntervalConfig {
  hours: number;
  minutes: number;
  seconds: number;
  ms: number;
}

export type JitterMode = "off" | "symmetric" | "range";

export interface JitterConfig {
  mode: JitterMode;
  plus_minus_ms: number;
  min_ms: number;
  max_ms: number;
}

export type ActionKind = "mouse_click" | "mouse_hold" | "key_press";
export type MouseButton = "left" | "right" | "middle";
export type ClickType = "single" | "double";
export type KeyMode = "tap" | "hold";

export interface ActionConfig {
  kind: ActionKind;
  button: MouseButton;
  click_type: ClickType;
  key_code: string;
  key_label: string;
  key_mode: KeyMode;
  key_tap_duration_ms: number;
}

export type TargetMode = "cursor" | "fixed";

export interface TargetConfig {
  mode: TargetMode;
  x: number;
  y: number;
}

export type RepeatMode = "infinite" | "count" | "duration";

export interface DurationConfig {
  hours: number;
  minutes: number;
  seconds: number;
}

export interface RepeatConfig {
  mode: RepeatMode;
  count: number;
  duration: DurationConfig;
}

export interface ClickerConfig {
  speed_mode: SpeedMode;
  cps: number;
  interval: IntervalConfig;
  jitter: JitterConfig;
  action: ActionConfig;
  target: TargetConfig;
  repeat: RepeatConfig;
}

export type ThemeMode = "system" | "dark" | "light";
export type HotkeyMode = "toggle" | "hold";
export type FailSafeCorner =
  | "top_left"
  | "top_right"
  | "bottom_left"
  | "bottom_right";

export interface AppSettings {
  theme: ThemeMode;
  always_on_top: boolean;
  minimize_to_tray: boolean;
  hotkey: string;
  hotkey_mode: HotkeyMode;
  fail_safe_enabled: boolean;
  fail_safe_corner: FailSafeCorner;
  fail_safe_tolerance_px: number;
  custom_max_cps: number;
  high_speed_unlocked: boolean;
  fluid_effect_enabled: boolean;
}

export interface Profile {
  id: string;
  name: string;
  created_at: string;
  updated_at: string;
  config: ClickerConfig;
}

export interface AppStore {
  schema_version: number;
  last_active_profile_id: string | null;
  draft_config: ClickerConfig;
  settings: AppSettings;
  profiles: Profile[];
}

export type EngineState = "idle" | "running" | "holding";

export interface EngineStatusPayload {
  state: EngineState;
  clicks: number;
  elapsed_ms: number;
  actual_cps: number;
  notice: string | null;
  last_stop_reason: string | null;
}

export interface PermissionStatus {
  platform: string;
  accessibility_granted: boolean;
  requires_accessibility: boolean;
  notes: string | null;
}

export type ProjectLinkTarget = "repo" | "releases";

export interface BootstrapState {
  store: AppStore;
  status: EngineStatusPayload;
  permissions: PermissionStatus;
  hotkey_error: string | null;
  window_visible: boolean;
  app_version: string;
}

export interface WindowShakePayload {
  direction: number;
  intensity: number;
}

export interface WindowVisibilityPayload {
  visible: boolean;
}

export interface ImportReport {
  imported_count: number;
  renamed: [string, string][];
  imported_ids: string[];
}

export interface ImportResult {
  store: AppStore;
  report: ImportReport;
}

export interface CursorPoint {
  x: number;
  y: number;
}

export function isHoldAction(config: ClickerConfig): boolean {
  return (
    config.action.kind === "mouse_hold" ||
    (config.action.kind === "key_press" && config.action.key_mode === "hold")
  );
}

export function intervalToMs(interval: IntervalConfig): number {
  return (
    Math.max(0, Math.floor(interval.hours)) * 3_600_000 +
    Math.max(0, Math.floor(interval.minutes)) * 60_000 +
    Math.max(0, Math.floor(interval.seconds)) * 1_000 +
    Math.max(0, Math.floor(interval.ms))
  );
}

export function msToInterval(totalMs: number): IntervalConfig {
  const safe = Math.max(0, Math.round(totalMs));
  const hours = Math.floor(safe / 3_600_000);
  const rem1 = safe % 3_600_000;
  const minutes = Math.floor(rem1 / 60_000);
  const rem2 = rem1 % 60_000;
  const seconds = Math.floor(rem2 / 1_000);
  const ms = rem2 % 1_000;
  return { hours, minutes, seconds, ms };
}

export function intervalMsToCps(totalMs: number): number {
  if (totalMs <= 0) return 1000;
  const raw = 1000 / totalMs;
  if (raw >= 1) return Math.round(raw * 100) / 100;
  return Math.round(raw * 10000) / 10000;
}

export function cpsToIntervalMs(cps: number, maxCps: number): number {
  if (!Number.isFinite(cps) || cps <= 0) return 1000;
  const clamped = Math.min(cps, Math.max(1, maxCps));
  return Math.max(1, Math.round(1000 / clamped));
}

export function effectiveMaxCps(settings: AppSettings): number {
  const ceiling = settings.high_speed_unlocked ? 1000 : 100;
  return Math.max(10, Math.min(ceiling, Math.round(settings.custom_max_cps)));
}

export function formatHotkey(shortcut: string, platform: string): string {
  const isMac = platform === "macos";
  const parts = shortcut.split("+").filter(Boolean);
  if (isMac) {
    return parts
      .map((part) => {
        switch (part) {
          case "CommandOrControl":
          case "Command":
          case "Super":
          case "Meta":
          case "Cmd":
            return "⌘";
          case "Control":
          case "Ctrl":
            return "⌃";
          case "Shift":
            return "⇧";
          case "Alt":
          case "Option":
            return "⌥";
          default:
            return prettyKeyToken(part);
        }
      })
      .join("");
  }
  return parts
    .map((part) => {
      switch (part) {
        case "CommandOrControl":
        case "Control":
        case "Ctrl":
          return "Ctrl";
        case "Command":
        case "Super":
        case "Meta":
        case "Cmd":
          return "Win";
        default:
          return prettyKeyToken(part);
      }
    })
    .join("+");
}

function prettyKeyToken(token: string): string {
  if (token.startsWith("Key") && token.length === 4) return token.slice(3);
  if (token.startsWith("Digit") && token.length === 6) return token.slice(5);
  return token;
}

export function formatKeyLabel(code: string): string {
  if (code.startsWith("Key") && code.length === 4) return code.slice(3);
  if (code.startsWith("Digit") && code.length === 6) return code.slice(5);
  if (code.startsWith("Numpad")) return `Num ${code.slice(6)}`;
  if (code.startsWith("Arrow")) return code.slice(5);
  const map: Record<string, string> = {
    Space: "Space",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    Escape: "Esc",
    CapsLock: "Caps Lock",
    ShiftLeft: "Left Shift",
    ShiftRight: "Right Shift",
    ControlLeft: "Left Ctrl",
    ControlRight: "Right Ctrl",
    AltLeft: "Left Alt",
    AltRight: "Right Alt",
    MetaLeft: "Left Meta",
    MetaRight: "Right Meta",
    BracketLeft: "[",
    BracketRight: "]",
    Backslash: "\\",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backquote: "`",
    Minus: "-",
    Equal: "=",
  };
  return map[code] ?? code;
}

export function keyboardEventToShortcut(
  e: KeyboardEvent,
  platform?: string,
): string | null {
  const modifierCodes = new Set([
    "ShiftLeft",
    "ShiftRight",
    "ControlLeft",
    "ControlRight",
    "AltLeft",
    "AltRight",
    "MetaLeft",
    "MetaRight",
  ]);
  if (modifierCodes.has(e.code)) return null;

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Control");
  if (e.metaKey) mods.push(platform === "macos" ? "Command" : "Super");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  const keyToken = normalizeShortcutKey(e.code);
  if (!keyToken) return null;
  return [...mods, keyToken].join("+");
}

function normalizeShortcutKey(code: string): string | null {
  if (/^F([1-9]|1[0-2])$/.test(code)) return code;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  const allowed: Record<string, string> = {
    Space: "Space",
    Enter: "Enter",
    Tab: "Tab",
    Backspace: "Backspace",
    Delete: "Delete",
    Insert: "Insert",
    Home: "Home",
    End: "End",
    PageUp: "PageUp",
    PageDown: "PageDown",
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Minus: "-",
    Equal: "=",
    BracketLeft: "[",
    BracketRight: "]",
    Semicolon: ";",
    Quote: "'",
    Comma: ",",
    Period: ".",
    Slash: "/",
    Backslash: "\\",
    Backquote: "`",
  };
  return allowed[code] ?? null;
}

export function configsEqual(a: ClickerConfig, b: ClickerConfig): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const tenths = Math.floor((ms % 1000) / 100);
  const pad = (n: number) => n.toString().padStart(2, "0");
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}.${tenths}`;
}

export function summarizeProfileConfig(config: ClickerConfig): string {
  const action =
    config.action.kind === "mouse_click"
      ? `${capitalize(config.action.button)} ${config.action.click_type === "double" ? "Double" : "Single"}`
      : config.action.kind === "mouse_hold"
        ? `Hold ${capitalize(config.action.button)}`
        : `${config.action.key_label} ${config.action.key_mode === "hold" ? "Hold" : `Tap (${config.action.key_tap_duration_ms}ms)`}`;

  if (isHoldAction(config)) {
    return `${action} · Hold mode`;
  }

  const speed =
    config.speed_mode === "cps"
      ? `${config.cps} CPS`
      : formatIntervalShort(config.interval);

  const jitter =
    config.jitter.mode === "off"
      ? ""
      : config.jitter.mode === "symmetric"
        ? ` · ±${config.jitter.plus_minus_ms}ms`
        : ` · ${config.jitter.min_ms}–${config.jitter.max_ms}ms`;

  return `${action} · ${speed}${jitter}`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function formatIntervalShort(interval: IntervalConfig): string {
  const parts: string[] = [];
  if (interval.hours > 0) parts.push(`${interval.hours}h`);
  if (interval.minutes > 0) parts.push(`${interval.minutes}m`);
  if (interval.seconds > 0) parts.push(`${interval.seconds}s`);
  if (interval.ms > 0 || parts.length === 0) parts.push(`${interval.ms}ms`);
  return parts.join(" ");
}
