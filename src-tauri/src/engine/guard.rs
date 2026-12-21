use std::sync::Arc;

use crate::config::MouseButton;
use crate::platform::{InputBackend, PlatformError};

/// RAII guard guaranteeing that any pressed mouse button or keyboard key is
/// released when dropped — including early return, error, panic, or app exit.
pub struct InputGuard {
    backend: Arc<dyn InputBackend>,
    held_mouse: Option<(MouseButton, Option<(i32, i32)>)>,
    held_key: Option<String>,
}

impl InputGuard {
    pub fn new(backend: Arc<dyn InputBackend>) -> Self {
        Self {
            backend,
            held_mouse: None,
            held_key: None,
        }
    }

    pub fn press_mouse(
        &mut self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        self.release_mouse();
        self.backend.mouse_down(button, target, click_state)?;
        self.held_mouse = Some((button, target));
        Ok(())
    }

    pub fn release_mouse_with_state(&mut self, click_state: u8) -> Result<(), PlatformError> {
        if let Some((button, target)) = self.held_mouse.take() {
            self.backend.mouse_up(button, target, click_state)?;
        }
        Ok(())
    }

    pub fn release_mouse(&mut self) {
        if let Some((button, target)) = self.held_mouse.take() {
            let _ = self.backend.mouse_up(button, target, 1);
        }
    }

    pub fn press_key(&mut self, key_code: &str) -> Result<(), PlatformError> {
        self.release_key();
        self.backend.key_down(key_code)?;
        self.held_key = Some(key_code.to_string());
        Ok(())
    }

    pub fn release_key_checked(&mut self) -> Result<(), PlatformError> {
        if let Some(code) = self.held_key.take() {
            self.backend.key_up(&code)?;
        }
        Ok(())
    }

    pub fn release_key(&mut self) {
        if let Some(code) = self.held_key.take() {
            let _ = self.backend.key_up(&code);
        }
    }

    pub fn release_all(&mut self) {
        self.release_mouse();
        self.release_key();
    }
}

impl Drop for InputGuard {
    fn drop(&mut self) {
        self.release_all();
    }
}

/// RAII guard for platform high-resolution timer state (`timeBeginPeriod(1)` /
/// `timeEndPeriod(1)` on Windows; no-op elsewhere).
pub struct TimerResolutionGuard {
    backend: Arc<dyn InputBackend>,
}

impl TimerResolutionGuard {
    pub fn new(backend: Arc<dyn InputBackend>) -> Self {
        backend.begin_high_res_timer();
        Self { backend }
    }
}

impl Drop for TimerResolutionGuard {
    fn drop(&mut self) {
        self.backend.end_high_res_timer();
    }
}
