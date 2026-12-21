pub mod coords;
pub mod keys;

#[cfg(target_os = "macos")]
pub mod macos;
#[cfg(not(any(target_os = "windows", target_os = "macos")))]
pub mod stub;
#[cfg(target_os = "windows")]
pub mod windows;

use std::sync::Arc;

use serde::{Deserialize, Serialize};
use thiserror::Error;

use crate::config::MouseButton;
use crate::platform::coords::ScreenRect;

#[derive(Error, Debug)]
pub enum PlatformError {
    #[error("Unsupported key code: {0}")]
    UnsupportedKey(String),
    #[error("Accessibility permission is required on macOS")]
    AccessibilityDenied,
    #[error("OS input error: {0}")]
    OsError(String),
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct PermissionStatus {
    pub platform: String,
    pub accessibility_granted: bool,
    pub requires_accessibility: bool,
    pub notes: Option<String>,
}

pub trait InputBackend: Send + Sync {
    fn platform_name(&self) -> &'static str;
    fn init_platform(&self) {}

    fn mouse_down(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError>;

    fn mouse_up(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError>;

    fn key_down(&self, key_code: &str) -> Result<(), PlatformError>;
    fn key_up(&self, key_code: &str) -> Result<(), PlatformError>;

    fn cursor_position(&self) -> Result<(i32, i32), PlatformError>;
    fn primary_screen_bounds(&self) -> Result<ScreenRect, PlatformError>;
    fn virtual_screen_bounds(&self) -> Result<ScreenRect, PlatformError>;

    /// True on Windows (physical virtual desktop pixels); false on macOS (logical points).
    fn uses_physical_overlay_coords(&self) -> bool {
        false
    }

    fn permission_status(&self) -> PermissionStatus;
    fn open_accessibility_settings(&self) -> Result<(), PlatformError>;

    fn begin_high_res_timer(&self) {}
    fn end_high_res_timer(&self) {}
}

pub fn create_backend() -> Arc<dyn InputBackend> {
    #[cfg(target_os = "windows")]
    {
        Arc::new(windows::WindowsBackend::new())
    }
    #[cfg(target_os = "macos")]
    {
        Arc::new(macos::MacOsBackend::new())
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        Arc::new(stub::StubBackend::new())
    }
}
