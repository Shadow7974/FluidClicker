# FluidClicker

Desktop auto-clicker for **Windows** and **macOS**, built with Tauri v2 and Rust. Configuration is stored locally as JSON with no network requests.

**[Download Latest Release](https://github.com/Shadow7974/FluidClicker/releases)**

## Screenshots

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="docs/screenshots/clicker.png" alt="FluidClicker Clicker tab" width="260" />
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/screenshots/profiles.png" alt="FluidClicker Profiles tab" width="260" />
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/screenshots/settings.png" alt="FluidClicker Settings tab" width="260" />
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Clicker</strong><br />
      <sub>Configure synced <code>Interval</code> or <code>CPS</code> speed, optional jitter, mouse click/hold or key press actions, target coordinates, and repeat mode.</sub>
    </td>
    <td valign="top">
      <strong>Profiles</strong><br />
      <sub>Built-in game presets (<code>Cookie Clicker</code>, <code>Roblox Rapid</code>, <code>Roblox Anti-AFK</code>) plus unlimited custom profiles with search and JSON import/export.</sub>
    </td>
    <td valign="top">
      <strong>Settings</strong><br />
      <sub>Customize the global <code>Toggle</code>/<code>Hold</code> hotkey, corner fail-safe, max CPS limit (up to 1000), theme, tray behavior, and fluid header effect.</sub>
    </td>
  </tr>
</table>

## Features

- **Speed:** Synced `Interval` (`h/m/s/ms`) or `CPS`, optional jitter (`Off`, `± ms`, `Range`), default 100 CPS cap (unlockable to 1000 CPS / 1 ms).
- **Actions:** Mouse click (`Left`/`Right`/`Middle`, `Single`/`Double`), mouse hold, or keyboard key (`Tap` with configurable hold duration, or `Hold`).
- **Target:** Current cursor or fixed `(X, Y)` via crosshair overlay picker or 3-second capture countdown.
- **Repeat:** Until stopped, fixed count, or timer.
- **Hotkeys:** Global `Toggle` or `Hold` mode (`F6` on Windows, `⌘⇧C` on macOS, rebindable).
- **Safety:** Screen-corner fail-safe and automatic input release on stop or exit.
- **Profiles:** Unlimited local profiles with JSON import/export (built-in presets included).
- **Desktop UI:** `System`, `Dark`, and `Light` themes, always-on-top pin, optional minimize to tray, and a fluid header wave that reacts to clicking and window movement (toggleable in Settings).

## Installation

Download the latest installers from **[GitHub Releases](https://github.com/Shadow7974/FluidClicker/releases)**.

### Windows (x64)

1. Run the `.exe` (NSIS) or `.msi` installer.
2. If SmartScreen warns about an unsigned app, click **More info → Run anyway**.
3. If a game runs as Administrator, run FluidClicker at the same privilege level so Windows UIPI permits input.

### macOS (Apple Silicon & Intel)

1. Open the Universal `.dmg` and drag **FluidClicker** into `/Applications`.
2. Because builds are ad-hoc signed, right-click **FluidClicker** → **Open** on first launch, or run:
   ```bash
   xattr -cr /Applications/FluidClicker.app
   ```
3. Grant **Accessibility** access in **System Settings → Privacy & Security → Accessibility**. Screen Recording is not required.

## License

MIT — see [LICENSE](LICENSE).
