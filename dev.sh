#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Oto dev runner: starts the backend (Cloudflare Worker) and the mobile app
# (Expo dev client) for local development on an Android phone.
#
# Usage (from the repo root):
#   ./dev.sh            # everything: backend + Metro + connect phone + open app
#   ./dev.sh backend    # backend only  (http://localhost:8799)
#   ./dev.sh mobile     # Metro only    (http://localhost:8081)
#   ./dev.sh phone      # connect the USB phone to your laptop and open the app
#   ./dev.sh install    # pnpm install for app + server
#   ./dev.sh build      # first time only: build and install the dev client APK
#   ./dev.sh test       # run server + app tests
#
# Before the first run:
#   1. server/.env      holds your API keys (copy server/.env.example)
#   2. app/.env.local   holds EXPO_PUBLIC_API_URL=http://localhost:8799
#   3. Phone plugged in by USB with USB debugging on, then `./dev.sh build` once.
#
# Stop with Ctrl+C: it stops everything this script started.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
API_PORT=8799   # backend (wrangler dev)
METRO_PORT=8081 # Expo bundler
APP_ID=app.oto.mobile

# Android SDK: Android Studio's default location unless ANDROID_HOME is already set (Gradle needs it to build).
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
# adb: use the one on PATH, otherwise the one inside the SDK.
ADB="$(command -v adb || echo "$ANDROID_HOME/platform-tools/adb")"

say() { printf '\033[1;34m▸ %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m! %s\033[0m\n' "$*"; }

# True when something is already listening on the port (e.g. a previous run).
port_busy() { lsof -ti "tcp:$1" -sTCP:LISTEN >/dev/null 2>&1; }

# Only checks that the files exist; never prints what is inside them.
check_env() {
  [ -f "$ROOT/server/.env" ] || warn "server/.env missing: copy server/.env.example and fill in your keys"
  [ -f "$ROOT/app/.env.local" ] || warn "app/.env.local missing: without EXPO_PUBLIC_API_URL the app uses sample data"
}

backend() {
  if port_busy $API_PORT; then warn "backend already running on :$API_PORT, skipping"; return; fi
  say "backend → http://localhost:$API_PORT"
  # --ip 0.0.0.0 so an emulator or a phone on the same Wi-Fi can reach it too.
  # --test-scheduled enables /__scheduled to trigger the cron by hand.
  cd "$ROOT/server" && pnpm exec wrangler dev --port $API_PORT --ip 0.0.0.0 --test-scheduled
}

mobile() {
  if port_busy $METRO_PORT; then warn "Metro already running on :$METRO_PORT, skipping"; return; fi
  say "Metro → http://localhost:$METRO_PORT"
  cd "$ROOT/app" && pnpm exec expo start --dev-client --port $METRO_PORT
}

phone() {
  if ! "$ADB" get-state >/dev/null 2>&1; then
    warn "no phone found: plug it in by USB and allow USB debugging"
    return
  fi
  say "phone: $("$ADB" shell getprop ro.product.model | tr -d '\r')"
  # Makes "localhost" on the phone point to this laptop, so no IP setup is needed.
  "$ADB" reverse tcp:$METRO_PORT tcp:$METRO_PORT >/dev/null
  "$ADB" reverse tcp:$API_PORT tcp:$API_PORT >/dev/null
  # Open the dev client and point it at Metro.
  "$ADB" shell am start -a android.intent.action.VIEW \
    -d "oto://expo-development-client/?url=http%3A%2F%2Flocalhost%3A$METRO_PORT" $APP_ID >/dev/null
  say "app opened on the phone"
}

all() {
  check_env
  # On Ctrl+C or exit, stop every process this script started.
  trap 'trap - INT TERM EXIT; kill 0 2>/dev/null' INT TERM EXIT
  # Backend runs in the background; its lines are prefixed with [api].
  (backend 2>&1 | sed -u 's/^/[api] /') &
  # Give Metro a few seconds to come up, then connect the phone and open the app.
  (sleep 8 && phone) &
  mobile # foreground, so Expo's keyboard shortcuts (r = reload) keep working
  wait
}

case "${1:-all}" in
  all) all ;;
  backend) check_env && backend ;;
  mobile) check_env && mobile ;;
  phone) phone ;;
  install) (cd "$ROOT/server" && pnpm install) && (cd "$ROOT/app" && pnpm install) ;;
  build) cd "$ROOT/app" && pnpm exec expo run:android ;;
  test) (cd "$ROOT/server" && pnpm test) && (cd "$ROOT/app" && pnpm test) ;;
  *) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 1 ;;
esac
