#!/bin/bash
# Stable, local signing identity for personal Android releases.
set -euo pipefail
umask 077
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME}"
keys="${DAYBLOOM_SIGNING_DIR:-$HOME/.config/daybloom/android}"
mkdir -p "$keys"
chmod 700 "$keys"
if [[ ! -f "$keys/release.p12" ]]; then
  [[ ! -e "$keys/password" ]] || { echo "Restore the original keystore before signing." >&2; exit 1; }
  openssl rand -hex 32 > "$keys/password"
  keytool -genkeypair -alias daybloom -keystore "$keys/release.p12" -storetype PKCS12 \
    -keyalg RSA -keysize 3072 -validity 12000 -dname 'CN=Daybloom Android' \
    -storepass:file "$keys/password" -keypass:file "$keys/password"
fi
version=$(awk -F"'" '/versionName/{print $2}' build.gradle)
dest="../releases/$version"
mkdir -p "$dest"
tools="$ANDROID_HOME/build-tools/36.0.0"
name="Daybloom-$version-android.apk"
"$tools/zipalign" -c -P 16 4 build/outputs/apk/release/Daybloom-release-unsigned.apk
"$tools/apksigner" sign --ks "$keys/release.p12" --ks-key-alias daybloom --ks-pass "file:$keys/password" \
  --out "$dest/$name" build/outputs/apk/release/Daybloom-release-unsigned.apk
"$tools/apksigner" verify --verbose --print-certs "$dest/$name"
(cd "$dest" && shasum -a 256 "$name" > "$name.sha256")
