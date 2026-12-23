use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

use crate::config::HotkeyMode;
use crate::AppState;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum HotkeyAction {
    None,
    Toggle,
    Start,
    Stop,
}

/// Validates and parses a shortcut string using the exact parser used by
/// `tauri-plugin-global-shortcut` so malformed shortcuts are caught before
/// modifying OS registrations.
pub fn validate_shortcut(shortcut_str: &str) -> Result<Shortcut, String> {
    let trimmed = shortcut_str.trim();
    if trimmed.is_empty() {
        return Err("Hotkey cannot be empty.".to_string());
    }
    trimmed
        .parse::<Shortcut>()
        .map_err(|err| format!("Invalid shortcut '{trimmed}': {err}."))
}

/// Pure state transition helper for incoming global shortcut events.
/// Suppresses OS key-repeat events while the key is held down and respects
/// `paused` during interactive shortcut recording.
pub fn decide_hotkey_action(
    paused: &AtomicBool,
    is_down: &AtomicBool,
    mode: HotkeyMode,
    event_state: ShortcutState,
) -> HotkeyAction {
    if paused.load(Ordering::SeqCst) {
        return HotkeyAction::None;
    }

    match mode {
        HotkeyMode::Toggle => match event_state {
            ShortcutState::Pressed => {
                if !is_down.swap(true, Ordering::SeqCst) {
                    HotkeyAction::Toggle
                } else {
                    HotkeyAction::None
                }
            }
            ShortcutState::Released => {
                is_down.store(false, Ordering::SeqCst);
                HotkeyAction::None
            }
        },
        HotkeyMode::Hold => match event_state {
            ShortcutState::Pressed => {
                if !is_down.swap(true, Ordering::SeqCst) {
                    HotkeyAction::Start
                } else {
                    HotkeyAction::None
                }
            }
            ShortcutState::Released => {
                if is_down.swap(false, Ordering::SeqCst) {
                    HotkeyAction::Stop
                } else {
                    HotkeyAction::None
                }
            }
        },
    }
}

pub fn reset_hotkey_press_state(state: &AppState) {
    state.hotkey_is_down.store(false, Ordering::SeqCst);
}

fn bind_shortcut(app: &AppHandle, shortcut_str: &str) -> Result<(), String> {
    let parsed = validate_shortcut(shortcut_str)?;
    let gs = app.global_shortcut();

    gs.on_shortcut(parsed, |app_handle, _shortcut, event| {
        let state = app_handle.state::<AppState>();
        let (config, settings) = {
            let store = state.store.lock().unwrap();
            (store.draft_config.clone(), store.settings.clone())
        };

        match decide_hotkey_action(
            &state.hotkey_paused,
            &state.hotkey_is_down,
            settings.hotkey_mode,
            event.state,
        ) {
            HotkeyAction::None => {}
            HotkeyAction::Toggle => {
                if let Err(err) = state.engine.toggle(config, settings) {
                    let mut payload = state.engine.status();
                    payload.notice = Some(err);
                    state.emit_status_direct(app_handle, payload);
                }
            }
            HotkeyAction::Start => {
                if let Err(err) = state.engine.start(config, settings) {
                    let mut payload = state.engine.status();
                    payload.notice = Some(err);
                    state.emit_status_direct(app_handle, payload);
                }
            }
            HotkeyAction::Stop => {
                state.engine.stop("Hotkey released");
            }
        }
    })
    .map_err(|err| {
        format!(
            "Could not register shortcut '{shortcut_str}': {err}. It may be reserved by the OS or another app."
        )
    })?;

    let state = app.state::<AppState>();
    *state.registered_hotkey.lock().unwrap() = Some(shortcut_str.to_string());
    state.hotkey_is_down.store(false, Ordering::SeqCst);
    state.hotkey_paused.store(false, Ordering::SeqCst);
    Ok(())
}

fn unregister_shortcut_str(app: &AppHandle, shortcut_str: &str) {
    let gs = app.global_shortcut();
    if let Ok(parsed) = validate_shortcut(shortcut_str) {
        let _ = gs.unregister(parsed);
    } else {
        let _ = gs.unregister(shortcut_str);
    }
}

fn restore_fallback_hotkey(app: &AppHandle, fallback: &str) {
    let trimmed = fallback.trim();
    if trimmed.is_empty() || bind_shortcut(app, trimmed).is_err() {
        let state = app.state::<AppState>();
        state.hotkey_is_down.store(false, Ordering::SeqCst);
        state.hotkey_paused.store(false, Ordering::SeqCst);
    }
}

