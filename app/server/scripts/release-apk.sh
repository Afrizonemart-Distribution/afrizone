#!/usr/bin/env bash
# Put a finished EAS Android build on the website and tell installed apps
# about it.
#
#   scripts/release-apk.sh <eas-build-id> "<what changed>" [min-version-code]
#
# 1. Reads the build's version from EAS and downloads its APK.
# 2. Uploads it to R2 as android/azm-part-time.apk: the website's
#    Download for Android buttons serve this file.
# 3. Writes android/latest.json. Installed apps read it through
#    GET /api/app/android and show "Update available". A build below
#    min-version-code is blocked until it updates, so only set that when the
#    old app can no longer work (for example, the server changed under it).
#
# Run from app/server, logged in to both EAS (npx eas-cli whoami) and
# Cloudflare (npx wrangler whoami).
set -euo pipefail

BUILD_ID="${1:?EAS build id}"
NOTES="${2:?what changed, one or two plain sentences}"
MIN="${3:-1}"
HERE="$(cd "$(dirname "$0")/.." && pwd)"
MOBILE="$HERE/../mobile"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "Reading build $BUILD_ID..."
( cd "$MOBILE" && npx eas-cli build:view "$BUILD_ID" --json 2>/dev/null ) > "$TMP/build.json"
read -r STATUS PLATFORM VERSION_CODE VERSION_NAME URL < <(node -e '
  const b = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8"));
  console.log([b.status, b.platform, b.appBuildVersion, b.appVersion, (b.artifacts || {}).buildUrl].join(" "));
' "$TMP/build.json")
[ "$STATUS" = "FINISHED" ] || { echo "Build is $STATUS, not FINISHED"; exit 1; }
[ "$PLATFORM" = "ANDROID" ] || { echo "Not an Android build"; exit 1; }
case "$URL" in *.apk) ;; *) echo "Not an APK (use the preview profile): $URL"; exit 1;; esac

echo "Downloading $VERSION_NAME ($VERSION_CODE)..."
curl -sfL -o "$TMP/app.apk" "$URL"

node -e '
  const [code, name, min, notes, out] = process.argv.slice(1);
  require("fs").writeFileSync(out, JSON.stringify({
    versionCode: Number(code), versionName: name, minVersionCode: Number(min), notes,
    releasedAt: new Date().toISOString(),
  }, null, 2));
' "$VERSION_CODE" "$VERSION_NAME" "$MIN" "$NOTES" "$TMP/latest.json"
cat "$TMP/latest.json"

cd "$HERE"
# The APK first, then the note: an app told about an update must find the file.
npx wrangler r2 object put afrizone-app-releases/android/azm-part-time.apk \
  --file "$TMP/app.apk" --content-type application/vnd.android.package-archive --remote
npx wrangler r2 object put afrizone-app-releases/android/latest.json \
  --file "$TMP/latest.json" --content-type application/json --remote
echo "Released $VERSION_NAME ($VERSION_CODE). Installed apps will offer it within a few minutes."
