use std::collections::HashSet;
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use chrono::Utc;
use serde::{Deserialize, Serialize};
use thiserror::Error;
use uuid::Uuid;

pub const CURRENT_SCHEMA_VERSION: u32 = 1;
pub const MAX_IMPORT_BYTES: usize = 5 * 1024 * 1024;
pub const EXPORT_FORMAT_TAG: &str = "fluidclicker-profiles";
pub const DEFAULT_MAX_CPS_LOCKED: u32 = 100;
pub const DEFAULT_MAX_CPS_UNLOCKED: u32 = 1000;
pub const MIN_ALLOWED_CPS_CAP: u32 = 10;

pub const BUILTIN_COOKIE_CLICKER_ID: &str = "builtin-cookie-clicker";
pub const BUILTIN_ROBLOX_RAPID_ID: &str = "builtin-roblox-rapid";
pub const BUILTIN_ROBLOX_ANTI_AFK_ID: &str = "builtin-roblox-anti-afk";

#[derive(Error, Debug)]
pub enum ConfigError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),
    #[error("JSON error: {0}")]
    Json(#[from] serde_json::Error),
    #[error("Unsupported schema version: {0}")]
    UnsupportedSchemaVersion(u32),
    #[error("Invalid profile bundle format (expected '{EXPORT_FORMAT_TAG}')")]
    InvalidFormat,
    #[error("Import file exceeds maximum allowed size ({MAX_IMPORT_BYTES} bytes)")]
    ImportTooLarge,
    #[error("Validation failed: {0}")]
    Validation(String),
    #[error("Profile not found: {0}")]
    ProfileNotFound(String),
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum SpeedMode {
    Interval,
    Cps,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct IntervalConfig {
    pub hours: u32,
    pub minutes: u32,
    pub seconds: u32,
    pub ms: u32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum JitterMode {
    Off,
    Symmetric,
    Range,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct JitterConfig {
    pub mode: JitterMode,
    pub plus_minus_ms: u32,
    pub min_ms: u32,
    pub max_ms: u32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ActionKind {
    MouseClick,
    MouseHold,
    KeyPress,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum MouseButton {
    Left,
    Right,
    Middle,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ClickType {
    Single,
    Double,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum KeyMode {
    Tap,
    Hold,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct ActionConfig {
    pub kind: ActionKind,
    pub button: MouseButton,
    pub click_type: ClickType,
    pub key_code: String,
    pub key_label: String,
    pub key_mode: KeyMode,
    pub key_tap_duration_ms: u32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum TargetMode {
    Cursor,
    Fixed,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct TargetConfig {
    pub mode: TargetMode,
    pub x: i32,
    pub y: i32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RepeatMode {
    Infinite,
    Count,
    Duration,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct DurationConfig {
    pub hours: u32,
    pub minutes: u32,
    pub seconds: u32,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
pub struct RepeatConfig {
    pub mode: RepeatMode,
    pub count: u64,
    pub duration: DurationConfig,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct ClickerConfig {
    pub speed_mode: SpeedMode,
    pub cps: f64,
    pub interval: IntervalConfig,
    pub jitter: JitterConfig,
    pub action: ActionConfig,
    pub target: TargetConfig,
    pub repeat: RepeatConfig,
}

impl ClickerConfig {
    pub fn is_hold_action(&self) -> bool {
        self.action.kind == ActionKind::MouseHold
            || (self.action.kind == ActionKind::KeyPress && self.action.key_mode == KeyMode::Hold)
    }
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum ThemeMode {
    System,
    Dark,
    Light,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum HotkeyMode {
    Toggle,
    Hold,
}

#[derive(Serialize, Deserialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum FailSafeCorner {
    TopLeft,
    TopRight,
    BottomLeft,
    BottomRight,
}

fn default_true() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct AppSettings {
    pub theme: ThemeMode,
    pub always_on_top: bool,
    pub minimize_to_tray: bool,
    pub hotkey: String,
    pub hotkey_mode: HotkeyMode,
    pub fail_safe_enabled: bool,
    pub fail_safe_corner: FailSafeCorner,
    pub fail_safe_tolerance_px: u32,
    pub custom_max_cps: u32,
    pub high_speed_unlocked: bool,
    #[serde(default = "default_true")]
    pub fluid_effect_enabled: bool,
}

pub fn default_hotkey() -> String {
    #[cfg(target_os = "macos")]
    {
        "CommandOrControl+Shift+C".to_string()
    }
    #[cfg(not(target_os = "macos"))]
    {
        "F6".to_string()
    }
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: ThemeMode::System,
            always_on_top: true,
            minimize_to_tray: false,
            hotkey: default_hotkey(),
            hotkey_mode: HotkeyMode::Toggle,
            fail_safe_enabled: true,
            fail_safe_corner: FailSafeCorner::TopLeft,
            fail_safe_tolerance_px: 4,
            custom_max_cps: DEFAULT_MAX_CPS_LOCKED,
            high_speed_unlocked: false,
            fluid_effect_enabled: true,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub created_at: String,
    pub updated_at: String,
    pub config: ClickerConfig,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct AppStore {
    pub schema_version: u32,
    pub last_active_profile_id: Option<String>,
    pub draft_config: ClickerConfig,
    pub settings: AppSettings,
    pub profiles: Vec<Profile>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct ProfileExportBundle {
    pub format: String,
    pub schema_version: u32,
    pub exported_at: String,
    pub profiles: Vec<Profile>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Eq)]
pub struct ImportReport {
    pub imported_count: usize,
    pub renamed: Vec<(String, String)>,
    pub imported_ids: Vec<String>,
}

fn preset_timestamp() -> String {
    "2026-01-01T00:00:00Z".to_string()
}

fn now_timestamp() -> String {
    Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

pub fn default_presets() -> Vec<Profile> {
    let ts = preset_timestamp();
    vec![
        Profile {
            id: BUILTIN_COOKIE_CLICKER_ID.to_string(),
            name: "Cookie Clicker".to_string(),
            created_at: ts.clone(),
            updated_at: ts.clone(),
            config: ClickerConfig {
                speed_mode: SpeedMode::Cps,
                cps: 25.0,
                interval: IntervalConfig {
                    hours: 0,
                    minutes: 0,
                    seconds: 0,
                    ms: 40,
                },
                jitter: JitterConfig {
                    mode: JitterMode::Symmetric,
                    plus_minus_ms: 5,
                    min_ms: 35,
                    max_ms: 45,
                },
                action: ActionConfig {
                    kind: ActionKind::MouseClick,
                    button: MouseButton::Left,
                    click_type: ClickType::Single,
                    key_code: "Space".to_string(),
                    key_label: "Space".to_string(),
                    key_mode: KeyMode::Tap,
                    key_tap_duration_ms: 25,
                },
                target: TargetConfig {
                    mode: TargetMode::Cursor,
                    x: 0,
                    y: 0,
                },
                repeat: RepeatConfig {
                    mode: RepeatMode::Infinite,
                    count: 100,
                    duration: DurationConfig {
                        hours: 0,
                        minutes: 5,
                        seconds: 0,
                    },
                },
            },
        },
        Profile {
            id: BUILTIN_ROBLOX_RAPID_ID.to_string(),
            name: "Roblox Rapid".to_string(),
            created_at: ts.clone(),
            updated_at: ts.clone(),
            config: ClickerConfig {
                speed_mode: SpeedMode::Cps,
                cps: 15.0,
                interval: IntervalConfig {
                    hours: 0,
                    minutes: 0,
                    seconds: 0,
                    ms: 67,
                },
                jitter: JitterConfig {
                    mode: JitterMode::Symmetric,
                    plus_minus_ms: 12,
                    min_ms: 55,
                    max_ms: 79,
                },
                action: ActionConfig {
                    kind: ActionKind::MouseClick,
                    button: MouseButton::Left,
                    click_type: ClickType::Single,
                    key_code: "Space".to_string(),
                    key_label: "Space".to_string(),
                    key_mode: KeyMode::Tap,
                    key_tap_duration_ms: 25,
                },
                target: TargetConfig {
                    mode: TargetMode::Cursor,
                    x: 0,
                    y: 0,
                },
                repeat: RepeatConfig {
                    mode: RepeatMode::Infinite,
                    count: 100,
                    duration: DurationConfig {
                        hours: 0,
                        minutes: 5,
                        seconds: 0,
                    },
                },
            },
        },
        Profile {
            id: BUILTIN_ROBLOX_ANTI_AFK_ID.to_string(),
            name: "Roblox Anti-AFK".to_string(),
            created_at: ts.clone(),
            updated_at: ts,
            config: ClickerConfig {
                speed_mode: SpeedMode::Interval,
                cps: 0.0167,
                interval: IntervalConfig {
                    hours: 0,
                    minutes: 1,
                    seconds: 0,
                    ms: 0,
                },
                jitter: JitterConfig {
                    mode: JitterMode::Symmetric,
                    plus_minus_ms: 5000,
                    min_ms: 55000,
                    max_ms: 65000,
                },
                action: ActionConfig {
                    kind: ActionKind::KeyPress,
                    button: MouseButton::Left,
                    click_type: ClickType::Single,
                    key_code: "Space".to_string(),
                    key_label: "Space".to_string(),
                    key_mode: KeyMode::Tap,
                    key_tap_duration_ms: 30,
                },
                target: TargetConfig {
                    mode: TargetMode::Cursor,
                    x: 0,
                    y: 0,
                },
                repeat: RepeatConfig {
                    mode: RepeatMode::Infinite,
                    count: 100,
                    duration: DurationConfig {
                        hours: 0,
                        minutes: 30,
                        seconds: 0,
                    },
                },
            },
        },
    ]
}

impl Default for AppStore {
    fn default() -> Self {
        let presets = default_presets();
        let draft_config = presets[0].config.clone();
        Self {
            schema_version: CURRENT_SCHEMA_VERSION,
            last_active_profile_id: Some(BUILTIN_COOKIE_CLICKER_ID.to_string()),
            draft_config,
            settings: AppSettings::default(),
            profiles: presets,
        }
    }
}

pub fn sanitize_settings(settings: &mut AppSettings) {
    settings.fail_safe_tolerance_px = settings.fail_safe_tolerance_px.clamp(1, 64);
    let upper = if settings.high_speed_unlocked {
        DEFAULT_MAX_CPS_UNLOCKED
    } else {
        DEFAULT_MAX_CPS_LOCKED
    };
    settings.custom_max_cps = settings.custom_max_cps.clamp(MIN_ALLOWED_CPS_CAP, upper);
    if settings.hotkey.trim().is_empty() {
        settings.hotkey = default_hotkey();
    }
}

pub fn validate_clicker_config(config: &ClickerConfig) -> Result<(), ConfigError> {
    if !config.cps.is_finite() || config.cps <= 0.0 || config.cps > 10_000.0 {
        return Err(ConfigError::Validation(
            "CPS must be a finite number greater than 0 and at most 10000.".to_string(),
        ));
    }

    if config.jitter.mode == JitterMode::Range && config.jitter.min_ms > config.jitter.max_ms {
        return Err(ConfigError::Validation(
            "Jitter range minimum cannot exceed maximum.".to_string(),
        ));
    }

    if config.action.kind == ActionKind::KeyPress {
        if config.action.key_code.trim().is_empty() {
            return Err(ConfigError::Validation(
                "Please record a key for Keyboard Key mode.".to_string(),
            ));
        }
        if config.action.key_mode == KeyMode::Tap
            && (config.action.key_tap_duration_ms == 0 || config.action.key_tap_duration_ms > 10_000)
        {
            return Err(ConfigError::Validation(
                "Key tap duration must be between 1 ms and 10000 ms.".to_string(),
            ));
        }
    }

    if !config.is_hold_action() && config.repeat.mode == RepeatMode::Count && config.repeat.count == 0
    {
        return Err(ConfigError::Validation(
            "Repeat count must be at least 1.".to_string(),
        ));
    }

    if config.repeat.mode == RepeatMode::Duration {
        let total_secs = config.repeat.duration.hours as u64 * 3600
            + config.repeat.duration.minutes as u64 * 60
            + config.repeat.duration.seconds as u64;
        if total_secs == 0 {
            return Err(ConfigError::Validation(
                "Stop-after duration must be at least 1 second.".to_string(),
            ));
        }
    }

    Ok(())
}

pub fn migrate_store_json(raw: &str) -> Result<AppStore, ConfigError> {
    let value: serde_json::Value = serde_json::from_str(raw)?;
    let version = value
        .get("schema_version")
        .and_then(|v| v.as_u64())
        .map(|v| v as u32)
        .unwrap_or(0);

    if version == 0 || version > CURRENT_SCHEMA_VERSION {
        return Err(ConfigError::UnsupportedSchemaVersion(version));
    }

    let mut store: AppStore = serde_json::from_value(value)?;
    store.schema_version = CURRENT_SCHEMA_VERSION;
    sanitize_settings(&mut store.settings);

    if let Err(_) = validate_clicker_config(&store.draft_config) {
        store.draft_config = default_presets()[0].config.clone();
    }

    // Keep only valid profiles and guarantee unique IDs.
    let mut seen_ids = HashSet::new();
    let mut valid_profiles = Vec::with_capacity(store.profiles.len());
    for mut profile in store.profiles {
        if profile.name.trim().is_empty() {
            continue;
        }
        if validate_clicker_config(&profile.config).is_err() {
            continue;
        }
        if profile.id.trim().is_empty() || !seen_ids.insert(profile.id.clone()) {
            profile.id = Uuid::new_v4().to_string();
            seen_ids.insert(profile.id.clone());
        }
        valid_profiles.push(profile);
    }
    store.profiles = valid_profiles;

    if let Some(ref active_id) = store.last_active_profile_id {
        if !store.profiles.iter().any(|p| &p.id == active_id) {
            store.last_active_profile_id = store.profiles.first().map(|p| p.id.clone());
        }
    }

    Ok(store)
}

pub fn save_store_atomic(path: &Path, store: &AppStore) -> Result<(), ConfigError> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }

    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    let pid = std::process::id();
    let file_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("config.json");
    let tmp_path = path.with_file_name(format!("{file_name}.tmp.{pid}.{nanos}"));

    let json = serde_json::to_vec_pretty(store)?;
    let write_result = (|| -> Result<(), std::io::Error> {
        let mut file = File::create(&tmp_path)?;
        file.write_all(&json)?;
        file.sync_all()?;
        Ok(())
    })();

    if let Err(err) = write_result {
        let _ = fs::remove_file(&tmp_path);
        return Err(ConfigError::Io(err));
    }

    // On Windows, renaming over an existing file can require removing destination first on older APIs,
    // though std::fs::rename uses MoveFileExW(MOVEFILE_REPLACE_EXISTING) in Rust std.
    if let Err(err) = fs::rename(&tmp_path, path) {
        let _ = fs::remove_file(&tmp_path);
        return Err(ConfigError::Io(err));
    }

    Ok(())
}

pub fn load_store_from_path(path: &Path) -> AppStore {
    if !path.exists() {
        let store = AppStore::default();
        let _ = save_store_atomic(path, &store);
        return store;
    }

    match fs::read_to_string(path) {
        Ok(raw) => match migrate_store_json(&raw) {
            Ok(store) => store,
            Err(_) => {
                let ts = Utc::now().format("%Y%m%d%H%M%S");
                let backup = path.with_file_name(format!("config.json.corrupt.{ts}"));
                let _ = fs::rename(path, backup);
                let store = AppStore::default();
                let _ = save_store_atomic(path, &store);
                store
            }
        },
        Err(_) => AppStore::default(),
    }
}

pub fn create_profile(
    store: &mut AppStore,
    name: &str,
    config: ClickerConfig,
) -> Result<Profile, ConfigError> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err(ConfigError::Validation(
            "Profile name cannot be empty.".to_string(),
        ));
    }
    validate_clicker_config(&config)?;

    let ts = now_timestamp();
    let profile = Profile {
        id: Uuid::new_v4().to_string(),
        name: trimmed.to_string(),
        created_at: ts.clone(),
        updated_at: ts,
        config: config.clone(),
    };
    store.profiles.push(profile.clone());
    store.last_active_profile_id = Some(profile.id.clone());
    store.draft_config = config;
    Ok(profile)
}

pub fn update_profile_config(
    store: &mut AppStore,
    profile_id: &str,
    config: ClickerConfig,
) -> Result<Profile, ConfigError> {
    validate_clicker_config(&config)?;
    let profile = store
        .profiles
        .iter_mut()
        .find(|p| p.id == profile_id)
        .ok_or_else(|| ConfigError::ProfileNotFound(profile_id.to_string()))?;
    profile.config = config.clone();
    profile.updated_at = now_timestamp();
    let updated = profile.clone();
    store.draft_config = config;
    store.last_active_profile_id = Some(updated.id.clone());
    Ok(updated)
}

pub fn rename_profile(
    store: &mut AppStore,
    profile_id: &str,
    new_name: &str,
) -> Result<Profile, ConfigError> {
    let trimmed = new_name.trim();
    if trimmed.is_empty() {
        return Err(ConfigError::Validation(
            "Profile name cannot be empty.".to_string(),
        ));
    }
    let profile = store
        .profiles
        .iter_mut()
        .find(|p| p.id == profile_id)
        .ok_or_else(|| ConfigError::ProfileNotFound(profile_id.to_string()))?;
    profile.name = trimmed.to_string();
    profile.updated_at = now_timestamp();
    Ok(profile.clone())
}

pub fn duplicate_profile(store: &mut AppStore, profile_id: &str) -> Result<Profile, ConfigError> {
    let source = store
        .profiles
        .iter()
        .find(|p| p.id == profile_id)
        .cloned()
        .ok_or_else(|| ConfigError::ProfileNotFound(profile_id.to_string()))?;

    let existing_names: HashSet<String> = store
        .profiles
        .iter()
        .map(|p| p.name.to_lowercase())
        .collect();
    let new_name = disambiguate_name(&format!("{} Copy", source.name), &existing_names);
    create_profile(store, &new_name, source.config)
}

pub fn delete_profile(store: &mut AppStore, profile_id: &str) -> Result<(), ConfigError> {
    let before = store.profiles.len();
    store.profiles.retain(|p| p.id != profile_id);
    if store.profiles.len() == before {
        return Err(ConfigError::ProfileNotFound(profile_id.to_string()));
    }
    if store.last_active_profile_id.as_deref() == Some(profile_id) {
        store.last_active_profile_id = store.profiles.first().map(|p| p.id.clone());
    }
    Ok(())
}

pub fn restore_default_presets(store: &mut AppStore) -> usize {
    let presets = default_presets();
    let count = presets.len();
    for preset in presets {
        if let Some(existing) = store.profiles.iter_mut().find(|p| p.id == preset.id) {
            *existing = preset;
        } else {
            store.profiles.push(preset);
        }
    }
    if store.last_active_profile_id.is_none() {
        store.last_active_profile_id = Some(BUILTIN_COOKIE_CLICKER_ID.to_string());
    }
    count
}

pub fn export_profiles_json(profiles: &[Profile]) -> Result<String, ConfigError> {
    let bundle = ProfileExportBundle {
        format: EXPORT_FORMAT_TAG.to_string(),
        schema_version: CURRENT_SCHEMA_VERSION,
        exported_at: now_timestamp(),
        profiles: profiles.to_vec(),
    };
    Ok(serde_json::to_string_pretty(&bundle)?)
}

fn disambiguate_name(base: &str, existing_lower: &HashSet<String>) -> String {
    if !existing_lower.contains(&base.to_lowercase()) {
        return base.to_string();
    }
    let mut i = 2u32;
    loop {
        let candidate = format!("{base} {i}");
        if !existing_lower.contains(&candidate.to_lowercase()) {
            return candidate;
        }
        i += 1;
    }
}

fn disambiguate_imported_name(base: &str, existing_lower: &HashSet<String>) -> String {
    let first = format!("{base} (Imported)");
    if !existing_lower.contains(&first.to_lowercase()) {
        return first;
    }
    let mut i = 2u32;
    loop {
        let candidate = format!("{base} (Imported {i})");
        if !existing_lower.contains(&candidate.to_lowercase()) {
            return candidate;
        }
        i += 1;
    }
}

pub fn import_profiles_json(
    store: &mut AppStore,
    raw_json: &str,
) -> Result<ImportReport, ConfigError> {
    if raw_json.len() > MAX_IMPORT_BYTES {
        return Err(ConfigError::ImportTooLarge);
    }

    let value: serde_json::Value = serde_json::from_str(raw_json)?;
    let format = value
        .get("format")
        .and_then(|v| v.as_str())
        .unwrap_or_default();
    if format != EXPORT_FORMAT_TAG {
        return Err(ConfigError::InvalidFormat);
    }

    let version = value
        .get("schema_version")
        .and_then(|v| v.as_u64())
        .map(|v| v as u32)
        .unwrap_or(0);
    if version == 0 || version > CURRENT_SCHEMA_VERSION {
        return Err(ConfigError::UnsupportedSchemaVersion(version));
    }

    let bundle: ProfileExportBundle = serde_json::from_value(value)?;
    if bundle.profiles.is_empty() {
        return Err(ConfigError::Validation(
            "Import file contains no profiles.".to_string(),
        ));
    }

    // Validate every profile strictly before mutating store (all-or-nothing import).
    for profile in &bundle.profiles {
        if profile.name.trim().is_empty() {
            return Err(ConfigError::Validation(
                "One of the imported profiles has an empty name.".to_string(),
            ));
        }
        validate_clicker_config(&profile.config)?;
    }

    let mut existing_ids: HashSet<String> = store.profiles.iter().map(|p| p.id.clone()).collect();
    let mut existing_names: HashSet<String> = store
        .profiles
        .iter()
        .map(|p| p.name.to_lowercase())
        .collect();

    let ts = now_timestamp();
    let mut renamed = Vec::new();
    let mut imported_ids = Vec::new();

    for mut profile in bundle.profiles {
        let original_name = profile.name.trim().to_string();
        if existing_names.contains(&original_name.to_lowercase()) {
            let disambiguated = disambiguate_imported_name(&original_name, &existing_names);
            renamed.push((original_name, disambiguated.clone()));
            profile.name = disambiguated;
        } else {
            profile.name = original_name;
        }
        existing_names.insert(profile.name.to_lowercase());

        if profile.id.trim().is_empty() || existing_ids.contains(&profile.id) {
            profile.id = Uuid::new_v4().to_string();
        }
        existing_ids.insert(profile.id.clone());

        if profile.created_at.trim().is_empty() {
            profile.created_at = ts.clone();
        }
        profile.updated_at = ts.clone();

        imported_ids.push(profile.id.clone());
        store.profiles.push(profile);
    }

    Ok(ImportReport {
        imported_count: imported_ids.len(),
        renamed,
        imported_ids,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;

    fn temp_config_path(label: &str) -> PathBuf {
        let unique = Uuid::new_v4();
        std::env::temp_dir()
            .join(format!("fluidclicker-test-{label}-{unique}"))
            .join("config.json")
    }

    #[test]
    fn default_presets_are_valid() {
        let store = AppStore::default();
        assert_eq!(store.profiles.len(), 3);
        assert_eq!(store.profiles[0].name, "Cookie Clicker");
        assert_eq!(store.profiles[1].name, "Roblox Rapid");
        assert_eq!(store.profiles[2].name, "Roblox Anti-AFK");
        for p in &store.profiles {
            assert!(validate_clicker_config(&p.config).is_ok(), "{}", p.name);
        }
    }

    #[test]
    fn unlimited_profile_crud() {
        let mut store = AppStore::default();
        let base_cfg = store.draft_config.clone();

        let mut created_ids = Vec::new();
        for i in 0..30 {
            let mut cfg = base_cfg.clone();
            cfg.cps = 10.0 + i as f64;
            let p = create_profile(&mut store, &format!("Custom {i}"), cfg).unwrap();
            created_ids.push(p.id);
        }
        assert_eq!(store.profiles.len(), 33);

        let renamed = rename_profile(&mut store, &created_ids[0], "Renamed Zero").unwrap();
        assert_eq!(renamed.name, "Renamed Zero");

        let mut updated_cfg = base_cfg.clone();
        updated_cfg.cps = 42.0;
        let updated = update_profile_config(&mut store, &created_ids[0], updated_cfg).unwrap();
        assert_eq!(updated.config.cps, 42.0);

        let dup = duplicate_profile(&mut store, &created_ids[0]).unwrap();
        assert_eq!(dup.name, "Renamed Zero Copy");
        assert_ne!(dup.id, created_ids[0]);
        assert_eq!(dup.config.cps, 42.0);

        delete_profile(&mut store, &created_ids[0]).unwrap();
        assert!(!store.profiles.iter().any(|p| p.id == created_ids[0]));

        // Deleting a built-in and restoring brings it back without losing custom profiles.
        let before_restore = store.profiles.len();
        delete_profile(&mut store, BUILTIN_COOKIE_CLICKER_ID).unwrap();
        assert_eq!(store.profiles.len(), before_restore - 1);
        restore_default_presets(&mut store);
        assert_eq!(store.profiles.len(), before_restore);
        assert!(store
            .profiles
            .iter()
            .any(|p| p.id == BUILTIN_COOKIE_CLICKER_ID));
    }

    #[test]
    fn atomic_save_and_reload_round_trip() {
        let path = temp_config_path("atomic");
        let mut store = AppStore::default();
        store.settings.always_on_top = false;
        store.settings.custom_max_cps = 75;
        let mut cfg = store.draft_config.clone();
        cfg.cps = 33.5;
        create_profile(&mut store, "Saved Game", cfg).unwrap();

        save_store_atomic(&path, &store).unwrap();
        let reloaded = load_store_from_path(&path);
        assert_eq!(reloaded, store);

        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn export_and_import_disambiguates_duplicates_and_ids() {
        let mut store = AppStore::default();
        let exported = export_profiles_json(&[store.profiles[0].clone()]).unwrap();
        let report = import_profiles_json(&mut store, &exported).unwrap();

        assert_eq!(report.imported_count, 1);
        assert_eq!(report.renamed.len(), 1);
        assert_eq!(report.renamed[0].0, "Cookie Clicker");
        assert_eq!(report.renamed[0].1, "Cookie Clicker (Imported)");
        assert_ne!(report.imported_ids[0], store.profiles[0].id);
        assert_eq!(store.profiles.len(), 4);

        // Second import increments suffix.
        let report2 = import_profiles_json(&mut store, &exported).unwrap();
        assert_eq!(report2.renamed[0].1, "Cookie Clicker (Imported 2)");
        assert_eq!(store.profiles.len(), 5);
    }

    #[test]
    fn import_rejects_corrupt_and_invalid_bundles() {
        let mut store = AppStore::default();
        assert!(import_profiles_json(&mut store, "{not json").is_err());

        let wrong_fmt = r#"{"format":"other","schema_version":1,"exported_at":"2026-01-01T00:00:00Z","profiles":[]}"#;
        assert!(matches!(
            import_profiles_json(&mut store, wrong_fmt),
            Err(ConfigError::InvalidFormat)
        ));

        let future_ver = format!(
            r#"{{"format":"{EXPORT_FORMAT_TAG}","schema_version":99,"exported_at":"2026-01-01T00:00:00Z","profiles":[]}}"#
        );
        assert!(matches!(
            import_profiles_json(&mut store, &future_ver),
            Err(ConfigError::UnsupportedSchemaVersion(99))
        ));

        let empty_list = format!(
            r#"{{"format":"{EXPORT_FORMAT_TAG}","schema_version":1,"exported_at":"2026-01-01T00:00:00Z","profiles":[]}}"#
        );
        assert!(import_profiles_json(&mut store, &empty_list).is_err());

        // Invalid CPS inside exported profile must be rejected atomically without mutating store.
        let mut bad_profile = store.profiles[0].clone();
        bad_profile.config.cps = -5.0;
        let bad_json = export_profiles_json(&[bad_profile]).unwrap();
        assert!(import_profiles_json(&mut store, &bad_json).is_err());
        assert_eq!(store.profiles.len(), 3);

        // Reversed jitter range rejected.
        let mut bad_jitter = store.profiles[0].clone();
        bad_jitter.config.jitter.mode = JitterMode::Range;
        bad_jitter.config.jitter.min_ms = 50;
        bad_jitter.config.jitter.max_ms = 20;
        assert!(import_profiles_json(&mut store, &export_profiles_json(&[bad_jitter]).unwrap()).is_err());

        // Zero tap duration rejected.
        let mut bad_tap = store.profiles[2].clone();
        bad_tap.config.action.key_tap_duration_ms = 0;
        assert!(import_profiles_json(&mut store, &export_profiles_json(&[bad_tap]).unwrap()).is_err());

        // Empty name rejected.
        let mut bad_name = store.profiles[0].clone();
        bad_name.name = "   ".to_string();
        assert!(import_profiles_json(&mut store, &export_profiles_json(&[bad_name]).unwrap()).is_err());

        // Oversized payload rejected.
        let oversized = " ".repeat(MAX_IMPORT_BYTES + 1);
        assert!(matches!(
            import_profiles_json(&mut store, &oversized),
            Err(ConfigError::ImportTooLarge)
        ));
    }

    #[test]
    fn corrupt_config_file_backs_up_and_recovers() {
        let path = temp_config_path("corrupt");
        fs::create_dir_all(path.parent().unwrap()).unwrap();
        fs::write(&path, "<<<totally broken>>>").unwrap();

        let loaded = load_store_from_path(&path);
        assert_eq!(loaded.profiles.len(), 3);

        let entries: Vec<_> = fs::read_dir(path.parent().unwrap())
            .unwrap()
            .filter_map(|e| e.ok())
            .map(|e| e.file_name().to_string_lossy().to_string())
            .collect();
        assert!(entries.iter().any(|n| n.starts_with("config.json.corrupt.")));

        let _ = fs::remove_dir_all(path.parent().unwrap());
    }

    #[test]
    fn settings_sanitization_respects_high_speed_lock() {
        let mut settings = AppSettings::default();
        settings.custom_max_cps = 900;
        settings.high_speed_unlocked = false;
        settings.fail_safe_tolerance_px = 0;
        sanitize_settings(&mut settings);
        assert_eq!(settings.custom_max_cps, 100);
        assert_eq!(settings.fail_safe_tolerance_px, 1);

        settings.high_speed_unlocked = true;
        settings.custom_max_cps = 900;
        sanitize_settings(&mut settings);
        assert_eq!(settings.custom_max_cps, 900);
    }

    #[test]
    fn migrate_legacy_config_defaults_fluid_effect_enabled_and_preserves_profiles() {
        let mut store = AppStore::default();
        let mut custom_cfg = store.draft_config.clone();
        custom_cfg.cps = 18.0;
        create_profile(&mut store, "My Roblox Setup", custom_cfg).unwrap();
        store.settings.custom_max_cps = 80;

        let mut value = serde_json::to_value(&store).unwrap();
        value
            .get_mut("settings")
            .and_then(|s| s.as_object_mut())
            .unwrap()
            .remove("fluid_effect_enabled");

        let legacy_json = serde_json::to_string_pretty(&value).unwrap();
        assert!(!legacy_json.contains("fluid_effect_enabled"));

        let migrated = migrate_store_json(&legacy_json).unwrap();
        assert!(migrated.settings.fluid_effect_enabled);
        assert_eq!(migrated.settings.custom_max_cps, 80);
        assert_eq!(migrated.profiles.len(), 4);
        assert!(migrated.profiles.iter().any(|p| p.name == "My Roblox Setup"));
    }
}
