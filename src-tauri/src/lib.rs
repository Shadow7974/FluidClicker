pub mod commands;
pub mod config;
pub mod engine;
pub mod hotkeys;
pub mod platform;
pub mod tray;

use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};

use tauri::{AppHandle, Emitter, Manager, RunEvent, WindowEvent};

use crate::config::{load_store_from_path, AppStore};
use crate::engine::{ClickerEngine, EngineStatusPayload};
use crate::platform::{create_backend, InputBackend};

pub struct AppState {
    pub config_path: PathBuf,
    pub store: Arc<Mutex<AppStore>>,
    pub backend: Arc<dyn InputBackend>,
    pub engine: Arc<ClickerEngine>,
    pub registered_hotkey: Mutex<Option<String>>,
    pub last_hotkey_error: Mutex<Option<String>>,
    pub hotkey_paused: AtomicBool,
    pub hotkey_is_down: AtomicBool,
}

impl AppState {
    pub fn emit_status_direct(&self, app: &AppHandle, payload: EngineStatusPayload) {
        let _ = app.emit("engine-status", payload.clone());
        let profile_name = {
            let s = self.store.lock().unwrap();
            s.last_active_profile_id
                .as_ref()
                .and_then(|id| s.profiles.iter().find(|p| &p.id == id))
                .map(|p| p.name.clone())
                .unwrap_or_else(|| "Custom".to_string())
        };
        tray::update_tray_state(app, payload.state, &profile_name);
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let backend = create_backend();
            backend.init_platform();

            let config_dir = app
                .path()
                .app_config_dir()
                .unwrap_or_else(|_| PathBuf::from("."));
            let config_path = config_dir.join("config.json");
            let loaded_store = load_store_from_path(&config_path);

            let initial_hotkey = loaded_store.settings.hotkey.clone();
            let initial_always_on_top = loaded_store.settings.always_on_top;
            let initial_profile_name = loaded_store
                .last_active_profile_id
                .as_ref()
                .and_then(|id| loaded_store.profiles.iter().find(|p| &p.id == id))
                .map(|p| p.name.clone())
                .unwrap_or_else(|| "Custom".to_string());

            let store = Arc::new(Mutex::new(loaded_store));
            let app_handle_for_engine = app.handle().clone();
            let store_for_engine = Arc::clone(&store);

            let engine = Arc::new(ClickerEngine::new(
                Arc::clone(&backend),
                Arc::new(move |payload| {
                    let _ = app_handle_for_engine.emit("engine-status", payload.clone());
                    let profile_name = {
                        let s = store_for_engine.lock().unwrap();
                        s.last_active_profile_id
                            .as_ref()
                            .and_then(|id| s.profiles.iter().find(|p| &p.id == id))
                            .map(|p| p.name.clone())
                            .unwrap_or_else(|| "Custom".to_string())
                    };
                    tray::update_tray_state(&app_handle_for_engine, payload.state, &profile_name);
                }),
            ));

            let app_state = AppState {
                config_path,
                store,
                backend,
                engine,
                registered_hotkey: Mutex::new(None),
                last_hotkey_error: Mutex::new(None),
                hotkey_paused: AtomicBool::new(false),
                hotkey_is_down: AtomicBool::new(false),
            };
            app.manage(app_state);

            if let Ok(tray_handles) = tray::setup_tray(app.handle(), &initial_profile_name) {
                app.manage(tray_handles);
            }

            if let Some(main_win) = app.get_webview_window("main") {
                let _ = main_win.set_always_on_top(initial_always_on_top);
            }

            if let Err(err) = hotkeys::register_hotkey(app.handle(), &initial_hotkey) {
                let state = app.state::<AppState>();
                *state.last_hotkey_error.lock().unwrap() = Some(err);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let state = window.app_handle().state::<AppState>();
                    let minimize = state.store.lock().unwrap().settings.minimize_to_tray;
                    if minimize {
                        api.prevent_close();
                        let _ = window.hide();
                    } else {
                        state.engine.stop_and_join("Window closed");
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_bootstrap_state,
            commands::update_draft_config,
            commands::update_settings,
            commands::set_hotkey,
            commands::pause_hotkey,
            commands::resume_hotkey,
            commands::select_profile,
            commands::create_profile,
            commands::save_active_profile,
            commands::rename_profile,
            commands::duplicate_profile,
            commands::delete_profile,
            commands::restore_default_presets,
            commands::export_profiles_dialog,
            commands::import_profiles_dialog,
            commands::start_clicking,
            commands::stop_clicking,
            commands::toggle_clicking,
            commands::get_engine_status,
            commands::get_cursor_position,
            commands::capture_cursor_position,
            commands::open_coordinate_picker,
            commands::confirm_picked_location,
            commands::cancel_coordinate_picker,
            commands::check_permissions,
            commands::open_accessibility_settings,
        ])
        .build(tauri::generate_context!())
        .expect("error while building FluidClicker")
        .run(|app_handle, event| match event {
            RunEvent::ExitRequested { .. } | RunEvent::Exit => {
                if let Some(state) = app_handle.try_state::<AppState>() {
                    state.engine.stop_and_join("Application exit");
                }
            }
            _ => {}
        });
}
