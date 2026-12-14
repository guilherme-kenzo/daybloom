#!/bin/bash
# Build on the Apple silicon signing Mac. Only the explicit publish step uploads anything.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
dest="releases/$version"
[[ $(uname -sm) == "Darwin arm64" ]]
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
[[ -f "docs/releases/$version.md" ]]
[[ "$version" == "$(node -p "require('./src-tauri/tauri.conf.json').version")" ]]
[[ "$version" == "$(awk -F"'" '/versionName/{print $2}' android/build.gradle)" ]]
[[ "$version" == "$(awk -F'"' '/^version = /{print $2;exit}' src-tauri/Cargo.toml)" ]]
export TAURI_SIGNING_PRIVATE_KEY="${TAURI_SIGNING_PRIVATE_KEY:-$HOME/.config/daybloom/updater/daybloom.key}"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD="${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}"
export RUSTFLAGS="--remap-path-prefix=$HOME=/build"
[[ -f "$TAURI_SIGNING_PRIVATE_KEY" && -f "${DAYBLOOM_SIGNING_DIR:-$HOME/.config/daybloom/android}/release.p12" ]]
[[ "$(cat "$TAURI_SIGNING_PRIVATE_KEY.pub")" == "$(node -p "require('./src-tauri/tauri.conf.json').plugins.updater.pubkey")" ]]
mkdir -p "$dest"
mac="Daybloom-$version-macos-arm64.app.tar.gz"
apk="Daybloom-$version-android.apk"
if [[ ${1:-} == publish ]]; then
  if [[ -n "$(git status --porcelain)" || "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
    echo "Publish from a clean checkout at origin/main." >&2
    exit 1
  fi
  (cd "$dest" && shasum -a 256 -c SHA256SUMS)
  [[ "$(cat "$dest/build-commit")" == "$(git rev-parse HEAD)" ]]
  gh release create "v$version" --repo guilherme-kenzo/daybloom --target "$(git rev-parse HEAD)" \
    --title "Daybloom $version" --notes-file "docs/releases/$version.md" --draft \
    "$dest/$apk" "$dest/$mac" "$dest/$mac.sig" "$dest/SHA256SUMS" "$dest/latest.json"
  gh release edit "v$version" --repo guilherme-kenzo/daybloom --draft=false --latest
  exit
fi
[[ -z "${1:-}" ]]
commit=$(git rev-parse HEAD)
(cd android && ./gradlew assembleRelease lintRelease && ./sign.sh)
npm run package
bundle=src-tauri/target/release/bundle/macos
codesign --verify --deep --strict "$bundle/Daybloom.app"
cp "$bundle/Daybloom.app.tar.gz" "$dest/$mac"
cp "$bundle/Daybloom.app.tar.gz.sig" "$dest/$mac.sig"
python3 - "$version" "$mac" "$apk" <<'PY'
from datetime import datetime, timezone
from pathlib import Path
import hashlib,json,sys,re,base64
v,mac,apk=sys.argv[1:]
folder=Path("releases")/v
base="https://github.com/guilherme-kenzo/daybloom/releases/download/v"+v+"/"
sig=(folder/(mac+".sig")).read_text().strip()
assert ("version:"+v) in base64.b64decode(sig).decode()
code=int(re.search(r"versionCode\s+(\d+)",Path("android/build.gradle").read_text())[1])
manifest=dict(version=v,notes=Path(f"docs/releases/{v}.md").read_text().split("\n",1)[1].strip(),
    pub_date=datetime.now(timezone.utc).isoformat(),
    platforms={"darwin-aarch64":dict(url=base+mac,signature=sig)},
    android=dict(versionCode=code,sha256=hashlib.sha256((folder/apk).read_bytes()).hexdigest()))
(folder/"latest.json").write_text(json.dumps(manifest,indent=2)+"\n")
PY
(cd "$dest" && shasum -a 256 "$apk" "$mac" "$mac.sig" latest.json > SHA256SUMS)
echo "$commit" >"$dest/build-commit"
