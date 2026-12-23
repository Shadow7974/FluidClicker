import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import type {
  AppSettings,
  AppStore,
  BootstrapState,
  ClickerConfig,
  CursorPoint,
  EngineStatusPayload,
  ImportResult,
  PermissionStatus,
  ProjectLinkTarget,
  WindowShakePayload,
  WindowVisibilityPayload,
} from "./types";

export const api = {
  getBootstrapState: () => invoke<BootstrapState>("get_bootstrap_state"),
  updateDraftConfig: (config: ClickerConfig) =>
    invoke<AppStore>("update_draft_config", { config }),
  updateSettings: (settings: AppSettings) =>
    invoke<AppStore>("update_settings", { settings }),
  setHotkey: (shortcut: string) =>
    invoke<AppStore>("set_hotkey", { shortcut }),
  pauseHotkey: () => invoke<void>("pause_hotkey"),
  resumeHotkey: () => invoke<void>("resume_hotkey"),

  selectProfile: (profileId: string) =>
    invoke<AppStore>("select_profile", { profileId }),
  createProfile: (name: string, config: ClickerConfig) =>
    invoke<AppStore>("create_profile", { name, config }),
  saveActiveProfile: (profileId: string, config: ClickerConfig) =>
    invoke<AppStore>("save_active_profile", { profileId, config }),
  renameProfile: (profileId: string, newName: string) =>
    invoke<AppStore>("rename_profile", { profileId, newName }),
  duplicateProfile: (profileId: string) =>
    invoke<AppStore>("duplicate_profile", { profileId }),
  deleteProfile: (profileId: string) =>
    invoke<AppStore>("delete_profile", { profileId }),
  restoreDefaultPresets: () => invoke<AppStore>("restore_default_presets"),
  exportProfilesDialog: (profileId: string | null) =>
    invoke<boolean>("export_profiles_dialog", { profileId }),
  importProfilesDialog: () =>
    invoke<ImportResult | null>("import_profiles_dialog"),

  startClicking: () => invoke<void>("start_clicking"),
  stopClicking: () => invoke<void>("stop_clicking"),
  toggleClicking: () => invoke<boolean>("toggle_clicking"),
  getEngineStatus: () => invoke<EngineStatusPayload>("get_engine_status"),

  getCursorPosition: () => invoke<CursorPoint>("get_cursor_position"),
  captureCursorPosition: () => invoke<AppStore>("capture_cursor_position"),
  openCoordinatePicker: () => invoke<void>("open_coordinate_picker"),
  confirmPickedLocation: () => invoke<CursorPoint>("confirm_picked_location"),
  cancelCoordinatePicker: () => invoke<void>("cancel_coordinate_picker"),

  checkPermissions: () => invoke<PermissionStatus>("check_permissions"),
  openAccessibilitySettings: () => invoke<void>("open_accessibility_settings"),
  openProjectLink: (target: ProjectLinkTarget) =>
    invoke<void>("open_project_link", { target }),

  onEngineStatus: (
    cb: (payload: EngineStatusPayload) => void,
  ): Promise<UnlistenFn> =>
    listen<EngineStatusPayload>("engine-status", (event) => cb(event.payload)),

  onPickerResult: (cb: (point: CursorPoint) => void): Promise<UnlistenFn> =>
    listen<CursorPoint>("picker-result", (event) => cb(event.payload)),

  onWindowShake: (
    cb: (payload: WindowShakePayload) => void,
  ): Promise<UnlistenFn> =>
    listen<WindowShakePayload>("window-shake", (event) => cb(event.payload)),

  onWindowVisibility: (
    cb: (payload: WindowVisibilityPayload) => void,
  ): Promise<UnlistenFn> =>
    listen<WindowVisibilityPayload>("window-visibility", (event) =>
      cb(event.payload),
    ),
};
