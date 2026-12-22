# FluidClicker

A lightweight, offline, open-source desktop auto-clicker for **Windows** and **macOS**, built with **Tauri v2**, **Rust**, and **React + TypeScript**. Inspired by the simplicity of OP Auto Clicker, without shady installers, telemetry, bloat, or multi-point macro clutter — and with first-class native macOS support.

**[Download Latest Release →](https://github.com/Shadow7974/FluidClicker/releases)**

---

## Features

- **Speed & Timing:** Switch cleanly between synced **Interval** (`h / m / s / ms`) and **CPS** (clicks per second, decimals supported) with optional **Random Jitter** (`Off`, `± ms`, or `min–max ms` range).
- **Safe Speed Limits:** Default cap of **100 CPS** (min. 10 ms) for OS stability, adjustable in `Settings`. An explicit **Unlock High Speed** toggle (with warning dialog) enables delays down to **1 ms (~1000 CPS)**.
- **3 Focused Action Modes:**
  - **Mouse Click** — `Left` / `Right` / `Middle`, `Single` or `Double` (realistic ~35 ms gap + proper `MOUSE_EVENT_CLICK_STATE` `1`/`2` on macOS).
  - **Mouse Hold** — Holds the chosen button down continuously and guarantees release on stop, fail-safe, panic, or exit.
  - **Keyboard Key** — Record any key (`Space`, `E`, `W`, `1`, arrows, etc.) in `Tap` mode (with configurable hold duration, default `25 ms` for reliable game registration) or `Hold` mode.
- **Target Location:** Click at **Current Cursor** or **Fixed (X, Y)** using either:
  - **Pick:** Transparent fullscreen `always-on-top` crosshair overlay (**does NOT require Screen Recording permission on macOS**).
  - **Capture in 3s:** Reliable 3-second countdown fallback for exclusive fullscreen apps and macOS Spaces.
- **Repeat & Limits:** `Until stopped`, `Repeat N times`, or `Stop after duration` (`h / m / s`).
- **Global Hotkeys & Activation Modes:** Default **`F6`** on Windows and **`⌘⇧C` (`CommandOrControl+Shift+C`)** on macOS. Fully rebindable with **`Toggle`** and **`Hold`** activation modes (OS key-repeat suppressed).
- **Safety Built In:**
  - **Corner Fail-Safe** (enabled by default, 4 px tolerance, 300 ms grace period, selectable screen corner).
  - **RAII `InputGuard`** releases any held mouse button or key on normal stop, error, panic, window close, or app quit.
  - **Throttled UI Updates (~12.5 Hz):** High click rates never stall the WebView.
- **Unlimited Profiles + JSON Import/Export:**
  - Built-in editable presets: **Cookie Clicker**, **Roblox Rapid**, and **Roblox Anti-AFK** (plus `Restore Default Presets`).
  - Full CRUD (`Create`, `Save`, `Rename`, `Duplicate`, `Delete`, `Unsaved` indicator) and validated `.json` export/import to share profiles with friends.
  - Auto-restores your last active settings on restart.
- **System Tray / Menu Bar Icon:** Shows running state with a live emerald dot, quick `Start / Stop`, `Show / Hide`, active profile name, and `Quit`.

---

## Verifiable Security & Offline Guarantee

FluidClicker is designed to be auditable and safe to share:

- **100% Offline:** Zero HTTP calls, zero telemetry, zero analytics, zero auto-updater, zero external fonts or CDNs.
- **Zero Network Dependencies:** Neither [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml) nor [`package.json`](package.json) includes any HTTP client library (`reqwest`, `axios`, `ureq`, etc.).
- **Strict Content Security Policy (CSP):** Configured in [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json):
  ```
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; font-src 'self' data:
  ```
- **Native Rust Backend:** Uses Win32 `SendInput` (+ hardware scan codes + Per-Monitor DPI v2 + `timeBeginPeriod(1)`) on Windows and CoreGraphics `CGEvent` (logical Retina points, no double-scaling) on macOS.
- **Atomic Local Storage:** Saved solely as plain JSON inside your OS `app_config_dir()` using write-to-temp + `sync_all()` + rename so crashes cannot corrupt profiles.
- **Transparent Releases:** Installers are built directly from this source repository via [GitHub Actions](.github/workflows/release.yml) and published alongside `sha256sums.txt`.

### Verify Checksums

```bash
# macOS / Linux
shasum -a 256 -c sha256sums.txt

# Windows PowerShell
Get-FileHash .\FluidClicker_*.exe -Algorithm SHA256
```

---

## Installation

Grab the latest installers from **[GitHub Releases](https://github.com/Shadow7974/FluidClicker/releases)**.

### Windows (10 / 11, x64)

1. Download the `.exe` (NSIS installer) or `.msi` package from the latest release.
2. Run the installer. Because this is an open-source hobby build without a paid EV code-signing certificate, **Windows SmartScreen** may show *"Windows protected your PC"*. Click **More info → Run anyway**.
3. **Admin / UIPI Note:** FluidClicker intentionally never elevates itself automatically. If a game runs **as Administrator**, Windows UIPI blocks input from standard apps — run both at the same privilege level if clicks do not register.

### macOS (Apple Silicon M1–M4 & Intel Universal)

1. Download the **Universal `.dmg`** from the latest release and drag **FluidClicker** into `/Applications`.
2. Because the build uses ad-hoc signing (no paid Apple Developer ID), macOS Gatekeeper may block the first launch:
   - **Option A:** Right-click (or Control-click) **FluidClicker** in Finder → **Open** → **Open**.
   - **Option B (Terminal):**
     ```bash
     xattr -cr /Applications/FluidClicker.app
     ```
3. **Enable Accessibility Permission:**
   - Open FluidClicker and click **Open Accessibility Settings** in the top banner (or go to **System Settings → Privacy & Security → Accessibility**).
   - Enable **FluidClicker**, then return to the app (it re-checks automatically, or click **Re-check**).
   - **Screen Recording permission is NOT required.**

---

## Tips for Cookie Clicker & Roblox

- **Cookie Clicker:** Start with the built-in `Cookie Clicker` preset (`25 CPS`, `±5 ms` jitter, `Left Single`). Keep your cursor over the big cookie and press `F6` (Windows) or `⌘⇧C` (macOS).
- **Roblox Rapid Clicking:** Use `Roblox Rapid` (`15 CPS`, `±12 ms` jitter). Roblox generally handles moderate jittered rates more reliably than extreme speeds.
- **Roblox Anti-AFK:** Use `Roblox Anti-AFK` (`Space` tap every `60 s ±5 s`, **30 ms tap duration**). A 20–40 ms hold duration prevents Roblox from ignoring 0 ms synthetic key presses.
- **Keep the Game Focused:** Keyboard actions and mouse clicks go to whichever window is currently active/under the cursor.
- **Fair Play:** Only use FluidClicker where automation is permitted. Respect game terms of service and multiplayer server rules.

---

## Local Development & Testing

### Prerequisites

- **Node.js 22+** and **npm**
- **Rust stable** (`rustup`)
- On Linux (for development/unit tests using the stub backend): `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libxtst-dev`

### Commands

```bash
# Install frontend dependencies
npm install

# Run Rust unit tests (timing, jitter clamping, fail-safe, RAII guard, coords, keys, profiles/import validation)
cargo test --manifest-path src-tauri/Cargo.toml

# Type-check and build the frontend
npm run build

# Run FluidClicker in development mode
npm run tauri dev

# Build production installer locally
npm run tauri build
```

---

## Manual Test Checklist

Use this checklist before tagging a release (`git tag v0.1.0 && git push origin v0.1.0`):

- [ ] **CPS Accuracy (Browser Test):** Run a browser click-speed test at `10`, `25`, and `50` CPS; verify measured CPS matches target and UI stays responsive.
- [ ] **Cookie Clicker:** Verify `Cookie Clicker` preset clicks rapidly and cleanly with `Toggle` hotkey (`F6` / `⌘⇧C`).
- [ ] **Roblox Clicking:** Verify `Roblox Rapid` registers clicks consistently in foreground window.
- [ ] **Roblox Anti-AFK (`Space`):** Verify `Space` tap with `30 ms` hold prevents idle kick and keeps game responsive.
- [ ] **Hold Mode Release Safety:** Start `Mouse Hold` or `Key Hold`, then close/quit FluidClicker while active — confirm the button/key is immediately released (no stuck input).
- [ ] **Corner Fail-Safe:** Start clicking and slam cursor into selected corner (`Top-Left` default) — confirm clicking stops immediately after the 300 ms grace period. Also verify starting inside the corner shows the grace-period warning.
- [ ] **Pick vs Capture in 3s:** Confirm **Pick** locks exact coordinates without clicking through to the app underneath (and across multiple monitors/Retina scaling); confirm **Capture in 3s** works inside fullscreen games/Spaces.
- [ ] **macOS Accessibility Off → On:** Launch without Accessibility granted → verify banner & blocked start → grant in System Settings → verify banner clears automatically on focus or `Re-check`.
- [ ] **Hotkey Recorder & Conflict:** Rebind hotkey, confirm `Hold` activation mode does not flicker from OS key-repeat, and confirm Escape restores previous hotkey.
- [ ] **Zero Network Traffic:** Monitor via Activity Monitor / Little Snitch (macOS) or Resource Monitor / Firewall (Windows) and confirm **0 bytes** of outbound network traffic.

---

## License

Open source — distributed as-is without warranty. Check repository files for details.
