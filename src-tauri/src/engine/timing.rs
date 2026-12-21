use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, Instant};

use rand::Rng;

use crate::config::{
    AppSettings, ClickerConfig, DurationConfig, IntervalConfig, JitterMode, SpeedMode,
    DEFAULT_MAX_CPS_LOCKED, DEFAULT_MAX_CPS_UNLOCKED, MIN_ALLOWED_CPS_CAP,
};

pub const CHUNK_SLEEP_MAX: Duration = Duration::from_millis(15);
pub const SPIN_THRESHOLD: Duration = Duration::from_millis(2);
pub const DOUBLE_CLICK_GAP: Duration = Duration::from_millis(35);

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SleepOutcome {
    Completed,
    Stopped,
    FailSafe,
}

pub fn interval_to_ms(interval: &IntervalConfig) -> u64 {
    (interval.hours as u64)
        .saturating_mul(3_600_000)
        .saturating_add((interval.minutes as u64).saturating_mul(60_000))
        .saturating_add((interval.seconds as u64).saturating_mul(1_000))
        .saturating_add(interval.ms as u64)
}

pub fn ms_to_interval(total_ms: u64) -> IntervalConfig {
    let hours = (total_ms / 3_600_000).min(u32::MAX as u64) as u32;
    let rem = total_ms % 3_600_000;
    let minutes = (rem / 60_000) as u32;
    let rem = rem % 60_000;
    let seconds = (rem / 1_000) as u32;
    let ms = (rem % 1_000) as u32;
    IntervalConfig {
        hours,
        minutes,
        seconds,
        ms,
    }
}

pub fn effective_max_cps(settings: &AppSettings) -> u32 {
    let ceiling = if settings.high_speed_unlocked {
        DEFAULT_MAX_CPS_UNLOCKED
    } else {
        DEFAULT_MAX_CPS_LOCKED
    };
    settings.custom_max_cps.clamp(MIN_ALLOWED_CPS_CAP, ceiling)
}

pub fn min_delay_us(settings: &AppSettings) -> u64 {
    let max_cps = effective_max_cps(settings) as f64;
    (1_000_000.0 / max_cps).ceil().max(1_000.0) as u64
}

pub fn interval_ms_to_cps(total_ms: u64) -> f64 {
    if total_ms == 0 {
        return DEFAULT_MAX_CPS_UNLOCKED as f64;
    }
    let raw = 1000.0 / total_ms as f64;
    (raw * 100.0).round() / 100.0
}

pub fn cps_to_interval_ms(cps: f64, max_cps: u32) -> u64 {
    if !cps.is_finite() || cps <= 0.0 {
        return 1_000;
    }
    let clamped = cps.min(max_cps.max(1) as f64);
    (1000.0 / clamped).round().max(1.0) as u64
}

pub fn duration_config_to_std(duration: &DurationConfig) -> Duration {
    let secs = (duration.hours as u64)
        .saturating_mul(3600)
        .saturating_add((duration.minutes as u64).saturating_mul(60))
        .saturating_add(duration.seconds as u64);
    Duration::from_secs(secs)
}

pub fn base_delay_us(config: &ClickerConfig, settings: &AppSettings) -> u64 {
    let floor_us = min_delay_us(settings);
    let raw_us = match config.speed_mode {
        SpeedMode::Interval => interval_to_ms(&config.interval).saturating_mul(1_000),
        SpeedMode::Cps => {
            if !config.cps.is_finite() || config.cps <= 0.0 {
                1_000_000
            } else {
                (1_000_000.0 / config.cps).round() as u64
            }
        }
    };
    raw_us.max(floor_us)
}

pub fn compute_next_delay_us<R: Rng>(
    config: &ClickerConfig,
    settings: &AppSettings,
    rng: &mut R,
) -> u64 {
    let floor_us = min_delay_us(settings);
    let base = base_delay_us(config, settings) as i128;

    let sampled = match config.jitter.mode {
        JitterMode::Off => base,
        JitterMode::Symmetric => {
            let spread = (config.jitter.plus_minus_ms as i128).saturating_mul(1_000);
            if spread <= 0 {
                base
            } else {
                let low = base.saturating_sub(spread).max(0);
                let high = base.saturating_add(spread);
                if low >= high {
                    low
                } else {
                    rng.random_range(low..=high)
                }
            }
        }
        JitterMode::Range => {
            let a = (config.jitter.min_ms as i128).saturating_mul(1_000);
            let b = (config.jitter.max_ms as i128).saturating_mul(1_000);
            let (low, high) = if a <= b { (a, b) } else { (b, a) };
            if low >= high {
                low
            } else {
                rng.random_range(low..=high)
            }
        }
    };

    sampled.max(floor_us as i128).clamp(0, u64::MAX as i128) as u64
}

