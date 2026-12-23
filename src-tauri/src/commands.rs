use std::fs;
use std::path::PathBuf;

use serde::{Deserialize, Serialize};
use tauri::{
    AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, PhysicalSize,
    State, WebviewUrl, WebviewWindowBuilder,
};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::config::{
    create_profile as cfg_create_profile, delete_profile as cfg_delete_profile,
    duplicate_profile as cfg_duplicate_profile, export_profiles_json, import_profiles_json,
    rename_profile as cfg_rename_profile, restore_default_presets as cfg_restore_default_presets,
    sanitize_settings, update_profile_config, validate_clicker_config, AppSettings, AppStore,
    ClickerConfig, ImportReport, Profile, TargetMode,
};
use crate::engine::EngineStatusPayload;
use crate::hotkeys;
use crate::platform::PermissionStatus;
use crate::tray;
use crate::AppState;

const PICKER_WINDOW_LABEL: &str = "picker";

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct BootstrapState {
    pub store: AppStore,
    pub status: EngineStatusPayload,
    pub permissions: PermissionStatus,
    pub hotkey_error: Option<String>,
    pub window_visible: bool,
    pub app_version: String,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct CursorPoint {
    pub x: i32,
    pub y: i32,
}

fn persist(state: &AppState, store: &AppStore) -> Result<(), String> {
    crate::config::save_store_atomic(&state.config_path, store).map_err(|e| e.to_string())
}

fn active_profile_name(store: &AppStore) -> String {
    if let Some(ref id) = store.last_active_profile_id {
        if let Some(p) = store.profiles.iter().find(|p| &p.id == id) {
            return p.name.clone();
        }
    }
    "Custom".to_string()
}

fn refresh_tray(app: &AppHandle, state: &AppState) {
    let profile_name = active_profile_name(&state.store.lock().unwrap());
    let engine_state = state.engine.status().state;
    tray::update_tray_state(app, engine_state, &profile_name);
}

#[tauri::command]
pub fn get_bootstrap_state(state: State<'_, AppState>) -> BootstrapState {
    let store = state.store.lock().unwrap().clone();
    let status = state.engine.status();
    let permissions = state.backend.permission_status();
    let hotkey_error = state.last_hotkey_error.lock().unwrap().clone();
    let window_visible = state
        .window_visible
        .load(std::sync::atomic::Ordering::SeqCst);
    BootstrapState {
        store,
        status,
        permissions,
        hotkey_error,
        window_visible,
        app_version: env!("CARGO_PKG_VERSION").to_string(),
    }
}

#[tauri::command]
pub fn update_draft_config(
    state: State<'_, AppState>,
    config: ClickerConfig,
) -> Result<AppStore, String> {
    validate_clicker_config(&config).map_err(|e| e.to_string())?;
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        store.draft_config = config;
        store.clone()
    };
    persist(&state, &snapshot)?;
    Ok(snapshot)
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    mut settings: AppSettings,
) -> Result<AppStore, String> {
    sanitize_settings(&mut settings);
    let always_on_top = settings.always_on_top;

    let (snapshot, mode_changed, fluid_disabled) = {
        let mut store = state.store.lock().unwrap();
        let mode_changed = store.settings.hotkey_mode != settings.hotkey_mode;
        let fluid_disabled =
            store.settings.fluid_effect_enabled && !settings.fluid_effect_enabled;
        settings.hotkey = store.settings.hotkey.clone();
        store.settings = settings;
        (store.clone(), mode_changed, fluid_disabled)
    };
    if mode_changed {
        hotkeys::reset_hotkey_press_state(&state);
    }
    if fluid_disabled {
        state.shake_detector.lock().unwrap().reset();
    }
    persist(&state, &snapshot)?;

    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(always_on_top);
    }

    Ok(snapshot)
}

#[tauri::command]
pub fn set_hotkey(
    app: AppHandle,
    state: State<'_, AppState>,
    shortcut: String,
) -> Result<AppStore, String> {
    let trimmed = shortcut.trim().to_string();
    hotkeys::register_hotkey(&app, &trimmed).map_err(|err| {
        *state.last_hotkey_error.lock().unwrap() = Some(err.clone());
        err
    })?;

    *state.last_hotkey_error.lock().unwrap() = None;
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        store.settings.hotkey = trimmed;
        store.clone()
    };
    persist(&state, &snapshot)?;
    Ok(snapshot)
}

#[tauri::command]
pub fn pause_hotkey(app: AppHandle) {
    hotkeys::pause_hotkey(&app);
}

#[tauri::command]
pub fn resume_hotkey(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    let res = hotkeys::resume_hotkey(&app);
    match &res {
        Ok(()) => *state.last_hotkey_error.lock().unwrap() = None,
        Err(err) => *state.last_hotkey_error.lock().unwrap() = Some(err.clone()),
    }
    res
}

