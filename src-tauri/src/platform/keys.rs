#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct WinKeySpec {
    pub vk: u16,
    pub extended: bool,
}

/// Maps canonical DOM `KeyboardEvent.code` strings to Win32 virtual key codes
/// and whether the hardware scan code requires `KEYEVENTF_EXTENDEDKEY`.
pub fn dom_code_to_win_vk(code: &str) -> Option<WinKeySpec> {
    let spec = match code {
        "Space" => WinKeySpec { vk: 0x20, extended: false },
        "Enter" => WinKeySpec { vk: 0x0D, extended: false },
        "NumpadEnter" => WinKeySpec { vk: 0x0D, extended: true },
        "Tab" => WinKeySpec { vk: 0x09, extended: false },
        "Backspace" => WinKeySpec { vk: 0x08, extended: false },
        "Escape" => WinKeySpec { vk: 0x1B, extended: false },
        "CapsLock" => WinKeySpec { vk: 0x14, extended: false },

        // Navigation / arrows (extended)
        "Insert" => WinKeySpec { vk: 0x2D, extended: true },
        "Delete" => WinKeySpec { vk: 0x2E, extended: true },
        "Home" => WinKeySpec { vk: 0x24, extended: true },
        "End" => WinKeySpec { vk: 0x23, extended: true },
        "PageUp" => WinKeySpec { vk: 0x21, extended: true },
        "PageDown" => WinKeySpec { vk: 0x22, extended: true },
        "ArrowLeft" => WinKeySpec { vk: 0x25, extended: true },
        "ArrowUp" => WinKeySpec { vk: 0x26, extended: true },
        "ArrowRight" => WinKeySpec { vk: 0x27, extended: true },
        "ArrowDown" => WinKeySpec { vk: 0x28, extended: true },

        // Modifiers
        "ShiftLeft" => WinKeySpec { vk: 0xA0, extended: false },
        "ShiftRight" => WinKeySpec { vk: 0xA1, extended: false },
        "ControlLeft" => WinKeySpec { vk: 0xA2, extended: false },
        "ControlRight" => WinKeySpec { vk: 0xA3, extended: true },
        "AltLeft" => WinKeySpec { vk: 0xA4, extended: false },
        "AltRight" => WinKeySpec { vk: 0xA5, extended: true },
        "MetaLeft" => WinKeySpec { vk: 0x5B, extended: true },
        "MetaRight" => WinKeySpec { vk: 0x5C, extended: true },

        // Letters
        "KeyA" => WinKeySpec { vk: 0x41, extended: false },
        "KeyB" => WinKeySpec { vk: 0x42, extended: false },
        "KeyC" => WinKeySpec { vk: 0x43, extended: false },
        "KeyD" => WinKeySpec { vk: 0x44, extended: false },
        "KeyE" => WinKeySpec { vk: 0x45, extended: false },
        "KeyF" => WinKeySpec { vk: 0x46, extended: false },
        "KeyG" => WinKeySpec { vk: 0x47, extended: false },
        "KeyH" => WinKeySpec { vk: 0x48, extended: false },
        "KeyI" => WinKeySpec { vk: 0x49, extended: false },
        "KeyJ" => WinKeySpec { vk: 0x4A, extended: false },
        "KeyK" => WinKeySpec { vk: 0x4B, extended: false },
        "KeyL" => WinKeySpec { vk: 0x4C, extended: false },
        "KeyM" => WinKeySpec { vk: 0x4D, extended: false },
        "KeyN" => WinKeySpec { vk: 0x4E, extended: false },
        "KeyO" => WinKeySpec { vk: 0x4F, extended: false },
        "KeyP" => WinKeySpec { vk: 0x50, extended: false },
        "KeyQ" => WinKeySpec { vk: 0x51, extended: false },
        "KeyR" => WinKeySpec { vk: 0x52, extended: false },
        "KeyS" => WinKeySpec { vk: 0x53, extended: false },
        "KeyT" => WinKeySpec { vk: 0x54, extended: false },
        "KeyU" => WinKeySpec { vk: 0x55, extended: false },
        "KeyV" => WinKeySpec { vk: 0x56, extended: false },
        "KeyW" => WinKeySpec { vk: 0x57, extended: false },
        "KeyX" => WinKeySpec { vk: 0x58, extended: false },
        "KeyY" => WinKeySpec { vk: 0x59, extended: false },
        "KeyZ" => WinKeySpec { vk: 0x5A, extended: false },

        // Top row digits
        "Digit0" => WinKeySpec { vk: 0x30, extended: false },
        "Digit1" => WinKeySpec { vk: 0x31, extended: false },
        "Digit2" => WinKeySpec { vk: 0x32, extended: false },
        "Digit3" => WinKeySpec { vk: 0x33, extended: false },
        "Digit4" => WinKeySpec { vk: 0x34, extended: false },
        "Digit5" => WinKeySpec { vk: 0x35, extended: false },
        "Digit6" => WinKeySpec { vk: 0x36, extended: false },
        "Digit7" => WinKeySpec { vk: 0x37, extended: false },
        "Digit8" => WinKeySpec { vk: 0x38, extended: false },
        "Digit9" => WinKeySpec { vk: 0x39, extended: false },

        // Function keys
        "F1" => WinKeySpec { vk: 0x70, extended: false },
        "F2" => WinKeySpec { vk: 0x71, extended: false },
        "F3" => WinKeySpec { vk: 0x72, extended: false },
        "F4" => WinKeySpec { vk: 0x73, extended: false },
        "F5" => WinKeySpec { vk: 0x74, extended: false },
        "F6" => WinKeySpec { vk: 0x75, extended: false },
        "F7" => WinKeySpec { vk: 0x76, extended: false },
        "F8" => WinKeySpec { vk: 0x77, extended: false },
        "F9" => WinKeySpec { vk: 0x78, extended: false },
        "F10" => WinKeySpec { vk: 0x79, extended: false },
        "F11" => WinKeySpec { vk: 0x7A, extended: false },
        "F12" => WinKeySpec { vk: 0x7B, extended: false },

        // Punctuation (US layout OEM VK codes)
        "Semicolon" => WinKeySpec { vk: 0xBA, extended: false },
        "Equal" => WinKeySpec { vk: 0xBB, extended: false },
        "Comma" => WinKeySpec { vk: 0xBC, extended: false },
        "Minus" => WinKeySpec { vk: 0xBD, extended: false },
        "Period" => WinKeySpec { vk: 0xBE, extended: false },
        "Slash" => WinKeySpec { vk: 0xBF, extended: false },
        "Backquote" => WinKeySpec { vk: 0xC0, extended: false },
        "BracketLeft" => WinKeySpec { vk: 0xDB, extended: false },
        "Backslash" => WinKeySpec { vk: 0xDC, extended: false },
        "BracketRight" => WinKeySpec { vk: 0xDD, extended: false },
        "Quote" => WinKeySpec { vk: 0xDE, extended: false },

        // Numpad
        "Numpad0" => WinKeySpec { vk: 0x60, extended: false },
        "Numpad1" => WinKeySpec { vk: 0x61, extended: false },
        "Numpad2" => WinKeySpec { vk: 0x62, extended: false },
        "Numpad3" => WinKeySpec { vk: 0x63, extended: false },
        "Numpad4" => WinKeySpec { vk: 0x64, extended: false },
        "Numpad5" => WinKeySpec { vk: 0x65, extended: false },
        "Numpad6" => WinKeySpec { vk: 0x66, extended: false },
        "Numpad7" => WinKeySpec { vk: 0x67, extended: false },
        "Numpad8" => WinKeySpec { vk: 0x68, extended: false },
        "Numpad9" => WinKeySpec { vk: 0x69, extended: false },
        "NumpadMultiply" => WinKeySpec { vk: 0x6A, extended: false },
        "NumpadAdd" => WinKeySpec { vk: 0x6B, extended: false },
        "NumpadSubtract" => WinKeySpec { vk: 0x6D, extended: false },
        "NumpadDecimal" => WinKeySpec { vk: 0x6E, extended: false },
        "NumpadDivide" => WinKeySpec { vk: 0x6F, extended: true },

        _ => return None,
    };
    Some(spec)
}

