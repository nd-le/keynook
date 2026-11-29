<p align="center">
  <img src="docs/icon.png" alt="Keynook" width="96" />
</p>

<h1 align="center">Keynook</h1>

<p align="center">
  <strong>Native macOS visual keyboard remapper.</strong><br />
  Layers, tap-hold with Flow Tap, combos, Caps Word, one-shot modifiers, macros, mouse keys, and trackpad thumb zones — in a self-contained Mac app with zero open ports.
</p>

<p align="center">
  <img alt="macOS 13+" src="https://img.shields.io/badge/macOS-13%2B-black?logo=apple&logoColor=white" />
  <img alt="Swift" src="https://img.shields.io/badge/Swift-5.9-F05138?logo=swift&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/UI-React%20%2B%20TypeScript-3178C6?logo=typescript&logoColor=white" />
  <img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-green" />
</p>

<p align="center">
  <img src="docs/screenshots/dark-mode.png" alt="Keynook — Visual Keymap Editor" width="100%" />
</p>

---

## Overview

Keynook is a lightweight, native macOS keyboard remapper with a visual keymap editor. It runs as a standalone `.app` powered by a low-latency Swift `CGEventTap` engine and an embedded `WKWebView` configurator — no background web server, no open localhost ports, and no Electron.

### Features

- **Multi-layer keymaps** — Unlimited layers with momentary (`MO`), toggle (`TG`), switch (`TO`), and one-shot (`OSL`) activation.
- **Tap-hold with Flow Tap** — Dual-role keys (e.g. `Caps Lock` → `Esc` on tap / `Ctrl` on hold, `Space` → `Space` on tap / `Nav+Mouse` on hold) with QMK-style Flow Tap streak protection (`100 ms` default) so fast typing never misfires holds.
- **Mouse keys** — Linear-accelerated cursor movement, clicks, drags, and smooth pixel scrolling directly from the keyboard, using isolated `CGEventSource` state so clicks never conflict with active modifiers.
- **Trackpad Thumb Zones** — Rest a thumb on the top-left or top-right edge of the MacBook trackpad to momentarily hold a layer (e.g. `Nav+Mouse`), while sliding cancels into normal cursor movement. Includes micro-jitter suppression, typing lock, and palm rejection so `ESDF` mouse keys stay locked while your thumb rests.
- **Combos, Caps Word, One-Shot Mods & Macros** — Chord multiple keys together, toggle `CAPS_WORD` for `CONSTANT_CASE`, tap one-shot modifiers (`OSM`), or trigger multi-step keystroke macros.
- **Built-in keyboard filtering** — Optionally restrict remapping strictly to the MacBook's internal keyboard so external keyboards remain untouched.
- **One-click layout import** — Import existing **QMK / VIA / Oryx** (`.json` or `keymap.c`), **Karabiner-Elements** (`karabiner.json` or complex modification rules), or Keynook JSON layouts directly from the toolbar.
- **Menu bar companion** — Lightweight menu bar icon with live active-layer badge, Pause/Resume, Launch at Login, and instant **Panic Pause** (`L⇧ + R⇧ + Esc`).

<p align="center">
  <img src="docs/screenshots/action-picker.png" alt="Keynook — Nav+Mouse Layer & Action Picker" width="100%" />
</p>

---

## Installation (Build from Source)

### Requirements
- macOS 13 (Ventura) or newer — Apple Silicon or Intel
- Xcode Command Line Tools (`xcode-select --install`)
- Node.js 18+ (or Bun)

### 1. Create a local signing certificate *(one-time)*
Signing with a stable local Keychain identity ensures macOS **Accessibility** and **Input Monitoring** permissions persist across rebuilds:

```bash
./scripts/create-cert.sh
```

### 2. Build and install `/Applications/Keynook.app`

```bash
cd ui && npm install && cd ..
./scripts/build.sh --install
open /Applications/Keynook.app
```

### 3. Grant macOS permissions *(one-time)*
Enable **Keynook** in both:
- **System Settings → Privacy & Security → Accessibility**
- **System Settings → Privacy & Security → Input Monitoring**

Keymaps are saved locally to:
```
~/Library/Application Support/Keynook/keymap.json
```

---

## Safety

If a layout change ever leaves you stuck on a layer or modifier, press:

```
Left Shift + Right Shift + Esc
```

Keynook immediately pauses remapping and releases all active layers and virtual modifiers.

---

## Architecture

```
keynook/
├── engine/
│   ├── Package.swift                      # Swift Package Manager manifest (macOS 13+)
│   └── Sources/KeynookEngine/
│       ├── main.swift                     # Menu bar app, lifecycle & Launch at Login
│       ├── NativeWindowController.swift   # NSWindow + WKWebView + keynook:// scheme handler
│       ├── KeymapEngine.swift             # State machine: layers, tap-hold, Flow Tap, combos, OSM
│       ├── EventTapManager.swift          # CGEventTap hook & built-in keyboard filtering
│       ├── MouseController.swift          # Pointer movement, clicks, and smooth pixel scrolling
│       ├── TrackpadMonitor.swift          # Multitouch thumb zones + micro-jitter suppression
│       ├── DeviceMonitor.swift            # IOHIDManager keyboard detection
│       ├── LayerHUD.swift                 # Optional floating layer indicator
│       ├── Models.swift                   # Shared Codable JSON keymap schema
│       └── DefaultConfig.swift            # Default starter keymap
├── ui/                                    # React + TypeScript + Tailwind visual editor
└── scripts/
    ├── create-cert.sh                     # Creates local codesigning identity
    ├── generate-icon.swift                # Generates macOS .icns app icon
    ├── build.sh                           # Compiles UI + Swift, bundles & signs Keynook.app
    └── start.sh                           # Launches Keynook.app
```

---

## License

MIT © [Keynook Contributors](LICENSE)
