#![cfg(not(any(target_os = "windows", target_os = "macos")))]

use std::sync::Mutex;

use crate::config::MouseButton;
use crate::platform::coords::ScreenRect;
use crate::platform::keys::dom_code_to_win_vk;
use crate::platform::{InputBackend, PermissionStatus, PlatformError};

#[derive(Default)]
struct StubState {
    cursor: (i32, i32),
    bounds: Option<ScreenRect>,
    mouse_downs: u64,
    mouse_ups: u64,
    key_downs: u64,
    key_ups: u64,
    last_click_state: u8,
}

/// Non-Windows/non-macOS stub backend enabling full development, UI previews,
/// and automated unit testing on Linux without sending real OS input.
pub struct StubBackend {
    state: Mutex<StubState>,
}

impl StubBackend {
    pub fn new() -> Self {
        Self {
            state: Mutex::new(StubState {
                cursor: (500, 400),
                bounds: Some(ScreenRect {
                    x: 0,
                    y: 0,
                    width: 1920,
                    height: 1080,
                }),
                ..Default::default()
            }),
        }
    }

    #[cfg(test)]
    pub fn set_cursor(&self, x: i32, y: i32) {
        self.state.lock().unwrap().cursor = (x, y);
    }

    #[cfg(test)]
    pub fn counts(&self) -> (u64, u64, u64, u64) {
        let s = self.state.lock().unwrap();
        (s.mouse_downs, s.mouse_ups, s.key_downs, s.key_ups)
    }
}

impl InputBackend for StubBackend {
    fn platform_name(&self) -> &'static str {
        "stub"
    }

    fn mouse_down(
        &self,
        _button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        let mut s = self.state.lock().unwrap();
        if let Some(pt) = target {
            s.cursor = pt;
        }
        s.mouse_downs += 1;
        s.last_click_state = click_state;
        Ok(())
    }

    fn mouse_up(
        &self,
        _button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        let mut s = self.state.lock().unwrap();
        if let Some(pt) = target {
            s.cursor = pt;
        }
        s.mouse_ups += 1;
        s.last_click_state = click_state;
        Ok(())
    }

    fn key_down(&self, key_code: &str) -> Result<(), PlatformError> {
        if dom_code_to_win_vk(key_code).is_none() {
            return Err(PlatformError::UnsupportedKey(key_code.to_string()));
        }
        self.state.lock().unwrap().key_downs += 1;
        Ok(())
    }

    fn key_up(&self, key_code: &str) -> Result<(), PlatformError> {
        if dom_code_to_win_vk(key_code).is_none() {
            return Err(PlatformError::UnsupportedKey(key_code.to_string()));
        }
        self.state.lock().unwrap().key_ups += 1;
        Ok(())
    }

    fn cursor_position(&self) -> Result<(i32, i32), PlatformError> {
        Ok(self.state.lock().unwrap().cursor)
    }

    fn primary_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        Ok(self.state.lock().unwrap().bounds.unwrap_or(ScreenRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        }))
    }

    fn virtual_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        self.primary_screen_bounds()
    }

    fn permission_status(&self) -> PermissionStatus {
        PermissionStatus {
            platform: "linux-stub".to_string(),
            accessibility_granted: true,
            requires_accessibility: false,
            notes: Some(
                "Development stub backend active (synthetic OS input is simulated on Linux)."
                    .to_string(),
            ),
        }
    }

    fn open_accessibility_settings(&self) -> Result<(), PlatformError> {
        Ok(())
    }
}
