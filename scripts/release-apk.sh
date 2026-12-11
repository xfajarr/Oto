#!/usr/bin/env bash
# Builds the signed release APK and publishes it as a GitHub release.
# Usage: scripts/release-apk.sh v1.0.0 [--samples] [--prerelease]   (the tag must match "version" in app/app.json)
# The API URL comes from app/.env.production (EXPO_PUBLIC_API_URL); --samples builds on bundled sample data instead.
set -euo pipefail

tag=${1:?usage: scripts/release-apk.sh vX.Y.Z [--samples] [--prerelease]}
shift
samples=false
[ "${1:-}" = --samples ] && { samples=true; shift; }
root=$(cd "$(dirname "$0")/.." && pwd)
app=$root/app
sdk=${ANDROID_HOME:-$HOME/Library/Android/sdk}
fail() { echo "release-apk: $*" >&2; exit 1; }

version=$(node -p "require('$app/app.json').expo.version")
[ "$tag" = "v$version" ] || fail "tag $tag does not match app.json version $version"
[ -z "$(git -C "$root" status --porcelain)" ] || fail "commit or stash your changes first"
if $samples; then
  [ ! -f "$app/.env.production" ] || fail "--samples, but app/.env.production exists: move it aside"
else
  grep -q '^EXPO_PUBLIC_API_URL=https://' "$app/.env.production" 2>/dev/null ||
    fail "set EXPO_PUBLIC_API_URL=https://… in app/.env.production (the deployed worker), or pass --samples"
fi
for p in STORE_FILE STORE_PASSWORD KEY_ALIAS KEY_PASSWORD; do
  grep -q "^OTO_UPLOAD_$p=" "$HOME/.gradle/gradle.properties" 2>/dev/null || fail "OTO_UPLOAD_$p is not in ~/.gradle/gradle.properties"
done

cd "$app"
ANDROID_HOME=$sdk pnpm exec expo prebuild -p android --clean --no-install
(cd android && ANDROID_HOME=$sdk ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a)

apk=$app/android/app/build/outputs/apk/release/app-release.apk
apksigner=$(ls -d "$sdk"/build-tools/* | tail -1)/apksigner
# A missing key silently falls back to debug signing; never publish that.
"$apksigner" verify --print-certs "$apk" | grep -q "CN=Android Debug" && fail "the APK is signed with the debug key"

out=$(mktemp -d)/oto.apk
cp "$apk" "$out"
gh release create "$tag" "$out" --repo xfajarr/Oto --target "$(git -C "$root" rev-parse HEAD)" \
  --title "Oto $tag" --generate-notes "$@"
