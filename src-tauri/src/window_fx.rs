use std::collections::VecDeque;
use std::time::{Duration, Instant};

use serde::Serialize;

const WINDOW_DURATION: Duration = Duration::from_millis(400);
const EMIT_THROTTLE: Duration = Duration::from_millis(100);
const MIN_SEGMENT_PX: i32 = 10;
const MIN_SHAKE_TRAVEL_PX: i32 = 30;
const MIN_FLICK_DELTA_PX: i32 = 36;
const MIN_FLICK_SPEED_PX_PER_SEC: f32 = 1350.0;
const MAX_JUMP_PX: i32 = 2500;
const MAX_SAMPLES: usize = 64;

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
pub struct WindowShakePayload {
    /// Horizontal motion direction in [-1.0, 1.0] (negative = left, positive = right).
    pub direction: f32,
    /// Normalized slosh intensity in [0.0, 1.0].
    pub intensity: f32,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
pub struct WindowVisibilityPayload {
    pub visible: bool,
}

#[derive(Clone, Copy, Debug)]
struct MoveSample {
    at: Instant,
    x: i32,
    y: i32,
}

/// Event-driven window shake detector fed directly by `WindowEvent::Moved`.
/// Uses zero background threads or polling timers and throttles emitted events.
#[derive(Debug, Default)]
pub struct ShakeDetector {
    samples: VecDeque<MoveSample>,
    last_emit: Option<Instant>,
}

impl ShakeDetector {
    pub fn new() -> Self {
        Self {
            samples: VecDeque::with_capacity(MAX_SAMPLES),
            last_emit: None,
        }
    }

    pub fn reset(&mut self) {
        self.samples.clear();
        self.last_emit = None;
    }