#[tauri::command]
pub fn select_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        let cfg = store
            .profiles
            .iter()
            .find(|p| p.id == profile_id)
            .map(|p| p.config.clone())
            .ok_or_else(|| format!("Profile not found: {profile_id}"))?;
        store.last_active_profile_id = Some(profile_id);
        store.draft_config = cfg;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn create_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    name: String,
    config: ClickerConfig,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        cfg_create_profile(&mut store, &name, config).map_err(|e| e.to_string())?;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn save_active_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
    config: ClickerConfig,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        update_profile_config(&mut store, &profile_id, config).map_err(|e| e.to_string())?;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn rename_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
    new_name: String,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        cfg_rename_profile(&mut store, &profile_id, &new_name).map_err(|e| e.to_string())?;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn duplicate_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        cfg_duplicate_profile(&mut store, &profile_id).map_err(|e| e.to_string())?;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn delete_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        cfg_delete_profile(&mut store, &profile_id).map_err(|e| e.to_string())?;
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

#[tauri::command]
pub fn restore_default_presets(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<AppStore, String> {
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        cfg_restore_default_presets(&mut store);
        store.clone()
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(snapshot)
}

fn file_path_to_pathbuf(fp: FilePath) -> Result<PathBuf, String> {
    fp.into_path()
        .map_err(|e| format!("Selected path is not a local filesystem path: {e}"))
}

#[tauri::command]
pub async fn export_profiles_dialog(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: Option<String>,
) -> Result<bool, String> {
    let (profiles_to_export, default_name): (Vec<Profile>, String) = {
        let store = state.store.lock().unwrap();
        if let Some(id) = profile_id {
            let p = store
                .profiles
                .iter()
                .find(|p| p.id == id)
                .cloned()
                .ok_or_else(|| format!("Profile not found: {id}"))?;
            let slug = p
                .name
                .to_lowercase()
                .chars()
                .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
                .collect::<String>()
                .trim_matches('-')
                .to_string();
            let fname = if slug.is_empty() {
                "fluidclicker-profile.json".to_string()
            } else {
                format!("{slug}.fluidclicker.json")
            };
            (vec![p], fname)
        } else {
            (
                store.profiles.clone(),
                "fluidclicker-profiles.json".to_string(),
            )
        }
    };

    let json = export_profiles_json(&profiles_to_export).map_err(|e| e.to_string())?;

    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("FluidClicker JSON", &["json"])
        .set_file_name(&default_name)
        .save_file(move |picked| {
            let _ = tx.send(picked);
        });

    let Some(fp) = rx.await.map_err(|_| "Export dialog closed unexpectedly.")? else {
        return Ok(false);
    };
    let path = file_path_to_pathbuf(fp)?;
    fs::write(&path, json).map_err(|e| format!("Failed to write export file: {e}"))?;
    Ok(true)
}

#[derive(Serialize, Clone, Debug)]
pub struct ImportResult {
    pub store: AppStore,
    pub report: ImportReport,
}

#[tauri::command]
pub async fn import_profiles_dialog(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ImportResult>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .add_filter("FluidClicker JSON", &["json"])
        .pick_file(move |picked| {
            let _ = tx.send(picked);
        });

    let Some(fp) = rx.await.map_err(|_| "Import dialog closed unexpectedly.")? else {
        return Ok(None);
    };
    let path = file_path_to_pathbuf(fp)?;
    let raw = fs::read_to_string(&path).map_err(|e| format!("Failed to read file: {e}"))?;

    let (snapshot, report) = {
        let mut store = state.store.lock().unwrap();
        let report = import_profiles_json(&mut store, &raw).map_err(|e| e.to_string())?;
        (store.clone(), report)
    };
    persist(&state, &snapshot)?;
    refresh_tray(&app, &state);
    Ok(Some(ImportResult {
        store: snapshot,
        report,
    }))
}

#[tauri::command]
pub fn start_clicking(state: State<'_, AppState>) -> Result<(), String> {
    let (cfg, settings) = {
        let s = state.store.lock().unwrap();
        (s.draft_config.clone(), s.settings.clone())
    };
    state.engine.start(cfg, settings)
}

#[tauri::command]
pub fn stop_clicking(state: State<'_, AppState>) {
    state.engine.stop("Stopped by user");
}

#[tauri::command]
pub fn toggle_clicking(state: State<'_, AppState>) -> Result<bool, String> {
    let (cfg, settings) = {
        let s = state.store.lock().unwrap();
        (s.draft_config.clone(), s.settings.clone())
    };
    state.engine.toggle(cfg, settings)
}

#[tauri::command]
pub fn get_engine_status(state: State<'_, AppState>) -> EngineStatusPayload {
    state.engine.status()
}

#[tauri::command]
pub fn get_cursor_position(state: State<'_, AppState>) -> Result<CursorPoint, String> {
    let (x, y) = state.backend.cursor_position().map_err(|e| e.to_string())?;
    Ok(CursorPoint { x, y })
}

#[tauri::command]
pub fn capture_cursor_position(state: State<'_, AppState>) -> Result<AppStore, String> {
    let (x, y) = state.backend.cursor_position().map_err(|e| e.to_string())?;
    let snapshot = {
        let mut store = state.store.lock().unwrap();
        store.draft_config.target.mode = TargetMode::Fixed;
        store.draft_config.target.x = x;
        store.draft_config.target.y = y;
        store.clone()
    };
    persist(&state, &snapshot)?;
    Ok(snapshot)
}

#[tauri::command]
pub fn open_coordinate_picker(app: AppHandle, state: State<'_, AppState>) -> Result<(), String> {
    state.engine.stop("Coordinate picker opened");

    if let Some(existing) = app.get_webview_window(PICKER_WINDOW_LABEL) {
        let _ = existing.show();
        let _ = existing.set_focus();
        return Ok(());
    }

    let bounds = state
        .backend
        .virtual_screen_bounds()
        .map_err(|e| e.to_string())?;

    let builder = WebviewWindowBuilder::new(
        &app,
        PICKER_WINDOW_LABEL,
        WebviewUrl::App("index.html?mode=picker".into()),
    )
    .title("Pick Target Coordinates")
    .transparent(true)
    .decorations(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .shadow(false)
    .focused(true);

    let win = builder.build().map_err(|e| format!("Failed to open picker overlay: {e}"))?;

    if state.backend.uses_physical_overlay_coords() {
        let _ = win.set_position(PhysicalPosition::new(bounds.x, bounds.y));
        let _ = win.set_size(PhysicalSize::new(
            bounds.width.max(100) as u32,
            bounds.height.max(100) as u32,
        ));
    } else {
        let _ = win.set_position(LogicalPosition::new(bounds.x as f64, bounds.y as f64));
        let _ = win.set_size(LogicalSize::new(
            bounds.width.max(100) as f64,
            bounds.height.max(100) as f64,
        ));
    }

    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
pub fn confirm_picked_location(app: AppHandle, state: State<'_, AppState>) -> Result<CursorPoint, String> {
    let (x, y) = state.backend.cursor_position().map_err(|e| e.to_string())?;

    if let Some(picker) = app.get_webview_window(PICKER_WINDOW_LABEL) {
        let _ = picker.close();
    }

    let snapshot = {
        let mut store = state.store.lock().unwrap();
        store.draft_config.target.mode = TargetMode::Fixed;
        store.draft_config.target.x = x;
        store.draft_config.target.y = y;
        store.clone()
    };
    persist(&state, &snapshot)?;

    let pt = CursorPoint { x, y };
    let _ = app.emit("picker-result", pt.clone());

    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
        state.set_window_visible(&app, true);
    }

    Ok(pt)
}

#[tauri::command]
pub fn cancel_coordinate_picker(app: AppHandle, state: State<'_, AppState>) {
    if let Some(picker) = app.get_webview_window(PICKER_WINDOW_LABEL) {
        let _ = picker.close();
    }
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
        state.set_window_visible(&app, true);
    }
}

#[tauri::command]
pub fn check_permissions(state: State<'_, AppState>) -> PermissionStatus {
    state.backend.permission_status()
}

#[tauri::command]
pub fn open_accessibility_settings(state: State<'_, AppState>) -> Result<(), String> {
    state
        .backend
        .open_accessibility_settings()
        .map_err(|e| e.to_string())
}

const PROJECT_REPO_URL: &str = "https://github.com/Shadow7974/FluidClicker";
const PROJECT_RELEASES_URL: &str = "https://github.com/Shadow7974/FluidClicker/releases";

/// Strictly resolves an allowlisted project link target to its hardcoded URL.
/// Arbitrary URLs supplied by the frontend are never accepted.
pub fn resolve_project_link(target: &str) -> Result<&'static str, String> {
    match target {
        "repo" => Ok(PROJECT_REPO_URL),
        "releases" => Ok(PROJECT_RELEASES_URL),
        _ => Err(format!("Unknown project link target: '{target}'")),
    }
}

fn open_external_url(url: &str) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("rundll32")
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Failed to open browser: {e}"))
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Failed to open browser: {e}"))
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Failed to open browser: {e}"))
    }
}

#[tauri::command]
pub fn open_project_link(target: String) -> Result<(), String> {
    let url = resolve_project_link(&target)?;
    open_external_url(url)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn resolve_project_link_allows_only_known_targets() {
        assert_eq!(
            resolve_project_link("repo").unwrap(),
            "https://github.com/Shadow7974/FluidClicker"
        );
        assert_eq!(
            resolve_project_link("releases").unwrap(),
            "https://github.com/Shadow7974/FluidClicker/releases"
        );

        for invalid in [
            "",
            "Repo",
            "RELEASES",
            "repo ",
            " releases",
            "issues",
            "https://github.com/Shadow7974/FluidClicker",
            "https://example.com",
            "file:///etc/passwd",
            "javascript:alert(1)",
        ] {
            assert!(
                resolve_project_link(invalid).is_err(),
                "expected '{invalid}' to be rejected"
            );
        }
    }
}