pub fn register_hotkey(app: &AppHandle, shortcut_str: &str) -> Result<(), String> {
    let trimmed = shortcut_str.trim();
    let state = app.state::<AppState>();
    let previous = state.registered_hotkey.lock().unwrap().clone();
    let fallback = previous
        .clone()
        .unwrap_or_else(|| state.store.lock().unwrap().settings.hotkey.clone());

    if let Err(err) = validate_shortcut(trimmed) {
        restore_fallback_hotkey(app, &fallback);
        return Err(err);
    }

    if let Some(ref old) = previous {
        unregister_shortcut_str(app, old);
    }
    *state.registered_hotkey.lock().unwrap() = None;

    match bind_shortcut(app, trimmed) {
        Ok(()) => Ok(()),
        Err(err) => {
            if !fallback.is_empty() && fallback != trimmed {
                restore_fallback_hotkey(app, &fallback);
            } else {
                state.hotkey_is_down.store(false, Ordering::SeqCst);
                state.hotkey_paused.store(false, Ordering::SeqCst);
            }
            Err(err)
        }
    }
}

pub fn pause_hotkey(app: &AppHandle) {
    let state = app.state::<AppState>();
    state.hotkey_paused.store(true, Ordering::SeqCst);
    state.hotkey_is_down.store(false, Ordering::SeqCst);
    let current = state.registered_hotkey.lock().unwrap().clone();
    if let Some(current) = current {
        unregister_shortcut_str(app, &current);
    }
}

pub fn resume_hotkey(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    state.hotkey_paused.store(false, Ordering::SeqCst);
    let desired = state.store.lock().unwrap().settings.hotkey.clone();
    register_hotkey(app, &desired)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri_plugin_global_shortcut::{Code, Modifiers};

    #[test]
    fn validates_common_and_explicit_modifier_shortcuts() {
        let f6 = validate_shortcut("F6").unwrap();
        assert_eq!(f6.key, Code::F6);
        assert!(f6.mods.is_empty());

        let ctrl_q = validate_shortcut("Control+Q").unwrap();
        assert_eq!(ctrl_q.key, Code::KeyQ);
        assert_eq!(ctrl_q.mods, Modifiers::CONTROL);

        let cmd_q = validate_shortcut("Command+Q").unwrap();
        assert_eq!(cmd_q.key, Code::KeyQ);
        assert_eq!(cmd_q.mods, Modifiers::SUPER);

        let super_q = validate_shortcut("Super+Q").unwrap();
        assert_eq!(super_q.key, Code::KeyQ);
        assert_eq!(super_q.mods, Modifiers::SUPER);

        let combo = validate_shortcut("Control+Shift+C").unwrap();
        assert_eq!(combo.key, Code::KeyC);
        assert_eq!(combo.mods, Modifiers::CONTROL | Modifiers::SHIFT);

        let portable = validate_shortcut("CommandOrControl+Shift+C").unwrap();
        assert_eq!(portable.key, Code::KeyC);
        #[cfg(target_os = "macos")]
        assert_eq!(portable.mods, Modifiers::SUPER | Modifiers::SHIFT);
        #[cfg(not(target_os = "macos"))]
        assert_eq!(portable.mods, Modifiers::CONTROL | Modifiers::SHIFT);
    }

    #[test]
    fn rejects_empty_and_malformed_shortcuts() {
        assert!(validate_shortcut("").is_err());
        assert!(validate_shortcut("   ").is_err());
        assert!(validate_shortcut("Control+").is_err());
        assert!(validate_shortcut("NotARealKey123").is_err());
    }

    #[test]
    fn toggle_mode_suppresses_repeat_and_respects_pause() {
        let paused = AtomicBool::new(false);
        let is_down = AtomicBool::new(false);

        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Pressed),
            HotkeyAction::Toggle
        );
        // Key-repeat while held must not re-toggle.
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Pressed),
            HotkeyAction::None
        );
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Released),
            HotkeyAction::None
        );
        assert!(!is_down.load(Ordering::SeqCst));

        // Paused suppresses all presses until unpaused.
        paused.store(true, Ordering::SeqCst);
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Pressed),
            HotkeyAction::None
        );
        paused.store(false, Ordering::SeqCst);
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Pressed),
            HotkeyAction::Toggle
        );
    }

    #[test]
    fn hold_mode_and_mode_switch_reset_state_cleanly() {
        let paused = AtomicBool::new(false);
        let is_down = AtomicBool::new(false);

        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Hold, ShortcutState::Pressed),
            HotkeyAction::Start
        );
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Hold, ShortcutState::Pressed),
            HotkeyAction::None
        );
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Hold, ShortcutState::Released),
            HotkeyAction::Stop
        );
        // Duplicate release should not emit extra stop.
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Hold, ShortcutState::Released),
            HotkeyAction::None
        );

        // Switching mode resets is_down so the very next press works immediately.
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Hold, ShortcutState::Pressed),
            HotkeyAction::Start
        );
        is_down.store(false, Ordering::SeqCst);
        assert_eq!(
            decide_hotkey_action(&paused, &is_down, HotkeyMode::Toggle, ShortcutState::Pressed),
            HotkeyAction::Toggle
        );
    }
}