/// Hybrid interruptible wait: sleeps in short chunks (<= 15 ms) so stop and
/// fail-safe checks stay responsive, then performs a brief spin loop during
/// the final ~2 ms for sub-millisecond timing accuracy.
pub fn hybrid_sleep_interruptible(
    duration: Duration,
    stop_flag: &AtomicBool,
    check_failsafe: &mut impl FnMut() -> bool,
) -> SleepOutcome {
    let deadline = Instant::now() + duration;

    loop {
        if stop_flag.load(Ordering::Relaxed) {
            return SleepOutcome::Stopped;
        }
        if check_failsafe() {
            return SleepOutcome::FailSafe;
        }

        let now = Instant::now();
        if now >= deadline {
            return SleepOutcome::Completed;
        }

        let remaining = deadline - now;
        if remaining > SPIN_THRESHOLD {
            let sleep_for = (remaining - SPIN_THRESHOLD).min(CHUNK_SLEEP_MAX);
            std::thread::sleep(sleep_for);
        } else {
            std::hint::spin_loop();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{AppStore, JitterConfig};
    use rand::rngs::StdRng;
    use rand::SeedableRng;

    #[test]
    fn interval_and_ms_round_trip() {
        let interval = IntervalConfig {
            hours: 2,
            minutes: 15,
            seconds: 30,
            ms: 250,
        };
        let total = interval_to_ms(&interval);
        assert_eq!(total, 2 * 3_600_000 + 15 * 60_000 + 30_000 + 250);
        assert_eq!(ms_to_interval(total), interval);
        assert_eq!(ms_to_interval(0), IntervalConfig { hours: 0, minutes: 0, seconds: 0, ms: 0 });
    }

    #[test]
    fn cps_conversions_handle_edges_and_rounding() {
        assert_eq!(interval_ms_to_cps(40), 25.0);
        assert_eq!(interval_ms_to_cps(100), 10.0);
        assert_eq!(interval_ms_to_cps(0), 1000.0);
        assert_eq!(cps_to_interval_ms(25.0, 100), 40);
        assert_eq!(cps_to_interval_ms(25.5, 100), 39);
        assert_eq!(cps_to_interval_ms(500.0, 100), 10);
        assert_eq!(cps_to_interval_ms(500.0, 1000), 2);
        assert_eq!(cps_to_interval_ms(-10.0, 100), 1000);
        assert_eq!(cps_to_interval_ms(f64::NAN, 100), 1000);
    }

    #[test]
    fn jitter_clamps_to_locked_and_unlocked_caps() {
        let mut cfg = AppStore::default().draft_config;
        let mut settings = AppSettings::default();
        settings.custom_max_cps = 50; // 20 ms minimum
        settings.high_speed_unlocked = false;

        let mut rng = StdRng::seed_from_u64(42);
        cfg.speed_mode = SpeedMode::Cps;
        cfg.cps = 50.0;
        cfg.jitter = JitterConfig {
            mode: JitterMode::Symmetric,
            plus_minus_ms: 500, // huge jitter would go negative without clamp
            min_ms: 0,
            max_ms: 0,
        };
        for _ in 0..200 {
            let d = compute_next_delay_us(&cfg, &settings, &mut rng);
            assert!(d >= 20_000, "expected >= 20000 us, got {d}");
        }

        // Range jitter with reversed min > max still produces valid clamped delays.
        cfg.jitter = JitterConfig {
            mode: JitterMode::Range,
            plus_minus_ms: 0,
            min_ms: 35,
            max_ms: 15,
        };
        for _ in 0..200 {
            let d = compute_next_delay_us(&cfg, &settings, &mut rng);
            assert!(d >= 20_000 && d <= 35_000, "unexpected range delay {d}");
        }

        // Unlocking high speed allows down to 1 ms (1000 us).
        settings.high_speed_unlocked = true;
        settings.custom_max_cps = 1000;
        cfg.cps = 1000.0;
        cfg.jitter.mode = JitterMode::Off;
        assert_eq!(compute_next_delay_us(&cfg, &settings, &mut rng), 1_000);
    }
}
