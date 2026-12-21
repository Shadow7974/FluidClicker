use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ScreenRect {
    pub x: i32,
    pub y: i32,
    pub width: i32,
    pub height: i32,
}

/// Normalizes a virtual desktop pixel coordinate `(x, y)` into the Windows
/// `SendInput` absolute coordinate space `[0, 65535]` using pixel-center math
/// in `i64`/`f64` to avoid overflow and 1-pixel drift across multi-monitor
/// setups (including negative origins).
pub fn normalize_virtual_desktop_coords(x: i32, y: i32, virtual_bounds: ScreenRect) -> (i32, i32) {
    if virtual_bounds.width <= 0 || virtual_bounds.height <= 0 {
        return (0, 0);
    }

    let nx = (((x as i64 - virtual_bounds.x as i64) as f64 + 0.5) * 65536.0
        / virtual_bounds.width as f64)
        .floor()
        .clamp(0.0, 65535.0) as i32;

    let ny = (((y as i64 - virtual_bounds.y as i64) as f64 + 0.5) * 65536.0
        / virtual_bounds.height as f64)
        .floor()
        .clamp(0.0, 65535.0) as i32;

    (nx, ny)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn inverse_pixel(norm: i32, origin: i32, span: i32) -> i32 {
        origin + ((norm as f64 * span as f64) / 65536.0).floor() as i32
    }

    #[test]
    fn single_monitor_hits_exact_pixels() {
        let bounds = ScreenRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        };
        for (x, y) in [(0, 0), (1, 1), (960, 540), (1919, 1079)] {
            let (nx, ny) = normalize_virtual_desktop_coords(x, y, bounds);
            assert!((0..=65535).contains(&nx));
            assert!((0..=65535).contains(&ny));
            assert_eq!(inverse_pixel(nx, bounds.x, bounds.width), x, "x={x}");
            assert_eq!(inverse_pixel(ny, bounds.y, bounds.height), y, "y={y}");
        }
    }

    #[test]
    fn negative_left_and_top_monitors_hit_exact_pixels() {
        let bounds = ScreenRect {
            x: -1920,
            y: -1080,
            width: 3840,
            height: 2160,
        };
        for (x, y) in [
            (-1920, -1080),
            (-1, -1),
            (0, 0),
            (1919, 1079),
            (-500, 300),
        ] {
            let (nx, ny) = normalize_virtual_desktop_coords(x, y, bounds);
            assert!((0..=65535).contains(&nx));
            assert!((0..=65535).contains(&ny));
            assert_eq!(inverse_pixel(nx, bounds.x, bounds.width), x, "x={x}");
            assert_eq!(inverse_pixel(ny, bounds.y, bounds.height), y, "y={y}");
        }
    }

    #[test]
    fn clamps_out_of_bounds_and_handles_zero_dimensions() {
        let bounds = ScreenRect {
            x: 0,
            y: 0,
            width: 1920,
            height: 1080,
        };
        assert_eq!(normalize_virtual_desktop_coords(-100, -50, bounds), (0, 0));
        assert_eq!(
            normalize_virtual_desktop_coords(5000, 5000, bounds),
            (65535, 65535)
        );
        assert_eq!(
            normalize_virtual_desktop_coords(
                100,
                100,
                ScreenRect {
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0
                }
            ),
            (0, 0)
        );
    }
}