/// Maps canonical DOM `KeyboardEvent.code` strings to macOS virtual key codes
/// (`CGKeyCode` / `HIToolbox/Events.h`).
pub fn dom_code_to_macos_keycode(code: &str) -> Option<u16> {
    let keycode = match code {
        "KeyA" => 0x00,
        "KeyS" => 0x01,
        "KeyD" => 0x02,
        "KeyF" => 0x03,
        "KeyH" => 0x04,
        "KeyG" => 0x05,
        "KeyZ" => 0x06,
        "KeyX" => 0x07,
        "KeyC" => 0x08,
        "KeyV" => 0x09,
        "KeyB" => 0x0B,
        "KeyQ" => 0x0C,
        "KeyW" => 0x0D,
        "KeyE" => 0x0E,
        "KeyR" => 0x0F,
        "KeyY" => 0x10,
        "KeyT" => 0x11,

        "Digit1" => 0x12,
        "Digit2" => 0x13,
        "Digit3" => 0x14,
        "Digit4" => 0x15,
        "Digit6" => 0x16,
        "Digit5" => 0x17,
        "Equal" => 0x18,
        "Digit9" => 0x19,
        "Digit7" => 0x1A,
        "Minus" => 0x1B,
        "Digit8" => 0x1C,
        "Digit0" => 0x1D,

        "BracketRight" => 0x1E,
        "KeyO" => 0x1F,
        "KeyU" => 0x20,
        "BracketLeft" => 0x21,
        "KeyI" => 0x22,
        "KeyP" => 0x23,
        "Enter" => 0x24,
        "KeyL" => 0x25,
        "KeyJ" => 0x26,
        "Quote" => 0x27,
        "KeyK" => 0x28,
        "Semicolon" => 0x29,
        "Backslash" => 0x2A,
        "Comma" => 0x2B,
        "Slash" => 0x2C,
        "KeyN" => 0x2D,
        "KeyM" => 0x2E,
        "Period" => 0x2F,
        "Tab" => 0x30,
        "Space" => 0x31,
        "Backquote" => 0x32,
        "Backspace" => 0x33,
        "Escape" => 0x35,

        "MetaRight" => 0x36,
        "MetaLeft" => 0x37,
        "ShiftLeft" => 0x38,
        "CapsLock" => 0x39,
        "AltLeft" => 0x3A,
        "ControlLeft" => 0x3B,
        "ShiftRight" => 0x3C,
        "AltRight" => 0x3D,
        "ControlRight" => 0x3E,

        // Numpad
        "NumpadDecimal" => 0x41,
        "NumpadMultiply" => 0x43,
        "NumpadAdd" => 0x45,
        "NumpadDivide" => 0x4B,
        "NumpadEnter" => 0x4C,
        "NumpadSubtract" => 0x4E,
        "Numpad0" => 0x52,
        "Numpad1" => 0x53,
        "Numpad2" => 0x54,
        "Numpad3" => 0x55,
        "Numpad4" => 0x56,
        "Numpad5" => 0x57,
        "Numpad6" => 0x58,
        "Numpad7" => 0x59,
        "Numpad8" => 0x5B,
        "Numpad9" => 0x5C,

        // Function keys
        "F5" => 0x60,
        "F6" => 0x61,
        "F7" => 0x62,
        "F3" => 0x63,
        "F8" => 0x64,
        "F9" => 0x65,
        "F11" => 0x67,
        "F10" => 0x6D,
        "F12" => 0x6F,
        "F4" => 0x76,
        "F2" => 0x78,
        "F1" => 0x7A,

        // Navigation / arrows
        "Insert" => 0x72,
        "Home" => 0x73,
        "PageUp" => 0x74,
        "Delete" => 0x75,
        "End" => 0x77,
        "PageDown" => 0x79,
        "ArrowLeft" => 0x7B,
        "ArrowRight" => 0x7C,
        "ArrowDown" => 0x7D,
        "ArrowUp" => 0x7E,

        _ => return None,
    };
    Some(keycode)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn common_keys_map_on_both_windows_and_macos() {
        let mut codes = vec![
            "Space",
            "Enter",
            "Tab",
            "Backspace",
            "Escape",
            "CapsLock",
            "Insert",
            "Delete",
            "Home",
            "End",
            "PageUp",
            "PageDown",
            "ArrowLeft",
            "ArrowRight",
            "ArrowUp",
            "ArrowDown",
            "ShiftLeft",
            "ShiftRight",
            "ControlLeft",
            "ControlRight",
            "AltLeft",
            "AltRight",
            "MetaLeft",
            "MetaRight",
            "Minus",
            "Equal",
            "BracketLeft",
            "BracketRight",
            "Backslash",
            "Semicolon",
            "Quote",
            "Comma",
            "Period",
            "Slash",
            "Backquote",
            "NumpadAdd",
            "NumpadSubtract",
            "NumpadMultiply",
            "NumpadDivide",
            "NumpadDecimal",
            "NumpadEnter",
        ];
        let owned: Vec<String> = ('A'..='Z')
            .map(|c| format!("Key{c}"))
            .chain((0..=9).map(|d| format!("Digit{d}")))
            .chain((1..=12).map(|f| format!("F{f}")))
            .chain((0..=9).map(|n| format!("Numpad{n}")))
            .collect();
        for s in &owned {
            codes.push(s.as_str());
        }

        for code in codes {
            assert!(dom_code_to_win_vk(code).is_some(), "missing Win VK for {code}");
            assert!(
                dom_code_to_macos_keycode(code).is_some(),
                "missing macOS keycode for {code}"
            );
        }

        assert!(dom_code_to_win_vk("UnknownKey").is_none());
        assert!(dom_code_to_macos_keycode("UnknownKey").is_none());
        assert_eq!(dom_code_to_macos_keycode("Space"), Some(0x31));
        assert!(dom_code_to_win_vk("ArrowUp").unwrap().extended);
    }
}
