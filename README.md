# FluidClicker

Desktop auto-clicker for **Windows** and **macOS**, built with Tauri v2 and Rust. Configuration is stored locally as JSON with no network requests.

**[Releases](https://github.com/Shadow7974/FluidClicker/releases)**

## Features

- **Speed:** Synced `Interval` (`h/m/s/ms`) or `CPS`, optional jitter (`Off`, `± ms`, `Range`), default 100 CPS cap (unlockable to 1000 CPS / 1 ms).
- **Actions:** Mouse click (`Left`/`Right`/`Middle`, `Single`/`Double`), mouse hold, or keyboard key (`Tap` with configurable hold duration, or `Hold`).
- **Target:** Current cursor or fixed `(X, Y)` via crosshair overlay picker or 3-second capture countdown.
- **Repeat:** Until stopped, fixed count, or timer.
- **Hotkeys:** Global `Toggle` or `Hold` mode (`F6` on Windows, `⌘⇧C` on macOS, rebindable).
- **Safety:** Screen-corner fail-safe and automatic input release on stop or exit.
- **Profiles:** Unlimited local profiles with JSON import/export (built-in presets included).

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

## Development

Requires Node.js 22+ and Rust stable (on Linux: `libwebkit2gtk-4.1-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libxtst-dev`).

```bash
npm install
npm run build
cargo test --manifest-path src-tauri/Cargo.toml
npm run tauri dev
```

## License

MIT — see [LICENSE](LICENSE).
