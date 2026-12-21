use std::time::Duration;

use crate::config::{AppSettings, FailSafeCorner};
use crate::platform::coords::ScreenRect;

pub const FAILSAFE_GRACE_PERIOD: Duration = Duration::from_millis(300);

pub fn is_in_failsafe_corner(
    cursor: (i32, i32),
    bounds: ScreenRect,
    corner: FailSafeCorner,
    tolerance_px: u32,
) -> bool {
    if bounds.width <= 0 || bounds.height <= 0 {
        return false;
    }

    let tol = tolerance_px.max(1) as i64;
    let cx = cursor.0 as i64;
    let cy = cursor.1 as i64;
    let left = bounds.x as i64;
    let top = bounds.y as i64;
    let right = left + bounds.width as i64 - 1;
    let bottom = top + bounds.height as i64 - 1;

    match corner {
        FailSafeCorner::TopLeft => cx <= left + tol && cy <= top + tol,
        FailSafeCorner::TopRight => cx >= right - tol && cy <= top + tol,
        FailSafeCorner::BottomLeft => cx <= left + tol && cy >= bottom - tol,
        FailSafeCorner::BottomRight => cx >= right - tol && cy >= bottom - tol,
    }
}

pub fn should_trigger_failsafe(
    elapsed: Duration,
    cursor: (i32, i32),
    bounds: ScreenRect,
    settings: &AppSettings,
) -> bool {
    if !settings.fail_safe_enabled {
        return false;
    }
    if elapsed < FAILSAFE_GRACE_PERIOD {
        return false;
    }
    is_in_failsafe_corner(
        cursor,
        bounds,
        settings.fail_safe_corner,
        settings.fail_safe_tolerance_px,
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_all_four_corners_with_tolerance() {
        let b = ScreenRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        };
        assert!(is_in_failsafe_corner((0, 0), b, FailSafeCorner::TopLeft, 4));
        assert!(is_in_failsafe_corner((4, 4), b, FailSafeCorner::TopLeft, 4));
        assert!(!is_in_failsafe_corner((5, 4), b, FailSafeCorner::TopLeft, 4));

        assert!(is_in_failsafe_corner((1919, 0), b, FailSafeCorner::TopRight, 4));
        assert!(is_in_failsafe_corner((1915, 4), b, FailSafeCorner::TopRight, 4));
        assert!(!is_in_failsafe_corner((1914, 0), b, FailSafeCorner::TopRight, 4));

        assert!(is_in_failsafe_corner((0, 1079), b, FailSafeCorner::BottomLeft, 4));
        assert!(is_in_failsafe_corner((4, 1075), b, FailSafeCorner::BottomLeft, 4));
        assert!(!is_in_failsafe_corner((0, 1074), b, FailSafeCorner::BottomLeft, 4));

        assert!(is_in_failsafe_corner((1919, 1079), b, FailSafeCorner::BottomRight, 4));
        assert!(is_in_failsafe_corner((1915, 1075), b, FailSafeCorner::BottomRight, 4));
        assert!(!is_in_failsafe_corner((1914, 1079), b, FailSafeCorner::BottomRight, 4));
    }

    #[test]
    fn respects_grace_period_and_enabled_flag() {
        let b = ScreenRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        };
        let mut settings = AppSettings::default();
        settings.fail_safe_enabled = true;
        settings.fail_safe_corner = FailSafeCorner::TopLeft;
        settings.fail_safe_tolerance_px = 4;

        // Inside grace period -> must NOT trigger
        assert!(!should_trigger_failsafe(
            Duration::from_millis(299),
            (0, 0),
            b,
            &settings
        ));
        // At/after grace period -> triggers
        assert!(should_trigger_failsafe(
            Duration::from_millis(300),
            (0, 0),
            b,
            &settings
        ));
        // Disabled -> never triggers
        settings.fail_safe_enabled = false;
        assert!(!should_trigger_failsafe(
            Duration::from_secs(5),
            (0, 0),
            b,
            &settings
        ));
    }
}
