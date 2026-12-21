use std::sync::atomic::Ordering;

use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

use crate::config::HotkeyMode;
use crate::AppState;

pub fn register_hotkey(app: &AppHandle, shortcut_str: &str) -> Result<(), String> {
    let trimmed = shortcut_str.trim();
    if trimmed.is_empty() {
        return Err("Hotkey cannot be empty.".to_string());
    }

    let gs = app.global_shortcut();
    let previous = {
        let state = app.state::<AppState>();
        let current = state.registered_hotkey.lock().unwrap().clone();
        current
    };

    if let Some(ref old) = previous {
        let _ = gs.unregister(old.as_str());
    }

    let register_res = gs.on_shortcut(trimmed, |app_handle, _shortcut, event| {
        let state = app_handle.state::<AppState>();
        if state.hotkey_paused.load(Ordering::SeqCst) {
            return;
        }

        let (config, settings) = {
            let store = state.store.lock().unwrap();
            (store.draft_config.clone(), store.settings.clone())
        };

        match settings.hotkey_mode {
            HotkeyMode::Toggle => match event.state {
                ShortcutState::Pressed => {
                    // Suppress OS key-repeat events while the user holds the toggle hotkey.
                    if !state.hotkey_is_down.swap(true, Ordering::SeqCst) {
                        if let Err(err) = state.engine.toggle(config, settings) {
                            let mut payload = state.engine.status();
                            payload.notice = Some(err);
                            state.emit_status_direct(app_handle, payload);
                        }
                    }
                }
                ShortcutState::Released => {
                    state.hotkey_is_down.store(false, Ordering::SeqCst);
                }
            },
            HotkeyMode::Hold => match event.state {
                ShortcutState::Pressed => {
                    if !state.hotkey_is_down.swap(true, Ordering::SeqCst) {
                        if let Err(err) = state.engine.start(config, settings) {
                            let mut payload = state.engine.status();
                            payload.notice = Some(err);
                            state.emit_status_direct(app_handle, payload);
                        }
                    }
                }
                ShortcutState::Released => {
                    if state.hotkey_is_down.swap(false, Ordering::SeqCst) {
                        state.engine.stop("Hotkey released");
                    }
                }
            },
        }
    });

    match register_res {
        Ok(()) => {
            let state = app.state::<AppState>();
            *state.registered_hotkey.lock().unwrap() = Some(trimmed.to_string());
            state.hotkey_is_down.store(false, Ordering::SeqCst);
            Ok(())
        }
        Err(err) => {
            // Attempt to restore previous shortcut if new one conflicted or failed to parse.
            if let Some(old) = previous {
                if old != trimmed {
                    let _ = register_hotkey_silent(app, &old);
                }
            }
            Err(format!(
                "Could not register shortcut '{trimmed}': {err}. It may already be in use by another app."
            ))
        }
    }
}

fn register_hotkey_silent(app: &AppHandle, shortcut_str: &str) -> Result<(), String> {
    let gs = app.global_shortcut();
    let res = gs.on_shortcut(shortcut_str, |app_handle, _shortcut, event| {
        let state = app_handle.state::<AppState>();
        if state.hotkey_paused.load(Ordering::SeqCst) {
            return;
        }
        let (config, settings) = {
            let store = state.store.lock().unwrap();
            (store.draft_config.clone(), store.settings.clone())
        };
        match settings.hotkey_mode {
            HotkeyMode::Toggle => match event.state {
                ShortcutState::Pressed => {
                    if !state.hotkey_is_down.swap(true, Ordering::SeqCst) {
                        let _ = state.engine.toggle(config, settings);
                    }
                }
                ShortcutState::Released => {
                    state.hotkey_is_down.store(false, Ordering::SeqCst);
                }
            },
            HotkeyMode::Hold => match event.state {
                ShortcutState::Pressed => {
                    if !state.hotkey_is_down.swap(true, Ordering::SeqCst) {
                        let _ = state.engine.start(config, settings);
                    }
                }
                ShortcutState::Released => {
                    if state.hotkey_is_down.swap(false, Ordering::SeqCst) {
                        state.engine.stop("Hotkey released");
                    }
                }
            },
        }
    });
    if res.is_ok() {
        let state = app.state::<AppState>();
        *state.registered_hotkey.lock().unwrap() = Some(shortcut_str.to_string());
    }
    res.map_err(|e| e.to_string())
}

pub fn pause_hotkey(app: &AppHandle) {
    let state = app.state::<AppState>();
    state.hotkey_paused.store(true, Ordering::SeqCst);
    state.hotkey_is_down.store(false, Ordering::SeqCst);
    let current = state.registered_hotkey.lock().unwrap().clone();
    if let Some(current) = current {
        let _ = app.global_shortcut().unregister(current.as_str());
    }
}

pub fn resume_hotkey(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    state.hotkey_paused.store(false, Ordering::SeqCst);
    let desired = state.store.lock().unwrap().settings.hotkey.clone();
    register_hotkey(app, &desired)
}
