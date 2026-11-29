<p align="center">
  <img src="docs/icon.png" alt="Keynook Icon" width="112" />
</p>

<h1 align="center">Keynook</h1>

<p align="center">
  <strong>A cozy, native macOS visual keyboard remapper for your MacBook.</strong><br />
  Layers, tap-hold with Flow Tap, combos, Caps Word, one-shot modifiers, macros, and 166Hz smooth mouse keys — in a self-contained Mac app with zero open ports.
</p>

<p align="center">
  <img src="docs/screenshots/dark-mode.png" alt="Keynook Dark Mode — Tap-Hold Key Inspector" width="100%" />
</p>

---

## Features

- **100% Native & Self-Contained** — Runs as a standalone macOS app (`Keynook.app`) backed by a low-latency Swift `CGEventTap` engine and an embedded `WKWebView` configurator. No background web server, no open localhost ports, no Electron.
- **Multi-Layer Keymaps** — Unlimited layers with momentary (`MO`), toggle (`TG`), switch (`TO`), and one-shot (`OSL`) activation.
- **Tap-Hold + Flow Tap** — Dual-role keys (like `Caps Lock` → `Esc` on tap / `Ctrl` on hold, or `Space` → `Space` on tap / `Nav+Mouse` on hold) with QMK-style **Flow Tap** (`100 ms` streak protection) so fast typing never accidentally triggers holds.
- **166Hz Smooth Mouse Keys** — Linear-accelerated pointer movement and smooth pixel scrolling right from home row, with isolated event sources so clicks and drags never conflict with held modifiers.
- **Combos, Caps Word, One-Shot Mods & Macros** — Chord multiple keys together, toggle `CAPS_WORD` for `CONSTANT_CASE`, tap one-shot modifiers (`OSM`), or play multi-step keystroke macros.
- **Built-in Keyboard Filtering** — Optionally restrict remapping strictly to your MacBook's built-in keyboard so external mechanical keyboards keep their own firmware layers untouched.
- **Menu Bar Companion** — Lives quietly in your macOS menu bar with a live layer badge, Pause/Resume toggle, Launch at Login, and instant **Panic Pause** (`L⇧ + R⇧ + Esc`).

<p align="center">
  <img src="docs/screenshots/light-mode.png" alt="Keynook Light Mode — Nav+Mouse Layer" width="100%" />
</p>

---

## Quick Start

### Requirements
- macOS 13+ (Apple Silicon or Intel)
- Xcode Command Line Tools (`swift`)
- Node.js 18+ (or Bun)

### 1. Create a Local Signing Certificate *(one-time)*
Creating a self-signed certificate in your login Keychain ensures macOS **Accessibility** and **Input Monitoring** permissions stay granted across rebuilds:

```bash
./scripts/create-cert.sh
```

### 2. Build & Install `/Applications/Keynook.app`

```bash
cd ui && npm install && cd ..
./scripts/build.sh --install
open /Applications/Keynook.app
```

### 3. Grant macOS Permissions *(one-time)*
When Keynook first launches, enable it in:
- **System Settings → Privacy & Security → Accessibility**
- **System Settings → Privacy & Security → Input Monitoring**

Then toggle Keynook on or restart it once. Your saved layout is stored locally at:
```
~/Library/Application Support/Keynook/keymap.json
```

---

## Safety: Panic Pause

If you ever misconfigure a key or get stuck on a layer, press:

```
Left Shift + Right Shift + Esc
```

Keynook immediately pauses remapping and releases all virtual modifiers and layers.

---

## Architecture

```
keynook/
├── Package.swift                 # Swift Package Manager manifest (macOS 13+)
├── Sources/KeynookEngine/        # Native Swift engine + macOS app shell
│   ├── main.swift                # Menu bar app, lifecycle & Launch at Login
│   ├── NativeWindowController.swift # NSWindow + WKWebView + keynook:// scheme handler
│   ├── KeyEngine.swift           # Core state machine: layers, tap-hold, Flow Tap, combos, OSM
│   ├── EventTapManager.swift     # CGEventTap hook + built-in MacBook keyboard filtering
│   ├── MouseController.swift     # 166Hz linear mouse & smooth pixel scroll timer
│   ├── ConfigModels.swift        # Codable keymap schema
│   ├── DefaultConfig.swift       # Cozy Starter default layout
│   └── ...
├── ui/                           # React + TypeScript + Tailwind visual configurator
└── scripts/
    ├── create-cert.sh            # Creates trusted local codesigning identity
    ├── generate-icon.swift       # Generates macOS .icns app icon
    ├── build.sh                  # Compiles UI + Swift, bundles & signs Keynook.app
    └── start.sh                  # Launches Keynook.app
```

---

## License

MIT © [Keynook Contributors](LICENSE)
