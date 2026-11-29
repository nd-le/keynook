#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_BUNDLE="$ROOT_DIR/Keynook.app"

if [ ! -d "/Applications/Keynook.app" ] && [ ! -d "$APP_BUNDLE" ]; then
  echo "Keynook.app not found — building first..."
  "$ROOT_DIR/scripts/build.sh" --install
fi

pkill -x KeynookEngine 2>/dev/null || true
sleep 0.2

if [ -d "/Applications/Keynook.app" ]; then
  echo "Opening /Applications/Keynook.app..."
  open /Applications/Keynook.app
else
  echo "Opening $APP_BUNDLE..."
  open "$APP_BUNDLE"
fi
