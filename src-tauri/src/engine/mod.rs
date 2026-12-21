pub mod failsafe;
pub mod guard;
pub mod timing;

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::{self, JoinHandle};
use std::time::{Duration, Instant};

use rand::rng;
use serde::{Deserialize, Serialize};

use crate::config::{
    validate_clicker_config, ActionKind, AppSettings, ClickType, ClickerConfig, KeyMode,
    RepeatMode, TargetMode,
};
use crate::engine::failsafe::{is_in_failsafe_corner, should_trigger_failsafe};
use crate::engine::guard::{InputGuard, TimerResolutionGuard};
use crate::engine::timing::{
    compute_next_delay_us, duration_config_to_std, hybrid_sleep_interruptible, SleepOutcome,
    DOUBLE_CLICK_GAP,
};
use crate::platform::InputBackend;

/// Minimum interval between UI status updates (~12.5 Hz) so high CPS never
/// floods or stalls the WebView.
pub const STATUS_EMIT_INTERVAL: Duration = Duration::from_millis(80);
const HOLD_POLL_INTERVAL: Duration = Duration::from_millis(15);

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum EngineState {
    Idle,
    Running,
    Holding,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct EngineStatusPayload {
    pub state: EngineState,
    pub clicks: u64,
    pub elapsed_ms: u64,
    pub actual_cps: f64,
    pub notice: Option<String>,
    pub last_stop_reason: Option<String>,
}

impl Default for EngineStatusPayload {
    fn default() -> Self {
        Self {
            state: EngineState::Idle,
            clicks: 0,
            elapsed_ms: 0,
            actual_cps: 0.0,
            notice: None,
            last_stop_reason: None,
        }
    }
}

struct EngineInner {
    status: EngineStatusPayload,
    worker: Option<JoinHandle<()>>,
}

type StatusCallback = Arc<dyn Fn(EngineStatusPayload) + Send + Sync + 'static>;

pub struct ClickerEngine {
    backend: Arc<dyn InputBackend>,
    stop_flag: Arc<AtomicBool>,
    inner: Arc<Mutex<EngineInner>>,
    on_status: StatusCallback,
}

impl ClickerEngine {
    pub fn new(backend: Arc<dyn InputBackend>, on_status: StatusCallback) -> Self {
        Self {
            backend,
            stop_flag: Arc::new(AtomicBool::new(false)),
            inner: Arc::new(Mutex::new(EngineInner {
                status: EngineStatusPayload::default(),
                worker: None,
            })),
            on_status,
        }
    }

    pub fn status(&self) -> EngineStatusPayload {
        self.inner.lock().unwrap().status.clone()
    }

    pub fn is_active(&self) -> bool {
        self.inner.lock().unwrap().status.state != EngineState::Idle
    }

    pub fn toggle(&self, config: ClickerConfig, settings: AppSettings) -> Result<bool, String> {
        if self.is_active() {
            self.stop("Stopped by hotkey");
            Ok(false)
        } else {
            self.start(config, settings)?;
            Ok(true)
        }
    }

    pub fn start(&self, config: ClickerConfig, settings: AppSettings) -> Result<(), String> {
        let perms = self.backend.permission_status();
        if perms.requires_accessibility && !perms.accessibility_granted {
            return Err(
                "Accessibility permission is required on macOS before clicking can start."
                    .to_string(),
            );
        }

        validate_clicker_config(&config).map_err(|e| e.to_string())?;

        // Reap any previously finished worker handle cleanly.
        let mut inner = self.inner.lock().unwrap();
        if inner.status.state != EngineState::Idle {
            return Ok(());
        }
        if let Some(handle) = inner.worker.take() {
            drop(inner);
            let _ = handle.join();
            inner = self.inner.lock().unwrap();
            if inner.status.state != EngineState::Idle {
                return Ok(());
            }
        }

        let start_notice = if settings.fail_safe_enabled {
            match (
                self.backend.cursor_position(),
                self.backend.primary_screen_bounds(),
            ) {
                (Ok(cursor), Ok(bounds))
                    if is_in_failsafe_corner(
                        cursor,
                        bounds,
                        settings.fail_safe_corner,
                        settings.fail_safe_tolerance_px,
                    ) =>
                {
                    Some(
                        "Started inside fail-safe corner — move cursor out within 300 ms."
                            .to_string(),
                    )
                }
                _ => None,
            }
        } else {
            None
        };

        let initial_state = if config.is_hold_action() {
            EngineState::Holding
        } else {
            EngineState::Running
        };

        self.stop_flag.store(false, Ordering::SeqCst);

        let initial_status = EngineStatusPayload {
            state: initial_state,
            clicks: 0,
            elapsed_ms: 0,
            actual_cps: 0.0,
            notice: start_notice.clone(),
            last_stop_reason: None,
        };
        inner.status = initial_status.clone();
        (self.on_status)(initial_status);

        let backend = Arc::clone(&self.backend);
        let stop_flag = Arc::clone(&self.stop_flag);
        let inner_ref = Arc::clone(&self.inner);
        let on_status = Arc::clone(&self.on_status);

        let handle = thread::Builder::new()
            .name("fluidclicker-worker".to_string())
            .spawn(move || {
                run_worker(
                    backend,
                    stop_flag,
                    inner_ref,
                    on_status,
                    config,
                    settings,
                    start_notice,
                );
            })
            .map_err(|e| format!("Failed to spawn clicker worker thread: {e}"))?;

        inner.worker = Some(handle);
        Ok(())
    }

    pub fn stop(&self, _reason: &str) {
        self.stop_flag.store(true, Ordering::SeqCst);
    }

    pub fn stop_and_join(&self, _reason: &str) {
        self.stop_flag.store(true, Ordering::SeqCst);
        let handle = self.inner.lock().unwrap().worker.take();
        if let Some(h) = handle {
            let _ = h.join();
        }
    }
}

fn calc_actual_cps(timestamps: &mut VecDeque<Instant>, now: Instant) -> f64 {
    let window = Duration::from_secs(1);
    while let Some(&front) = timestamps.front() {
        if now.duration_since(front) > window {
            timestamps.pop_front();
        } else {
            break;
        }
    }
    timestamps.len() as f64
}

fn emit_status(
    inner: &Arc<Mutex<EngineInner>>,
    on_status: &StatusCallback,
    payload: EngineStatusPayload,
) {
    if let Ok(mut guard) = inner.lock() {
        guard.status = payload.clone();
    }
    on_status(payload);
}

fn run_worker(
    backend: Arc<dyn InputBackend>,
    stop_flag: Arc<AtomicBool>,
    inner: Arc<Mutex<EngineInner>>,
    on_status: StatusCallback,
    config: ClickerConfig,
    settings: AppSettings,
    start_notice: Option<String>,
) {
    let _timer_guard = TimerResolutionGuard::new(Arc::clone(&backend));
    let mut input_guard = InputGuard::new(Arc::clone(&backend));

    let started = Instant::now();
    let mut last_emit = Instant::now();
    let mut clicks: u64 = 0;
    let mut timestamps: VecDeque<Instant> = VecDeque::with_capacity(1024);
    let mut stop_reason = "Stopped by user".to_string();

    let primary_bounds = backend.primary_screen_bounds().ok();
    let duration_limit = match config.repeat.mode {
        RepeatMode::Duration => Some(duration_config_to_std(&config.repeat.duration)),
        _ => None,
    };
    let target_coords = match config.target.mode {
        TargetMode::Fixed => Some((config.target.x, config.target.y)),
        TargetMode::Cursor => None,
    };

    let mut check_failsafe = || -> bool {
        let Some(bounds) = primary_bounds else {
            return false;
        };
        if !settings.fail_safe_enabled {
            return false;
        }
        if let Ok(cursor) = backend.cursor_position() {
            should_trigger_failsafe(started.elapsed(), cursor, bounds, &settings)
        } else {
            false
        }
    };

    if config.is_hold_action() {
        let press_res = match config.action.kind {
            ActionKind::MouseHold => input_guard.press_mouse(config.action.button, target_coords, 1),
            ActionKind::KeyPress => input_guard.press_key(&config.action.key_code),
            ActionKind::MouseClick => Ok(()),
        };

        if let Err(err) = press_res {
            stop_reason = err.to_string();
        } else {
            loop {
                if stop_flag.load(Ordering::Relaxed) {
                    stop_reason = "Stopped by user".to_string();
                    break;
                }
                if let Some(limit) = duration_limit {
                    if started.elapsed() >= limit {
                        stop_reason = "Duration limit reached".to_string();
                        break;
                    }
                }
                if check_failsafe() {
                    stop_reason = "Stopped by corner fail-safe".to_string();
                    break;
                }

                if last_emit.elapsed() >= STATUS_EMIT_INTERVAL {
                    let payload = EngineStatusPayload {
                        state: EngineState::Holding,
                        clicks: 0,
                        elapsed_ms: started.elapsed().as_millis() as u64,
                        actual_cps: 0.0,
                        notice: start_notice.clone(),
                        last_stop_reason: None,
                    };
                    emit_status(&inner, &on_status, payload);
                    last_emit = Instant::now();
                }

                thread::sleep(HOLD_POLL_INTERVAL);
            }
        }
    } else {
        let count_limit = match config.repeat.mode {
            RepeatMode::Count => Some(config.repeat.count),
            _ => None,
        };
        let mut r = rng();

        'outer: loop {
            if stop_flag.load(Ordering::Relaxed) {
                stop_reason = "Stopped by user".to_string();
                break;
            }
            if let Some(limit) = duration_limit {
                if started.elapsed() >= limit {
                    stop_reason = "Duration limit reached".to_string();
                    break;
                }
            }
            if let Some(max_count) = count_limit {
                if clicks >= max_count {
                    stop_reason = "Completed target count".to_string();
                    break;
                }
            }
            if check_failsafe() {
                stop_reason = "Stopped by corner fail-safe".to_string();
                break;
            }

            let action_res: Result<bool, String> = match config.action.kind {
                ActionKind::MouseClick => {
                    let button = config.action.button;
                    if config.action.click_type == ClickType::Double {
                        let first = input_guard
                            .press_mouse(button, target_coords, 1)
                            .and_then(|_| input_guard.release_mouse_with_state(1));
                        if let Err(err) = first {
                            Err(err.to_string())
                        } else {
                            match hybrid_sleep_interruptible(
                                DOUBLE_CLICK_GAP,
                                &stop_flag,
                                &mut check_failsafe,
                            ) {
                                SleepOutcome::Stopped => {
                                    stop_reason = "Stopped by user".to_string();
                                    Ok(false)
                                }
                                SleepOutcome::FailSafe => {
                                    stop_reason = "Stopped by corner fail-safe".to_string();
                                    Ok(false)
                                }
                                SleepOutcome::Completed => input_guard
                                    .press_mouse(button, target_coords, 2)
                                    .and_then(|_| input_guard.release_mouse_with_state(2))
                                    .map(|_| true)
                                    .map_err(|e| e.to_string()),
                            }
                        }
                    } else {
                        input_guard
                            .press_mouse(button, target_coords, 1)
                            .and_then(|_| input_guard.release_mouse_with_state(1))
                            .map(|_| true)
                            .map_err(|e| e.to_string())
                    }
                }
                ActionKind::KeyPress if config.action.key_mode == KeyMode::Tap => {
                    let tap_dur = Duration::from_millis(config.action.key_tap_duration_ms.max(1) as u64);
                    if let Err(err) = input_guard.press_key(&config.action.key_code) {
                        Err(err.to_string())
                    } else {
                        let outcome =
                            hybrid_sleep_interruptible(tap_dur, &stop_flag, &mut check_failsafe);
                        let rel = input_guard.release_key_checked();
                        if let Err(err) = rel {
                            Err(err.to_string())
                        } else {
                            match outcome {
                                SleepOutcome::Stopped => {
                                    stop_reason = "Stopped by user".to_string();
                                    Ok(false)
                                }
                                SleepOutcome::FailSafe => {
                                    stop_reason = "Stopped by corner fail-safe".to_string();
                                    Ok(false)
                                }
                                SleepOutcome::Completed => Ok(true),
                            }
                        }
                    }
                }
                _ => Ok(false),
            };

            match action_res {
                Ok(true) => {
                    clicks += 1;
                    let now = Instant::now();
                    timestamps.push_back(now);

                    if last_emit.elapsed() >= STATUS_EMIT_INTERVAL {
                        let cps = calc_actual_cps(&mut timestamps, now);
                        let payload = EngineStatusPayload {
                            state: EngineState::Running,
                            clicks,
                            elapsed_ms: started.elapsed().as_millis() as u64,
                            actual_cps: cps,
                            notice: start_notice.clone(),
                            last_stop_reason: None,
                        };
                        emit_status(&inner, &on_status, payload);
                        last_emit = now;
                    }
                }
                Ok(false) => break 'outer,
                Err(msg) => {
                    stop_reason = msg;
                    break 'outer;
                }
            }

            if let Some(max_count) = count_limit {
                if clicks >= max_count {
                    stop_reason = "Completed target count".to_string();
                    break;
                }
            }

            let delay_us = compute_next_delay_us(&config, &settings, &mut r);
            match hybrid_sleep_interruptible(
                Duration::from_micros(delay_us),
                &stop_flag,
                &mut check_failsafe,
            ) {
                SleepOutcome::Completed => {}
                SleepOutcome::Stopped => {
                    stop_reason = "Stopped by user".to_string();
                    break;
                }
                SleepOutcome::FailSafe => {
                    stop_reason = "Stopped by corner fail-safe".to_string();
                    break;
                }
            }
        }
    }

    // Explicitly drop guards before announcing Idle so OS inputs are guaranteed released.
    drop(input_guard);
    drop(_timer_guard);

    let final_elapsed = started.elapsed();
    let final_cps = if config.is_hold_action() {
        0.0
    } else {
        calc_actual_cps(&mut timestamps, Instant::now())
    };
    let final_payload = EngineStatusPayload {
        state: EngineState::Idle,
        clicks,
        elapsed_ms: final_elapsed.as_millis() as u64,
        actual_cps: final_cps,
        notice: None,
        last_stop_reason: Some(stop_reason),
    };
    emit_status(&inner, &on_status, final_payload);
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::config::{AppStore, DurationConfig, JitterMode, MouseButton, SpeedMode};
    use crate::platform::stub::StubBackend;

    #[test]
    fn repeat_n_times_executes_exact_count_and_stops() {
        let backend = Arc::new(StubBackend::new());
        let events = Arc::new(Mutex::new(Vec::<EngineStatusPayload>::new()));
        let events_cb = Arc::clone(&events);

        let engine = ClickerEngine::new(
            Arc::clone(&backend) as Arc<dyn InputBackend>,
            Arc::new(move |status| events_cb.lock().unwrap().push(status)),
        );

        let mut cfg = AppStore::default().draft_config;
        cfg.speed_mode = SpeedMode::Cps;
        cfg.cps = 100.0;
        cfg.jitter.mode = JitterMode::Off;
        cfg.repeat.mode = RepeatMode::Count;
        cfg.repeat.count = 5;

        let settings = AppSettings::default();
        engine.start(cfg, settings).unwrap();
        // Wait for worker completion.
        let deadline = Instant::now() + Duration::from_secs(3);
        while engine.is_active() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(10));
        }
        engine.stop_and_join("test done");

        let (downs, ups, _, _) = backend.counts();
        assert_eq!(downs, 5);
        assert_eq!(ups, 5);

        let final_status = engine.status();
        assert_eq!(final_status.state, EngineState::Idle);
        assert_eq!(final_status.clicks, 5);
        assert_eq!(
            final_status.last_stop_reason.as_deref(),
            Some("Completed target count")
        );
    }

    #[test]
    fn stop_after_duration_stops_cleanly() {
        let backend = Arc::new(StubBackend::new());
        let engine = ClickerEngine::new(
            Arc::clone(&backend) as Arc<dyn InputBackend>,
            Arc::new(|_| {}),
        );

        let mut cfg = AppStore::default().draft_config;
        cfg.speed_mode = SpeedMode::Cps;
        cfg.cps = 20.0;
        cfg.jitter.mode = JitterMode::Off;
        cfg.repeat.mode = RepeatMode::Duration;
        cfg.repeat.duration = DurationConfig {
            hours: 0,
            minutes: 0,
            seconds: 1,
        };

        engine.start(cfg, AppSettings::default()).unwrap();
        let deadline = Instant::now() + Duration::from_secs(3);
        while engine.is_active() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(20));
        }
        engine.stop_and_join("test done");

        let status = engine.status();
        assert_eq!(status.state, EngineState::Idle);
        assert!(status.clicks >= 1);
        assert_eq!(
            status.last_stop_reason.as_deref(),
            Some("Duration limit reached")
        );
    }

    #[test]
    fn failsafe_corner_stops_running_engine_after_grace_period() {
        let backend = Arc::new(StubBackend::new());
        backend.set_cursor(0, 0); // Top-left corner
        let engine = ClickerEngine::new(
            Arc::clone(&backend) as Arc<dyn InputBackend>,
            Arc::new(|_| {}),
        );

        let mut cfg = AppStore::default().draft_config;
        cfg.speed_mode = SpeedMode::Cps;
        cfg.cps = 20.0;
        cfg.jitter.mode = JitterMode::Off;
        cfg.repeat.mode = RepeatMode::Infinite;

        let mut settings = AppSettings::default();
        settings.fail_safe_enabled = true;

        engine.start(cfg, settings).unwrap();
        let deadline = Instant::now() + Duration::from_secs(2);
        while engine.is_active() && Instant::now() < deadline {
            thread::sleep(Duration::from_millis(15));
        }
        engine.stop_and_join("test done");

        let status = engine.status();
        assert_eq!(status.state, EngineState::Idle);
        assert_eq!(
            status.last_stop_reason.as_deref(),
            Some("Stopped by corner fail-safe")
        );
    }

    #[test]
    fn raii_input_guard_releases_mouse_and_key_on_panic() {
        let backend = Arc::new(StubBackend::new());
        let backend_trait: Arc<dyn InputBackend> = backend.clone();

        let panicked = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
            let mut guard = InputGuard::new(backend_trait);
            guard.press_mouse(MouseButton::Left, None, 1).unwrap();
            guard.press_key("Space").unwrap();
            panic!("simulated crash while holding inputs");
        }));

        assert!(panicked.is_err());
        let (md, mu, kd, ku) = backend.counts();
        assert_eq!(md, 1);
        assert_eq!(mu, 1, "InputGuard::drop must release held mouse button on panic");
        assert_eq!(kd, 1);
        assert_eq!(ku, 1, "InputGuard::drop must release held key on panic");
    }
}
