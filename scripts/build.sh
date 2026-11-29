#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
UI_DIR="$ROOT_DIR/ui"
ENGINE_DIR="$ROOT_DIR/engine"
APP_BUNDLE="$ROOT_DIR/Keynook.app"

echo "==> 1/3 Building Keynook Web UI..."
cd "$UI_DIR"
pnpm build

echo "==> 2/3 Compiling Native Swift KeynookEngine..."
cd "$ENGINE_DIR"
mkdir -p .build/release
swiftc -O -swift-version 5 \
  -framework Cocoa \
  -framework WebKit \
  -framework CoreGraphics \
  -framework ApplicationServices \
  -framework IOKit \
  Sources/KeynookEngine/*.swift \
  -o .build/release/KeynookEngine

echo "==> 3/3 Packaging Keynook.app bundle..."
rm -rf "$APP_BUNDLE"
mkdir -p "$APP_BUNDLE/Contents/MacOS"
mkdir -p "$APP_BUNDLE/Contents/Resources/ui"

cp "$ENGINE_DIR/.build/release/KeynookEngine" "$APP_BUNDLE/Contents/MacOS/KeynookEngine"
cp -R "$UI_DIR/dist/"* "$APP_BUNDLE/Contents/Resources/ui/"

cat > "$APP_BUNDLE/Contents/Info.plist" << 'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDevelopmentRegion</key>
  <string>en</string>
  <key>CFBundleExecutable</key>
  <string>KeynookEngine</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundleIdentifier</key>
  <string>com.keynook.app</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleName</key>
  <string>Keynook</string>
  <key>CFBundleDisplayName</key>
  <string>Keynook</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0.0</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>LSMinimumSystemVersion</key>
  <string>13.0</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSHighResolutionCapable</key>
  <true/>
  <key>NSInputMonitoringUsageDescription</key>
  <string>Keynook needs Input Monitoring to remap your MacBook keyboard layers, combos, and mouse keys.</string>
</dict>
</plist>
EOF

# Generate crisp macOS AppIcon.icns
ICON_TMP="$(mktemp -d)"
ICONSET="$ICON_TMP/AppIcon.iconset"
mkdir -p "$ICONSET"
if swift "$ROOT_DIR/scripts/generate-icon.swift" "$ICON_TMP/icon_1024.png" 2>/dev/null; then
  for sz in 16 32 128 256 512; do
    sips -z $sz $sz "$ICON_TMP/icon_1024.png" --out "$ICONSET/icon_${sz}x${sz}.png" >/dev/null
    sz2=$((sz * 2))
    sips -z $sz2 $sz2 "$ICON_TMP/icon_1024.png" --out "$ICONSET/icon_${sz}x${sz}@2x.png" >/dev/null
  done
  iconutil -c icns "$ICONSET" -o "$APP_BUNDLE/Contents/Resources/AppIcon.icns" 2>/dev/null || true
fi
rm -rf "$ICON_TMP"

# Sign with stable local certificate if present, else ad-hoc
if security find-identity -v -p codesigning 2>/dev/null | grep -q "Keynook Local Signer"; then
  echo "==> Signing with Keychain certificate: Keynook Local Signer"
  codesign --force --deep --sign "Keynook Local Signer" "$APP_BUNDLE"
else
  echo "==> Signing ad-hoc (run scripts/create-cert.sh for persistent permissions across rebuilds)"
  codesign --force --deep --sign - "$APP_BUNDLE" 2>/dev/null || true
fi

if [ "${1:-}" = "--install" ]; then
  echo "==> Installing to /Applications/Keynook.app..."
  rm -rf /Applications/Keynook.app
  cp -R "$APP_BUNDLE" /Applications/Keynook.app
  echo "Installed /Applications/Keynook.app!"
fi

echo ""
echo "Built $APP_BUNDLE successfully!"
echo "Launch from Finder/Spotlight (/Applications/Keynook.app) or ./scripts/start.sh"
