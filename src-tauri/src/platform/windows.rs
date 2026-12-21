#![cfg(target_os = "windows")]

use std::mem::size_of;

use windows_sys::Win32::Foundation::POINT;
use windows_sys::Win32::Media::{timeBeginPeriod, timeEndPeriod};
use windows_sys::Win32::UI::HiDpi::{
    SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
};
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    MapVirtualKeyW, SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, INPUT_MOUSE, KEYBDINPUT,
    KEYEVENTF_EXTENDEDKEY, KEYEVENTF_KEYUP, KEYEVENTF_SCANCODE, MAPVK_VK_TO_VSC,
    MOUSEEVENTF_ABSOLUTE, MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP, MOUSEEVENTF_MIDDLEDOWN,
    MOUSEEVENTF_MIDDLEUP, MOUSEEVENTF_MOVE, MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP,
    MOUSEEVENTF_VIRTUALDESK, MOUSEINPUT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    GetCursorPos, GetSystemMetrics, SM_CXSCREEN, SM_CXVIRTUALSCREEN, SM_CYSCREEN,
    SM_CYVIRTUALSCREEN, SM_XVIRTUALSCREEN, SM_YVIRTUALSCREEN,
};

use crate::config::MouseButton;
use crate::platform::coords::{normalize_virtual_desktop_coords, ScreenRect};
use crate::platform::keys::dom_code_to_win_vk;
use crate::platform::{InputBackend, PermissionStatus, PlatformError};

pub struct WindowsBackend;

impl WindowsBackend {
    pub fn new() -> Self {
        Self
    }

    fn send_inputs(&self, inputs: &[INPUT]) -> Result<(), PlatformError> {
        let sent = unsafe {
            SendInput(
                inputs.len() as u32,
                inputs.as_ptr(),
                size_of::<INPUT>() as i32,
            )
        };
        if sent != inputs.len() as u32 {
            return Err(PlatformError::OsError(
                "SendInput failed (target window may be elevated/Admin — see UIPI note)."
                    .to_string(),
            ));
        }
        Ok(())
    }

    fn send_mouse(
        &self,
        button_flag: u32,
        target: Option<(i32, i32)>,
    ) -> Result<(), PlatformError> {
        let mut inputs = Vec::with_capacity(2);
        if let Some((x, y)) = target {
            let vbounds = self.virtual_screen_bounds()?;
            let (nx, ny) = normalize_virtual_desktop_coords(x, y, vbounds);
            inputs.push(INPUT {
                r#type: INPUT_MOUSE,
                Anonymous: INPUT_0 {
                    mi: MOUSEINPUT {
                        dx: nx,
                        dy: ny,
                        mouseData: 0,
                        dwFlags: MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE | MOUSEEVENTF_VIRTUALDESK,
                        time: 0,
                        dwExtraInfo: 0,
                    },
                },
            });
        }
        inputs.push(INPUT {
            r#type: INPUT_MOUSE,
            Anonymous: INPUT_0 {
                mi: MOUSEINPUT {
                    dx: 0,
                    dy: 0,
                    mouseData: 0,
                    dwFlags: button_flag,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        });
        self.send_inputs(&inputs)
    }

    fn send_key(&self, key_code: &str, is_up: bool) -> Result<(), PlatformError> {
        let spec = dom_code_to_win_vk(key_code)
            .ok_or_else(|| PlatformError::UnsupportedKey(key_code.to_string()))?;

        // Hardware scan codes are processed much more reliably by games like Roblox.
        let scan = unsafe { MapVirtualKeyW(spec.vk as u32, MAPVK_VK_TO_VSC) as u16 };
        let mut flags = 0u32;
        let (w_vk, w_scan) = if scan != 0 {
            flags |= KEYEVENTF_SCANCODE;
            (0u16, scan)
        } else {
            (spec.vk, 0u16)
        };
        if spec.extended {
            flags |= KEYEVENTF_EXTENDEDKEY;
        }
        if is_up {
            flags |= KEYEVENTF_KEYUP;
        }

        let input = INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: w_vk,
                    wScan: w_scan,
                    dwFlags: flags,
                    time: 0,
                    dwExtraInfo: 0,
                },
            },
        };
        self.send_inputs(&[input])
    }
}

impl InputBackend for WindowsBackend {
    fn platform_name(&self) -> &'static str {
        "windows"
    }

    fn init_platform(&self) {
        unsafe {
            let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        }
    }

    fn mouse_down(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        _click_state: u8,
    ) -> Result<(), PlatformError> {
        let flag = match button {
            MouseButton::Left => MOUSEEVENTF_LEFTDOWN,
            MouseButton::Right => MOUSEEVENTF_RIGHTDOWN,
            MouseButton::Middle => MOUSEEVENTF_MIDDLEDOWN,
        };
        self.send_mouse(flag, target)
    }

    fn mouse_up(
        &self,
        button: MouseButton,
        target: Option<(i32, i32)>,
        _click_state: u8,
    ) -> Result<(), PlatformError> {
        let flag = match button {
            MouseButton::Left => MOUSEEVENTF_LEFTUP,
            MouseButton::Right => MOUSEEVENTF_RIGHTUP,
            MouseButton::Middle => MOUSEEVENTF_MIDDLEUP,
        };
        self.send_mouse(flag, target)
    }

    fn key_down(&self, key_code: &str) -> Result<(), PlatformError> {
        self.send_key(key_code, false)
    }

    fn key_up(&self, key_code: &str) -> Result<(), PlatformError> {
        self.send_key(key_code, true)
    }

    fn cursor_position(&self) -> Result<(i32, i32), PlatformError> {
        let mut pt = POINT { x: 0, y: 0 };
        let ok = unsafe { GetCursorPos(&mut pt) };
        if ok == 0 {
            return Err(PlatformError::OsError("GetCursorPos failed.".to_string()));
        }
        Ok((pt.x, pt.y))
    }

    fn primary_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        unsafe {
            Ok(ScreenRect {
                x: 0,
                y: 0,
                width: GetSystemMetrics(SM_CXSCREEN),
                height: GetSystemMetrics(SM_CYSCREEN),
            })
        }
    }

    fn virtual_screen_bounds(&self) -> Result<ScreenRect, PlatformError> {
        unsafe {
            Ok(ScreenRect {
                x: GetSystemMetrics(SM_XVIRTUALSCREEN),
                y: GetSystemMetrics(SM_YVIRTUALSCREEN),
                width: GetSystemMetrics(SM_CXVIRTUALSCREEN),
                height: GetSystemMetrics(SM_CYVIRTUALSCREEN),
            })
        }
    }

    fn uses_physical_overlay_coords(&self) -> bool {
        true
    }

    fn permission_status(&self) -> PermissionStatus {
        PermissionStatus {
            platform: "windows".to_string(),
            accessibility_granted: true,
            requires_accessibility: false,
            notes: Some(
                "If a game runs as Administrator, run FluidClicker at the same privilege level so Windows UIPI permits synthetic input."
                    .to_string(),
            ),
        }
    }

    fn open_accessibility_settings(&self) -> Result<(), PlatformError> {
        Ok(())
    }

    fn begin_high_res_timer(&self) {
        unsafe {
            let _ = timeBeginPeriod(1);
        }
    }

    fn end_high_res_timer(&self) {
        unsafe {
            let _ = timeEndPeriod(1);
        }
    }
}