    pub fn record_move(&mut self, at: Instant, x: i32, y: i32) -> Option<WindowShakePayload> {
        while let Some(front) = self.samples.front() {
            if at.saturating_duration_since(front.at) > WINDOW_DURATION {
                self.samples.pop_front();
            } else {
                break;
            }
        }

        if let Some(last) = self.samples.back().copied() {
            let dx = x - last.x;
            let dy = y - last.y;
            if dx == 0 && dy == 0 {
                return None;
            }
            // Ignore sudden teleports (Windows iconic minimize, monitor snap/replug).
            if dx.abs() > MAX_JUMP_PX || dy.abs() > MAX_JUMP_PX {
                self.samples.clear();
                self.samples.push_back(MoveSample { at, x, y });
                return None;
            }
        }

        if self.samples.len() >= MAX_SAMPLES {
            self.samples.pop_front();
        }
        self.samples.push_back(MoveSample { at, x, y });

        if self.samples.len() < 2 {
            return None;
        }

        if let Some(last_emit) = self.last_emit {
            if at.saturating_duration_since(last_emit) < EMIT_THROTTLE {
                return None;
            }
        }

        let mut x_reversals: u32 = 0;
        let mut y_reversals: u32 = 0;
        let mut total_x_travel: i32 = 0;
        let mut total_y_travel: i32 = 0;
        let mut accum_x: i32 = 0;
        let mut accum_y: i32 = 0;
        let mut last_x_dir: i32 = 0;
        let mut last_y_dir: i32 = 0;

        for i in 1..self.samples.len() {
            let prev = self.samples[i - 1];
            let curr = self.samples[i];
            let dx = curr.x - prev.x;
            let dy = curr.y - prev.y;

            accum_x += dx;
            if accum_x.abs() >= MIN_SEGMENT_PX {
                let dir = accum_x.signum();
                if last_x_dir != 0 && dir != last_x_dir {
                    x_reversals += 1;
                }
                last_x_dir = dir;
                total_x_travel += accum_x.abs();
                accum_x = 0;
            }

            accum_y += dy;
            if accum_y.abs() >= MIN_SEGMENT_PX {
                let dir = accum_y.signum();
                if last_y_dir != 0 && dir != last_y_dir {
                    y_reversals += 1;
                }
                last_y_dir = dir;
                total_y_travel += accum_y.abs();
                accum_y = 0;
            }
        }

        // Measure recent velocity over a >= 12 ms window to avoid sub-ms timestamp noise.
        let latest = *self.samples.back()?;
        let mut peak_speed = 0.0_f32;
        let mut recent_dx = 0_i32;
        let mut recent_dist = 0.0_f32;
        for sample in self.samples.iter().rev().skip(1) {
            let dt_ms = latest.at.saturating_duration_since(sample.at).as_millis() as f32;
            if dt_ms < 12.0 {
                continue;
            }
            let dx = latest.x - sample.x;
            let dy = latest.y - sample.y;
            let dist = ((dx * dx + dy * dy) as f32).sqrt();
            let speed = dist / (dt_ms / 1000.0);
            if speed > peak_speed {
                peak_speed = speed;
                recent_dx = dx;
                recent_dist = dist;
            }
            if dt_ms >= 90.0 {
                break;
            }
        }

        let total_travel = total_x_travel + total_y_travel;
        let reversals = x_reversals + y_reversals;

        let intensity = if reversals >= 1 && total_travel >= MIN_SHAKE_TRAVEL_PX {
            let travel_factor =
                ((total_travel - MIN_SHAKE_TRAVEL_PX) as f32 / 260.0).clamp(0.0, 1.0);
            let rev_boost = (reversals as f32 * 0.22).min(0.55);
            let speed_boost = ((peak_speed - 500.0) / 2200.0).clamp(0.0, 0.25);
            (0.28 + travel_factor * 0.35 + rev_boost + speed_boost).clamp(0.25, 1.0)
        } else if peak_speed >= MIN_FLICK_SPEED_PX_PER_SEC
            && recent_dist >= MIN_FLICK_DELTA_PX as f32
        {
            let speed_factor =
                ((peak_speed - MIN_FLICK_SPEED_PX_PER_SEC) / 1800.0).clamp(0.0, 1.0);
            (0.20 + speed_factor * 0.55).clamp(0.20, 0.80)
        } else {
            return None;
        };

        let direction = if recent_dx != 0 {
            recent_dx.signum() as f32
        } else if last_x_dir != 0 {
            last_x_dir as f32
        } else if last_y_dir != 0 {
            last_y_dir as f32 * 0.5
        } else {
            1.0
        };

        self.last_emit = Some(at);
        Some(WindowShakePayload {
            direction: direction.clamp(-1.0, 1.0),
            intensity,
        })
    }
}

/// Checks whether a window coordinate looks like Windows' iconic minimized sentinel (-32000, -32000).
pub fn is_iconic_minimize_position(x: i32, y: i32) -> bool {
    x <= -30_000 && y <= -30_000
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn slow_drag_does_not_trigger_shake() {
        let mut detector = ShakeDetector::new();
        let t0 = Instant::now();
        for i in 0..10 {
            let res = detector.record_move(t0 + Duration::from_millis(i * 40), (i * 8) as i32, 100);
            assert!(res.is_none(), "slow drag step {i} should not emit shake");
        }
    }

    #[test]
    fn back_and_forth_shake_emits_and_throttles() {
        let mut detector = ShakeDetector::new();
        let t0 = Instant::now();
        assert!(detector.record_move(t0, 200, 200).is_none());
        // Single moderate drag step does not falsely emit.
        assert!(detector
            .record_move(t0 + Duration::from_millis(35), 240, 200)
            .is_none());
        // Reversing direction triggers shake immediately.
        let hit = detector.record_move(t0 + Duration::from_millis(70), 190, 200);
        let payload = hit.expect("reversal shake should emit payload");
        assert!(payload.intensity >= 0.25 && payload.intensity <= 1.0);
        assert_eq!(payload.direction, -1.0);

        // Immediate follow-up within throttle window must be suppressed.
        let throttled = detector.record_move(t0 + Duration::from_millis(105), 250, 200);
        assert!(throttled.is_none());

        // After throttle window passes, another reversal emits again.
        let next = detector.record_move(t0 + Duration::from_millis(200), 180, 200);
        assert!(next.is_some());
    }

    #[test]
    fn vigorous_flick_emits_slosh() {
        let mut detector = ShakeDetector::new();
        let t0 = Instant::now();
        assert!(detector.record_move(t0, 200, 200).is_none());
        let flick = detector.record_move(t0 + Duration::from_millis(25), 290, 200);
        let payload = flick.expect("vigorous flick should emit slosh");
        assert_eq!(payload.direction, 1.0);
        assert!(payload.intensity >= 0.20 && payload.intensity <= 0.80);
    }

    #[test]
    fn small_quick_wiggle_triggers_slosh() {
        let mut detector = ShakeDetector::new();
        let t0 = Instant::now();
        assert!(detector.record_move(t0, 300, 200).is_none());
        assert!(detector
            .record_move(t0 + Duration::from_millis(35), 318, 200)
            .is_none());
        let wiggle = detector.record_move(t0 + Duration::from_millis(70), 300, 200);
        let payload = wiggle.expect("small quick reversal should trigger visible slosh");
        assert_eq!(payload.direction, -1.0);
        assert!(payload.intensity >= 0.25 && payload.intensity <= 1.0);
    }

    #[test]
    fn minimize_teleport_is_ignored_and_resets_history() {
        let mut detector = ShakeDetector::new();
        let t0 = Instant::now();
        let _ = detector.record_move(t0, 300, 300);
        assert!(detector
            .record_move(t0 + Duration::from_millis(20), -32000, -32000)
            .is_none());
        assert!(is_iconic_minimize_position(-32000, -32000));
        assert!(!is_iconic_minimize_position(-1920, 0));
    }
}
