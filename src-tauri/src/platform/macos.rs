#![cfg(target_os = "macos")]

use std::process::Command;

use core_graphics::display::CGDisplay;
use core_graphics::event::{
    CGEvent, CGEventTapLocation, CGEventType, CGMouseButton, EventField,
};
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};
use core_graphics::geometry::CGPoint;

use crate::config::MouseButton;
use crate::platform::coords::ScreenRect;
use crate::platform::keys::dom_code_to_macos_keycode;
use crate::platform::{InputBackend, PermissionStatus, PlatformError};

#[link(name = "ApplicationServices", kind = "framework")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
}

pub struct MacOsBackend;

impl MacOsBackend {
    pub fn new() -> Self {
        Self
    }

    fn event_source(&self) -> Result<CGEventSource, PlatformError> {
        CGEventSource::new(CGEventSourceStateID::HIDSystemState)
            .map_err(|_| PlatformError::OsError("Failed to create CGEventSource.".to_string()))
    }

    fn resolve_point(
        &self,
        source: &CGEventSource,
        target: Option<(i32, i32)>,
    ) -> Result<CGPoint, PlatformError> {
        if let Some((x, y)) = target {
            // CoreGraphics works in logical points — do NOT multiply by Retina scaleFactor.
            let point = CGPoint::new(x as f64, y as f64);
            if let Ok(move_ev) = CGEvent::new_mouse_event(
                source.clone(),
                CGEventType::MouseMoved,
                point,
                CGMouseButton::Left,
            ) {
                move_ev.post(CGEventTapLocation::HID);
            }
            Ok(point)
        } else {
            let current = CGEvent::new(source.clone())
                .map_err(|_| PlatformError::OsError("Failed to read cursor location.".to_string()))?;
            Ok(current.location())
        }
    }

    fn send_mouse(
        &self,
        button: MouseButton,
        is_down: bool,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        if !unsafe { AXIsProcessTrusted() } {
            return Err(PlatformError::AccessibilityDenied);
        }

        let source = self.event_source()?;
        let point = self.resolve_point(&source, target)?;

        let (event_type, cg_button, button_number) = match (button, is_down) {
            (MouseButton::Left, true) => (CGEventType::LeftMouseDown, CGMouseButton::Left, 0i64),
            (MouseButton::Left, false) => (CGEventType::LeftMouseUp, CGMouseButton::Left, 0i64),
            (MouseButton::Right, true) => (CGEventType::RightMouseDown, CGMouseButton::Right, 1i64),
            (MouseButton::Right, false) => (CGEventType::RightMouseUp, CGMouseButton::Right, 1i64),
            (MouseButton::Middle, true) => {
                (CGEventType::OtherMouseDown, CGMouseButton::Center, 2i64)
            }
            (MouseButton::Middle, false) => {
                (CGEventType::OtherMouseUp, CGMouseButton::Center, 2i64)
            }
        };

        let event = CGEvent::new_mouse_event(source, event_type, point, cg_button)
            .map_err(|_| PlatformError::OsError("Failed to create CGEvent mouse event.".to_string()))?;

        event.set_integer_value_field(EventField::MOUSE_EVENT_CLICK_STATE, click_state.max(1) as i64);
        if button == MouseButton::Middle {
            event.set_integer_value_field(EventField::MOUSE_EVENT_BUTTON_NUMBER, button_number);
        }

        event.post(CGEventTapLocation::HID);
        Ok(())
    }

    fn send_key(&self, key_code: &str, is_down: bool) -> Result<(), PlatformError> {
        if !unsafe { AXIsProcessTrusted() } {
            return Err(PlatformError::AccessibilityDenied);
        }

        let cg_keycode = dom_code_to_macos_keycode(key_code)
            .ok_or_else(|| PlatformError::UnsupportedKey(key_code.to_string()))?;
        let source = self.event_source()?;
        let event = CGEvent::new_keyboard_event(source, cg_keycode, is_down).map_err(|_| {
            PlatformError::OsError("Failed to create CGEvent keyboard event.".to_string())
        })?;
        event.post(CGEventTapLocation::HID);
        Ok(())
    }
}

impl InputBackend for MacOsBackend {
    fn platform_name(&self) -> &'static str {
        "macos"
    }

    fn mouse_down(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        self.send_mouse(button, true, target, click_state)
    }

    fn mouse_up(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        click_state: u8,
    ) -> Result<(), PlatformError> {
        self.send_mouse(button, false, target, click_state)
    }

    fn key_down(&self, key_code: &str) -> Result<(), PlatformError> {
        self.send_key(key_code, true)
    }

    fn key_up(&self, key_code: &str) -> Result<(), PlatformError> {
        self.send_key(key_code, false)
    }

    fn cursor_position(&self) -> Result<(i32, i32), PlatformError> {
        let source = self.event_source()?;
        let event = CGEvent::new(source)
            .map_err(|_| PlatformError::OsError("Failed to query cursor position.".to_string()))?;
        let pt = event.location();
        Ok((pt.x.round() as i32, pt.y.round() as i32))
    }

    fn primary_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        let bounds = CGDisplay::main().bounds();
        Ok(ScreenRect {
            x: bounds.origin.x.round() as i32,
            y: bounds.origin.y.round() as i32,
            width: bounds.size.width.round() as i32,
            height: bounds.size.height.round() as i32,
        })
    }

    fn virtual_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        let display_ids = CGDisplay::active_displays().map_err(|code| {
            PlatformError::OsError(format!("CGGetActiveDisplayList failed ({code})."))
        })?;
        if display_ids.is_empty() {
            return self.primary_screen_bounds();
        }

        let mut min_x = f64::INFINITY;
        let mut min_y = f64::INFINITY;
        let mut max_x = f64::NEG_INFINITY;
        let mut max_y = f64::NEG_INFINITY;

        for id in display_ids {
            let b = CGDisplay::new(id).bounds();
            min_x = min_x.min(b.origin.x);
            min_y = min_y.min(b.origin.y);
            max_x = max_x.max(b.origin.x + b.size.width);
            max_y = max_y.max(b.origin.y + b.size.height);
        }

        Ok(ScreenRect {
            x: min_x.floor() as i32,
            y: min_y.floor() as i32,
            width: (max_x - min_x).ceil() as i32,
            height: (max_y - min_y).ceil() as i32,
        })
    }

    fn uses_physical_overlay_coords(&self) -> bool {
        false
    }

    fn permission_status(&self) -> PermissionStatus {
        let granted = unsafe { AXIsProcessTrusted() };
        PermissionStatus {
            platform: "macos".to_string(),
            accessibility_granted: granted,
            requires_accessibility: true,
            notes: if granted {
                None
            } else {
                Some(
                    "Grant Accessibility permission to FluidClicker in System Settings. Screen Recording is NOT required."
                        .to_string(),
                )
            },
        }
    }

    fn open_accessibility_settings(&self) -> Result<(), PlatformError> {
        Command::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn()
            .map_err(|e| PlatformError::OsError(format!("Failed to open System Settings: {e}")))?;
        Ok(())
    }
}
