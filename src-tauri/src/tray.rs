use std::sync::Mutex;

use tauri::image::Image;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton as TrayMouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

use crate::engine::EngineState;
use crate::AppState;

const TRAY_ID: &str = "fluidclicker-tray";
const IDLE_ICON_BYTES: &[u8] = include_bytes!("../icons/tray-idle.png");
const ACTIVE_ICON_BYTES: &[u8] = include_bytes!("../icons/tray-active.png");

pub struct TrayHandles {
    toggle_click_item: Mutex<MenuItem<Wry>>,
    profile_item: Mutex<MenuItem<Wry>>,
}

pub fn setup_tray(app: &AppHandle, initial_profile_name: &str) -> tauri::Result<TrayHandles> {
    let show_item = MenuItem::with_id(app, "tray_show", "Show / Hide Window", true, None::<&str>)?;
    let toggle_click_item =
        MenuItem::with_id(app, "tray_toggle", "Start Clicking", true, None::<&str>)?;
    let profile_item = MenuItem::with_id(
        app,
        "tray_profile",
        format!("Profile: {initial_profile_name}"),
        false,
        None::<&str>,
    )?;
    let sep = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "tray_quit", "Quit FluidClicker", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &toggle_click_item, &profile_item, &sep, &quit_item],
    )?;

    let icon = Image::from_bytes(IDLE_ICON_BYTES)?;

    TrayIconBuilder::with_id(TRAY_ID)
        .icon(icon)
        .tooltip("FluidClicker — Idle")
        .menu(&menu)
        .show_menu_on_left_click(cfg!(target_os = "macos"))
        .on_menu_event(|app_handle, event| match event.id.as_ref() {
            "tray_show" => toggle_main_window(app_handle),
            "tray_toggle" => {
                let state = app_handle.state::<AppState>();
                let (cfg, settings) = {
                    let s = state.store.lock().unwrap();
                    (s.draft_config.clone(), s.settings.clone())
                };
                if let Err(err) = state.engine.toggle(cfg, settings) {
                    let mut status = state.engine.status();
                    status.notice = Some(err);
                    state.emit_status_direct(app_handle, status);
                }
            }
            "tray_quit" => {
                let state = app_handle.state::<AppState>();
                state.engine.stop_and_join("Application quit");
                app_handle.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if !cfg!(target_os = "macos") {
                if let TrayIconEvent::Click {
                    button: TrayMouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                } = event
                {
                    toggle_main_window(tray.app_handle());
                }
            }
        })
        .build(app)?;

    Ok(TrayHandles {
        toggle_click_item: Mutex::new(toggle_click_item),
        profile_item: Mutex::new(profile_item),
    })
}

pub fn toggle_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let visible = win.is_visible().unwrap_or(false);
        let minimized = win.is_minimized().unwrap_or(false);
        let state = app.state::<AppState>();
        if visible && !minimized {
            let _ = win.hide();
            state.set_window_visible(app, false);
        } else {
            let _ = win.show();
            let _ = win.unminimize();
            let _ = win.set_focus();
            state.set_window_visible(app, true);
        }
    }
}

pub fn update_tray_state(app: &AppHandle, engine_state: EngineState, profile_name: &str) {
    let active = engine_state != EngineState::Idle;
    let tooltip = match engine_state {
        EngineState::Idle => "FluidClicker — Idle",
        EngineState::Running => "FluidClicker — Running",
        EngineState::Holding => "FluidClicker — Holding",
    };

    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let _ = tray.set_tooltip(Some(tooltip));
        let bytes = if active {
            ACTIVE_ICON_BYTES
        } else {
            IDLE_ICON_BYTES
        };
        if let Ok(icon) = Image::from_bytes(bytes) {
            let _ = tray.set_icon(Some(icon));
        }
    }

    if let Some(handles) = app.try_state::<TrayHandles>() {
        if let Ok(item) = handles.toggle_click_item.lock() {
            let label = if active {
                "Stop Clicking"
            } else {
                "Start Clicking"
            };
            let _ = item.set_text(label);
        }
        if let Ok(item) = handles.profile_item.lock() {
            let _ = item.set_text(format!("Profile: {profile_name}"));
        }
    }
}
